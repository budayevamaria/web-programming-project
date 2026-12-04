/**
 * Bridge between HomeSync and the multi-agent system in ./agents (OpenAI Agents SDK):
 * HomeSync Manager + Task Analysis, Workload Calculation, Fairness Analysis and
 * Recommendation agents. The agent prompts are kept exactly as written in the
 * homesync-ai-agents branch; this file only feeds them the family's real records.
 *
 * The SDK is ESM-only, so it is loaded with import() on first use.
 */
const config = require('../config');

const REPEAT = { daily: 'every day (7 times a week)', weekly: 'once a week', monthly: 'once a month', none: 'one-off (not repeating)' };
const first = (name) => String(name || '').split(' ')[0];

/**
 * Added to the manager's own instructions: tells it where the household data comes from.
 * The data block is built by the server from the database, never by the user.
 */
const HOMESYNC_ADDENDUM = `

HOMESYNC APP CONTEXT:

Each request starts with a "HOUSEHOLD RECORDS" block that the HomeSync app
built from the family's saved chores and responsibilities.
Treat these records as facts provided by the user.
Pass the records that are relevant to each specialist you call,
including frequency, duration and ownership, so they do not have to guess.
Durations are the family's own estimates for one occurrence.
A "PREVIOUS CONVERSATION" block, if present, is earlier chat context.
Answer the "CURRENT QUESTION".
Keep the final answer readable in a chat window: short sections,
short bullet points, no tables.`;

let loaded = null;
async function load() {
  if (!loaded) {
    loaded = (async () => {
      const sdk = await import('@openai/agents');
      const { homeSyncManager } = await import('./agents/homeSyncManager.mjs');
      // Traces would copy family data to the OpenAI dashboard; only when asked for.
      if (process.env.OPENAI_AGENTS_TRACING !== '1') sdk.setTracingDisabled(true);
      const manager = homeSyncManager.clone({ instructions: homeSyncManager.instructions + HOMESYNC_ADDENDUM });
      return { sdk, manager };
    })().catch((err) => {
      loaded = null;
      throw err;
    });
  }
  return loaded;
}

/** The family's records, written out for the agents. */
function householdRecords({ family, analytics, tasks, responsibilities, viewer }) {
  const nameOf = new Map(analytics.members.map((m) => [m.id, first(m.name)]));
  const who = (id) => nameOf.get(String(id)) || 'Unknown (not assigned)';
  const lines = [`Family: ${family.name}`, `Person asking: ${viewer.name}`];
  lines.push(`Members: ${analytics.members.map((m) => first(m.name)).join(', ') || 'none'}`);

  const chores = tasks.filter((t) => t.status !== 'done').slice(0, 40);
  lines.push('', `PHYSICAL CHORES (active, ${chores.length}):`);
  for (const t of chores) {
    lines.push(`- "${t.title}" — done by ${who(t.assignee)}; frequency: ${REPEAT[t.repeat] || REPEAT.none}; about ${t.durationMinutes} minutes each time; priority ${t.priority}`);
  }
  if (!chores.length) lines.push('- none recorded');

  const resp = responsibilities.filter((r) => r.status !== 'done').slice(0, 40);
  lines.push('', `MENTAL-LOAD RESPONSIBILITIES (active, ${resp.length}):`);
  for (const r of resp) {
    const inc = r.includes ? `; includes: ${r.includes.replace(/\s+/g, ' ').slice(0, 160)}` : '';
    lines.push(`- "${r.title}" — ${r.category}, owned by ${who(r.owner)}; frequency: ${REPEAT[r.repeat] || REPEAT.none}${inc}`);
  }
  if (!resp.length) lines.push('- none recorded');

  lines.push('', `COMPLETED IN THE LAST ${analytics.period.days} DAYS:`);
  for (const m of analytics.members) {
    lines.push(`- ${first(m.name)}: ${m.completedChores ?? 0} chores completed`);
  }
  lines.push(
    '',
    'Not recorded in HomeSync: time spent on mental-load responsibilities, work outside the home, and personal preferences or availability.'
  );
  return lines.join('\n');
}

const clip = (t, n = 1500) => (t.length > n ? `${t.slice(0, n)}…` : t);

function buildInput(messages, data) {
  const history = messages.slice(-12, -1);
  const question = messages[messages.length - 1]?.content || '';
  const parts = [`HOUSEHOLD RECORDS (from the HomeSync app):\n${householdRecords(data)}`];
  if (history.length) {
    parts.push(`PREVIOUS CONVERSATION:\n${history.map((m) => `${m.role === 'user' ? 'User' : 'HomeSync AI'}: ${clip(m.content)}`).join('\n')}`);
  }
  parts.push(`CURRENT QUESTION:\n${question}`);
  return parts.join('\n\n');
}

/**
 * Ask the HomeSync Manager. Returns { reply, agents } where agents lists the specialists it called.
 * @param {object} [opts] runner: a Runner config (tests pass a fake model provider); timeoutMs.
 */
async function askAgents(messages, data, { runner, timeoutMs = config.agentsTimeoutMs } = {}) {
  const { sdk, manager } = await load();
  const r = new sdk.Runner(runner || {});
  const result = await r.run(manager, buildInput(messages, data), { maxTurns: 12, signal: AbortSignal.timeout(timeoutMs) });
  const reply = String(result.finalOutput || '').trim();
  if (!reply) throw new Error('The agents returned an empty answer');
  const agents = [
    ...new Set(
      result.newItems.filter((i) => i.type === 'tool_call_item').map((i) => i.rawItem && i.rawItem.name).filter(Boolean)
    ),
  ];
  return { reply, agents };
}

module.exports = { askAgents, householdRecords, buildInput };
