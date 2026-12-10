// HomeSync AI agents, run through the real OpenAI Agents SDK with a fake model
// (no API key, no network): checks the manager -> specialists flow and the data they get.
const test = require('node:test');
const assert = require('node:assert/strict');

// An empty value (not delete) also stops dotenv from loading a real key from .env: no network calls
process.env.OPENAI_API_KEY = '';
const ai = require('../src/services/ai');
const { householdRecords } = require('../src/ai/agents');

const ids = { nika: 'a1', anna: 'a2' };
const data = {
  family: { name: 'The Miller family' },
  viewer: { id: ids.nika, name: 'Nika' },
  analytics: {
    period: { days: 7 },
    summary: { completed: 3, total: 5, completionRate: 60, activeChores: 2, activeResponsibilities: 2 },
    mentalByCategory: { planning: 1, remembering: 1, organizing: 0, coordinating: 0 },
    members: [
      { id: ids.nika, name: 'Nika Miller', activeChores: 1, completedChores: 2, responsibilities: 2, share: 62, mentalEffort: 5 },
      { id: ids.anna, name: 'Anna Miller', activeChores: 1, completedChores: 1, responsibilities: 0, share: 38, mentalEffort: 0 },
    ],
  },
  tasks: [
    { title: 'Cook dinner', assignee: ids.nika, repeat: 'daily', durationMinutes: 40, priority: 'high', status: 'todo' },
    { title: 'Wash the dishes', assignee: ids.anna, repeat: 'daily', durationMinutes: 15, priority: 'medium', status: 'todo' },
    { title: 'Old chore', assignee: ids.anna, repeat: 'none', durationMinutes: 30, priority: 'low', status: 'done' },
  ],
  responsibilities: [
    { title: 'Plan weekly meals', category: 'planning', owner: ids.nika, repeat: 'weekly', includes: 'Menu, shopping list', status: 'active' },
    { title: 'Remember school forms', category: 'remembering', owner: ids.nika, repeat: 'none', status: 'active' },
  ],
};

/** A stand-in for the OpenAI model: the manager calls all four specialists, then answers. */
function fakeProvider(log) {
  const ORDER = ['analyze_household_tasks', 'calculate_weekly_workload', 'analyze_workload_fairness', 'recommend_fair_distribution'];
  const text = (t) => ({ type: 'message', role: 'assistant', status: 'completed', content: [{ type: 'output_text', text: t }] });
  const model = {
    async getResponse(req) {
      const sdk = await import('@openai/agents');
      const usage = new sdk.Usage();
      const sys = req.systemInstructions || '';
      const items = Array.isArray(req.input) ? req.input : [{ role: 'user', content: req.input }];
      const userText = items
        .filter((i) => i.role === 'user')
        .map((i) => (typeof i.content === 'string' ? i.content : JSON.stringify(i.content)))
        .join('\n');
      if (sys.includes('You are HomeSync Manager')) {
        log.managerInstructions = sys;
        log.managerInput = userText;
        const done = items.filter((i) => i.type === 'function_call_result').length;
        if (done < ORDER.length) {
          const name = ORDER[done];
          // pass the household records on, as the manager is told to
          const args = JSON.stringify({ input: `${userText}\n\nTask for ${name}.` });
          return { usage, responseId: `m${done}`, output: [{ type: 'function_call', callId: `c${done}`, name, arguments: args, status: 'completed' }] };
        }
        return { usage, responseId: 'final', output: [text('## Summary\n- Nika: about 4.7 h of cooking a week\n- Anna: about 1.75 h of dishes a week')] };
      }
      const agent = sys.match(/You are the ([A-Za-z ]+Agent)/)?.[1] || 'unknown';
      log.specialists.push({ agent, sawRecords: userText.includes('Cook dinner') && userText.includes('every day') });
      return { usage, responseId: `s-${agent}`, output: [text(`${agent} findings.`)] };
    },
    // eslint-disable-next-line require-yield
    async *getStreamedResponse() {
      throw new Error('not used');
    },
  };
  return { getModel: () => model };
}

test('household records carry frequency, duration and owners for the agents', () => {
  const r = householdRecords(data);
  assert.match(r, /"Cook dinner" — done by Nika; frequency: every day \(7 times a week\); about 40 minutes each time/);
  assert.match(r, /"Plan weekly meals" — planning, owned by Nika; frequency: once a week; includes: Menu, shopping list/);
  assert.doesNotMatch(r, /Old chore/); // finished chores are left out
  assert.match(r, /Not recorded in HomeSync/); // the agents are told what is unknown
});

test('chat goes through the HomeSync Manager and all four specialists', async () => {
  const log = { specialists: [] };
  const messages = [
    { role: 'user', content: 'Hi' },
    { role: 'assistant', content: 'Hello! Ask me about your household.' },
    { role: 'user', content: 'Is our workload fair? How could we share it better?' },
  ];
  const out = await ai.chat(messages, data, { runner: { modelProvider: fakeProvider(log) } });

  assert.equal(out.source, 'agents');
  assert.deepEqual(out.agents, ['analyze_household_tasks', 'calculate_weekly_workload', 'analyze_workload_fairness', 'recommend_fair_distribution']);
  assert.match(out.reply, /Nika: about 4.7 h/);
  assert.deepEqual(
    log.specialists.map((s) => s.agent),
    ['Task Analysis Agent', 'Workload Calculation Agent', 'Fairness Analysis Agent', 'Recommendation Agent']
  );
  assert.ok(log.specialists.every((s) => s.sawRecords), 'every specialist got the household records');
  assert.match(log.managerInstructions, /HOMESYNC APP CONTEXT/);
  assert.match(log.managerInput, /HOUSEHOLD RECORDS/);
  assert.match(log.managerInput, /PREVIOUS CONVERSATION:\nUser: Hi\nHomeSync AI: Hello!/);
  assert.match(log.managerInput, /CURRENT QUESTION:\nIs our workload fair\?/);
});

test('if the agents fail, the chat still answers (rule-based without a key)', async () => {
  const broken = { getModel: () => ({ getResponse: async () => { throw new Error('model down'); }, async *getStreamedResponse() {} }) };
  const warn = console.warn;
  console.warn = () => {};
  try {
    const out = await ai.chat([{ role: 'user', content: 'How is our workload shared?' }], data, { runner: { modelProvider: broken } });
    assert.equal(out.source, 'rules');
    assert.match(out.reply, /Nika 62%/);
  } finally {
    console.warn = warn;
  }
});

test('records give the app totals and summarise follow-ups from assigning chores', () => {
  const members = [
    { id: 'n', name: 'Nika Miller', activeChores: 2, responsibilities: 1, share: 70, completedChores: 0 },
    { id: 'a', name: 'Anna Miller', activeChores: 0, responsibilities: 2, share: 30, completedChores: 0 },
  ];
  const r = householdRecords({
    family: { name: 'The Millers' },
    viewer: { name: 'Nika' },
    analytics: { members, period: { days: 7 } },
    tasks: [
      { title: 'Laundry', assignee: 'n', status: 'todo', durationMinutes: 60, priority: 'medium', repeat: 'weekly' },
      { title: 'Vacuum', assignee: 'n', status: 'todo', durationMinutes: 30, priority: 'low', repeat: 'none' },
    ],
    responsibilities: [
      { title: 'Plan meals', category: 'planning', owner: 'n', status: 'active', repeat: 'weekly' },
      { title: 'Plan trip', category: 'planning', owner: 'a', status: 'active' },
      { title: 'Follow up: Vacuum', category: 'coordinating', owner: 'a', status: 'active', source: 'delegation' },
    ],
  });
  assert.match(r, /- Nika: 2 active chores, about 90 minutes in total for one round of them; 1 mental-load responsibilities; 70%/);
  assert.match(r, /- Anna: 0 active chores, about 0 minutes .*; 1 mental-load responsibilities and 1 follow-ups; 30%/);
  assert.match(r, /- Anna: 1 \("Vacuum"\)/);
  assert.doesNotMatch(r, /"Follow up: Vacuum" —/); // not listed as a separate responsibility
});
