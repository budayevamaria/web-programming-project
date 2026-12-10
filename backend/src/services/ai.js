/**
 * HomeSync AI — OpenAI-powered assistant and recommendations.
 * Without OPENAI_API_KEY (or if the API fails) it falls back to rule-based answers built
 * from the household's own data, so every screen still works in a demo.
 */
const config = require('../config');

let client = null;
function openai() {
  if (!config.openaiApiKey) return null;
  if (!client) {
    // Lazy require so the server starts even if the package is missing
    // eslint-disable-next-line global-require
    const mod = require('openai');
    const OpenAI = mod.OpenAI || mod.default || mod;
    client = new OpenAI({ apiKey: config.openaiApiKey });
  }
  return client;
}

const SYSTEM_PROMPT = `You are HomeSync AI, a warm, practical assistant inside a family app that helps
households share chores ("the doing") and mental load ("the thinking": planning, remembering,
organizing, coordinating). Rules:
- Base every claim on the household data provided. Never invent people, tasks or numbers.
- Fair doesn't have to mean equal. Suggest conversations, not verdicts. Never blame anyone.
- Nothing is reassigned automatically; the family decides together.
- Keep answers short: 2–4 short paragraphs or a few bullets, plain language.`;

const first = (m) => (m.name || '').split(' ')[0];
const withFirstNames = (members) => members.map((m) => ({ ...m, name: first(m) }));

/** Compact, model-friendly summary of the household. */
function householdContext({ family, analytics, tasks, responsibilities, viewer }) {
  const nameOf = new Map(analytics.members.map((m) => [m.id, first(m)]));
  const lines = [];
  lines.push(`Family: ${family.name}. Viewer: ${viewer.name}.`);
  lines.push(
    `Members: ${analytics.members
      .map(
        (m) =>
          `${first(m)} (${m.activeChores} active chores, ${m.responsibilities} mental-load responsibilities, ${m.share}% of estimated effort)`
      )
      .join('; ')}.`
  );
  lines.push(
    `Last ${analytics.period.days} days: ${analytics.summary.completed}/${analytics.summary.total} chores completed (${analytics.summary.completionRate}%).`
  );
  const mc = analytics.mentalByCategory;
  lines.push(
    `Mental load by kind: planning ${mc.planning}, remembering ${mc.remembering}, organizing ${mc.organizing}, coordinating ${mc.coordinating}.`
  );
  const activeTasks = tasks.filter((t) => t.status !== 'done').slice(0, 25);
  if (activeTasks.length) {
    lines.push('Active chores:');
    for (const t of activeTasks) {
      lines.push(`- ${t.title} → ${nameOf.get(String(t.assignee)) || 'everyone'} (${t.priority} priority)`);
    }
  }
  const activeResp = responsibilities.filter((r) => r.status !== 'done').slice(0, 25);
  if (activeResp.length) {
    lines.push('Mental-load responsibilities:');
    for (const r of activeResp) {
      lines.push(`- ${r.title} [${r.category}] → ${nameOf.get(String(r.owner)) || 'unowned'}`);
    }
  }
  return lines.join('\n');
}

// ---- Rule-based fallbacks -------------------------------------------------------------

function fallbackChat(question, { analytics, viewer }) {
  const q = question.toLowerCase();
  const members = withFirstNames(analytics.members);
  const me = members.find((m) => m.id === viewer.id);
  const top = members[0];
  const total = analytics.summary.activeResponsibilities;
  const mc = analytics.mentalByCategory;

  if (!members.length || (analytics.summary.activeChores === 0 && total === 0)) {
    return 'Your household doesn’t have any chores or responsibilities recorded yet. Start by adding a few chores and the thinking behind them (like planning meals or remembering appointments) — then I can show you how the load is shared.';
  }

  if (/(not seeing|invisible|hidden|mental)/.test(q)) {
    return `Your family has ${total} recorded mental-load responsibilities: ${mc.planning} planning, ${mc.remembering} remembering, ${mc.organizing} organizing and ${mc.coordinating} coordinating.\n\nThe work that’s easiest to miss is usually the noticing: realising the fridge is empty, that a form is due, that the dentist needs booking. If a chore keeps “just happening”, ask who is remembering it — and give that thinking an owner of its own.`;
  }
  if (/(shared|split|fair|balance|workload|who)/.test(q)) {
    const parts = members.map((m) => `${m.name} ${m.share}%`).join(', ');
    return `Estimated effort right now: ${parts}.\n\n${top.name} has ${top.activeChores} active chores and owns ${top.responsibilities} of ${total} mental-load responsibilities. Fair doesn’t have to mean equal — but if the split doesn’t match how much time and energy each person has this week, it’s worth a check-in.`;
  }
  if (/(try|this week|start|suggest|help|change)/.test(q)) {
    const light = members[members.length - 1];
    return `A small, concrete step: choose one responsibility ${top.name} currently owns and ask whether ${light.name} has capacity to own the whole loop for a week — the planning, not just the doing.\n\nThen add a 10-minute weekly check-in to review the coming week together. Small changes you agree on beat a big reshuffle.`;
  }
  if (me) {
    return `You have ${me.activeChores} active chores and own ${me.responsibilities} mental-load responsibilities (${me.share}% of your family’s estimated effort). Ask me “How is our workload shared?” or “What could we try this week?” for more.`;
  }
  return 'Ask me what work your family might not be seeing, how the workload is shared, or what you could try this week.';
}

function fallbackRecommendations({ analytics, responsibilities }) {
  const members = withFirstNames(analytics.members);
  if (members.length < 2) {
    return [
      {
        type: 'routine',
        title: 'Invite the people you share a home with',
        body: 'Balance only makes sense together. Invite your family so chores and responsibilities can be shared.',
        why: 'Your family space has one member so far.',
        action: { kind: 'invite' },
      },
    ];
  }
  const top = members[0];
  const byMental = [...members].sort((a, b) => a.mentalEffort - b.mentalEffort);
  const lightest = byMental[0].id === top.id ? byMental[1] : byMental[0];
  const others = members.filter((m) => m.id !== top.id).map((m) => m.name);
  const recs = [];

  const topResp = responsibilities.find((r) => r.status !== 'done' && String(r.owner) === top.id);
  if (topResp) {
    recs.push({
      type: 'mental',
      title: `Try handing over “${topResp.title}”`,
      body: `If ${lightest.name} has capacity, discuss taking over “${topResp.title}” end to end — from noticing what’s needed to following through.`,
      why: `${top.name} currently owns “${topResp.title}” and ${top.responsibilities} mental-load responsibilities in total.`,
      action: {
        kind: 'responsibility',
        title: topResp.title,
        category: topResp.category,
        ownerId: lightest.id,
      },
    });
  }

  if (top.activeChores > 0) {
    recs.push({
      type: 'physical',
      title: 'Share one complete chore, not just a step',
      body: `Ask ${others.join(' or ')} to choose one of ${top.name}’s active chores to own for the week — including remembering when it’s due.`,
      why: `${top.name} has ${top.activeChores} active chores; ${members
        .filter((m) => m.id !== top.id)
        .map((m) => `${m.name} has ${m.activeChores}`)
        .join(', ')}.`,
      action: { kind: 'task', assigneeId: lightest.id },
    });
  }

  recs.push({
    type: 'routine',
    title: 'Make space for a weekly check-in',
    body: 'Try 10 minutes together to review the coming week, name the invisible work and agree who owns what.',
    why: 'Regular check-ins keep the plan flexible, without keeping score.',
    action: {
      kind: 'responsibility',
      title: 'Weekly family check-in',
      category: 'coordinating',
      ownerId: top.id,
      repeat: 'weekly',
    },
  });

  return recs.slice(0, 3);
}

// ---- Public API -------------------------------------------------------------------

/**
 * Order: HomeSync AI agents (manager + 4 specialists) -> one model call -> rule-based answer.
 * @param {object} [opts] passed to the agents (tests use a fake model)
 */
async function chat(messages, data, opts = {}) {
  const question = messages[messages.length - 1]?.content || '';
  if (config.agentsEnabled && (config.openaiApiKey || opts.runner)) {
    try {
      // eslint-disable-next-line global-require
      const { reply, agents } = await require('../ai/agents').askAgents(messages, data, opts);
      return { reply, source: 'agents', agents };
    } catch (err) {
      console.warn('HomeSync agents failed, using a single model call:', err.message);
    }
  }
  const ai = openai();
  if (ai) {
    try {
      const res = await ai.chat.completions.create({
        model: config.openaiModel,
        temperature: 0.5,
        max_tokens: 500,
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          { role: 'system', content: `Household data:\n${householdContext(data)}` },
          ...(data.lang === 'ru' ? [{ role: 'system', content: 'Reply in Russian.' }] : []),
          ...messages.slice(-12).map((m) => ({ role: m.role, content: m.content })),
        ],
      });
      return { reply: res.choices[0].message.content.trim(), source: 'openai' };
    } catch (err) {
      console.warn('OpenAI chat failed, using fallback:', err.message);
    }
  }
  return { reply: fallbackChat(question, data), source: 'rules' };
}

async function recommendations(data) {
  const ai = openai();
  if (ai && data.analytics.members.length > 1) {
    try {
      const res = await ai.chat.completions.create({
        model: config.openaiModel,
        temperature: 0.4,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          {
            role: 'user',
            content: `Household data:\n${householdContext(data)}\n\nSuggest exactly 3 small, concrete changes that would make the load fairer:
one about mental load, one about physical chores, one shared routine. Respond as JSON:
{"recommendations":[{"type":"mental"|"physical"|"routine","title":"short imperative, max 8 words","body":"1-2 sentences","why":"1 sentence citing the data"}]}${data.lang === 'ru' ? '\nWrite title, body and why in Russian.' : ''}`,
          },
        ],
      });
      const parsed = JSON.parse(res.choices[0].message.content);
      const fallback = fallbackRecommendations(data);
      const recs = (parsed.recommendations || []).slice(0, 3).map((r, i) => ({
        type: ['mental', 'physical', 'routine'].includes(r.type) ? r.type : 'routine',
        title: String(r.title || '').slice(0, 120),
        body: String(r.body || '').slice(0, 500),
        why: String(r.why || '').slice(0, 300),
        // Keep the prefilled "Create task" action from the rule-based version
        action: (fallback.find((f) => f.type === r.type) || fallback[i] || {}).action || { kind: 'task' },
      }));
      if (recs.length) return { recommendations: recs, source: 'openai' };
    } catch (err) {
      console.warn('OpenAI recommendations failed, using fallback:', err.message);
    }
  }
  return { recommendations: fallbackRecommendations(data), source: 'rules' };
}

module.exports = { chat, recommendations, householdContext, fallbackChat, fallbackRecommendations };
