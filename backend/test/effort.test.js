const { test } = require('node:test');
const assert = require('node:assert/strict');
const { buildAnalytics, choreEffort, responsibilityEffort, gini } = require('../src/services/effort');
const { nextOccurrence } = require('../src/services/recurrence');
const { fallbackRecommendations, fallbackChat } = require('../src/services/ai');
const { fallbackClassify, fallbackEstimate } = require('../src/services/ml');
const { makeInviteCode } = require('../src/models/Family');

const now = new Date('2026-11-16T12:00:00Z');
const daysAgo = (n) => new Date(now.getTime() - n * 86400000);
const members = [
  { id: 'a', name: 'Nika', avatarColor: '#fff' },
  { id: 'b', name: 'Anna', avatarColor: '#fff' },
];

test('chore and responsibility effort', () => {
  assert.equal(choreEffort({ durationMinutes: 60, priority: 'medium' }), 6);
  assert.equal(choreEffort({ durationMinutes: 60, priority: 'high' }), 7.5);
  assert.equal(choreEffort({ durationMinutes: 30, priority: 'low' }), 2.4);
  assert.equal(responsibilityEffort({ repeat: 'none' }), 4);
  assert.equal(responsibilityEffort({ repeat: 'weekly' }), 6);
});

test('gini is 0 for equal and 1 for all-on-one', () => {
  assert.equal(gini([5, 5, 5]), 0);
  assert.equal(gini([10, 0]), 1);
});

test('nextOccurrence', () => {
  const d = new Date('2026-11-16T10:00:00Z');
  assert.equal(nextOccurrence(d, 'none'), null);
  assert.equal(nextOccurrence(d, 'weekly').toISOString(), '2026-11-23T10:00:00.000Z');
  assert.equal(nextOccurrence(d, 'daily').toISOString(), '2026-11-17T10:00:00.000Z');
});

test('analytics: shares, completion and check-in', () => {
  const tasks = [
    { assignee: 'a', status: 'todo', durationMinutes: 60, priority: 'medium', dueAt: now },
    { assignee: 'a', status: 'done', completedBy: 'a', completedAt: daysAgo(1), durationMinutes: 60, priority: 'medium', dueAt: daysAgo(1) },
    { assignee: 'b', status: 'done', completedBy: 'b', completedAt: daysAgo(2), durationMinutes: 30, priority: 'medium', dueAt: daysAgo(2) },
    { assignee: 'b', status: 'done', completedBy: 'b', completedAt: daysAgo(9), durationMinutes: 30, priority: 'medium', dueAt: daysAgo(9) },
  ];
  const responsibilities = [
    { owner: 'a', category: 'planning', status: 'active', repeat: 'none' },
    { owner: 'a', category: 'remembering', status: 'active', repeat: 'none' },
  ];
  const out = buildAnalytics({ members, tasks, responsibilities, days: 7, now });

  // Nika: 6 (active) + 6 (done) + 4 + 4 = 20; Anna: 3 → 87% / 13%
  const nika = out.members.find((m) => m.id === 'a');
  const anna = out.members.find((m) => m.id === 'b');
  assert.equal(nika.totalEffort, 20);
  assert.equal(anna.totalEffort, 3);
  assert.equal(nika.share, 87);
  assert.equal(nika.responsibilities, 2);
  assert.equal(nika.activeChores, 1);
  assert.equal(out.members[0].id, 'a');

  // Period has 3 tasks (one due now, two completed in range); 2 done → 67%
  assert.equal(out.summary.total, 3);
  assert.equal(out.summary.completed, 2);
  assert.equal(out.summary.completionRate, 67);
  assert.equal(out.trend.days.length, 7);
  assert.equal(out.trend.completed, 2);
  assert.equal(out.trend.previousCompleted, 1);
  assert.equal(out.trend.changePct, 100);
  assert.equal(out.mentalByCategory.planning, 1);
  assert.ok(out.checkIn && out.checkIn.name === 'Nika');
});

test('analytics with no data is calm', () => {
  const out = buildAnalytics({ members, tasks: [], responsibilities: [], now });
  assert.equal(out.balanceScore, 100);
  assert.equal(out.checkIn, null);
  assert.equal(out.summary.completionRate, 0);
});

test('rule-based AI fallbacks use household data', () => {
  const analytics = buildAnalytics({
    members,
    tasks: [{ assignee: 'a', status: 'todo', durationMinutes: 60, priority: 'medium', dueAt: now }],
    responsibilities: [{ _id: 'r1', owner: 'a', category: 'planning', status: 'active', title: 'Plan weekly meals' }],
    now,
  });
  const recs = fallbackRecommendations({
    analytics,
    responsibilities: [{ owner: 'a', category: 'planning', status: 'active', title: 'Plan weekly meals' }],
  });
  assert.equal(recs.length, 3);
  assert.equal(recs[0].type, 'mental');
  assert.match(recs[0].title, /plan weekly meals/i);
  assert.equal(recs[0].action.ownerId, 'b');
  const reply = fallbackChat('How is our workload shared?', { analytics, viewer: { id: 'a', name: 'Nika' } });
  assert.match(reply, /Nika 100%/);
});

test('ML fallbacks', () => {
  assert.equal(fallbackClassify('Remember school forms').category, 'remembering');
  assert.equal(fallbackClassify('Book dentist appointment').category, 'organizing');
  assert.equal(fallbackEstimate('Take out the trash').minutes, 15);
});

test('invite codes look like MILLER26', () => {
  assert.match(makeInviteCode('The Miller family'), /^MILLER\d{2}$/);
  assert.match(makeInviteCode(''), /^[A-Z]{5}\d{2}$/);
});
