// Next week's workload forecast: the inputs built for the ML service, and the fallback when it is down.
const test = require('node:test');
const assert = require('node:assert/strict');

process.env.ML_SERVICE_URL = 'http://127.0.0.1:9'; // nothing listens there: the fallback is used
const { buildFeatures, fallbackForecast, forecastWorkload, occurrences } = require('../src/services/workload');

const DAY = 86400000;
const now = new Date('2026-12-10T09:00:00Z');
const at = (days) => new Date(now.getTime() + days * DAY);
const members = [
  { id: 'a1', name: 'Nika Miller', avatarColor: '#c6d99b' },
  { id: 'a2', name: 'Anna Miller', avatarColor: '#b8b1da' },
];

const tasks = [
  // Nika: a daily 30-minute chore starting tomorrow -> 7 times in the coming week (days 1..7, day 7 excluded)
  { assignee: 'a1', status: 'todo', dueAt: at(1), repeat: 'daily', durationMinutes: 30 },
  // Nika: a one-off 60-minute chore in 3 days, and one overdue since yesterday
  { assignee: 'a1', status: 'todo', dueAt: at(3), repeat: 'none', durationMinutes: 60 },
  { assignee: 'a1', status: 'todo', dueAt: at(-1), repeat: 'none', durationMinutes: 45 },
  // Anna: a weekly chore that is due after the coming week
  { assignee: 'a2', status: 'todo', dueAt: at(9), repeat: 'weekly', durationMinutes: 90 },
  // For everyone: 120 minutes in 2 days -> 60 each
  { assignee: null, status: 'todo', dueAt: at(2), repeat: 'none', durationMinutes: 120 },
  // History: Anna finished 50 minutes 3 days ago and 40 minutes 10 days ago (both were hers)
  { assignee: 'a2', status: 'done', dueAt: at(-3), completedAt: at(-3), completedBy: 'a2', durationMinutes: 50 },
  { assignee: 'a2', status: 'done', dueAt: at(-10), completedAt: at(-10), completedBy: 'a2', durationMinutes: 40 },
  // Anna also had 100 minutes due last week that she did not finish -> she finished 90 of 190
  { assignee: 'a2', status: 'todo', dueAt: at(-5), repeat: 'none', durationMinutes: 100 },
];
const responsibilities = [
  { owner: 'a1', status: 'active', source: 'person' },
  { owner: 'a1', status: 'active', source: 'delegation' }, // a follow-up: not counted
  { owner: 'a2', status: 'done', source: 'person' },
];
const events = [{ start: at(2) }, { start: at(5) }, { start: at(10) }];

test('repeating chores are counted for every repeat in the week', () => {
  assert.equal(occurrences({ dueAt: at(1), repeat: 'daily' }, now, at(7)).length, 6);
  assert.equal(occurrences({ dueAt: at(-2), repeat: 'weekly' }, now, at(7)).length, 1);
  assert.equal(occurrences({ dueAt: at(-2), repeat: 'none' }, now, at(7)).length, 0);
});

test('features for each member', () => {
  const [nika, anna] = buildFeatures({ members, tasks, responsibilities, events, now });
  assert.deepEqual(nika, {
    id: 'a1',
    planned_minutes: 6 * 30 + 60,
    planned_tasks: 7,
    recurring_minutes: 180,
    shared_minutes: 60,
    overdue_minutes: 45,
    done_last_week: 0,
    done_2_weeks_ago: 0,
    done_avg_4_weeks: 0,
    completion_rate: 0, // 45 minutes were due and nothing was done
    mental_load: 1,
    family_size: 2,
    events: 2,
  });
  assert.equal(anna.planned_minutes, 0);
  assert.equal(anna.overdue_minutes, 100);
  assert.equal(anna.done_last_week, 50);
  assert.equal(anna.done_2_weeks_ago, 40);
  assert.equal(anna.done_avg_4_weeks, 23); // 90 / 4, rounded
  assert.equal(anna.completion_rate, 0.474); // 90 of 190
  assert.equal(anna.mental_load, 0);
});

test('nothing due and no history counts as finishing everything', () => {
  const [f] = buildFeatures({ members: [members[0]], tasks: [], responsibilities: [], events: [], now });
  assert.equal(f.completion_rate, 1);
  assert.equal(f.planned_minutes, 0);
});

test('fallback: the plan scaled by how much the person finishes', () => {
  const [r] = fallbackForecast([{ id: 'x', planned_minutes: 200, completion_rate: 0.5, overdue_minutes: 100, shared_minutes: 40 }]);
  assert.equal(r.minutes, 155); // 100 + 35 + 20
  assert.ok(r.low <= r.minutes && r.minutes <= r.high);
  assert.equal(r.share, 100);
  assert.equal(r.vsPlanned, -45);
});

test('forecast without the ML service uses the fallback for everyone', async () => {
  const out = await forecastWorkload({ members, tasks, responsibilities, events, now });
  assert.equal(out.source, 'fallback');
  assert.equal(out.members.length, 2);
  assert.equal(out.familyMinutes, out.members.reduce((s, m) => s + m.minutes, 0));
  assert.ok(out.members[0].minutes >= out.members[1].minutes); // busiest first
  assert.equal(out.members.find((m) => m.id === 'a1').plannedMinutes, 240);
});
