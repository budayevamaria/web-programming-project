const { test } = require('node:test');
const assert = require('node:assert/strict');
const { delegationFields, delegationOwner } = require('../src/services/delegation');
const { buildAnalytics, responsibilityEffort, DELEGATION_POINTS } = require('../src/services/effort');

const task = (over = {}) => ({
  title: 'Vacuum the living room',
  createdBy: 'anna',
  assignee: { _id: 'nika', name: 'Nika' },
  dueAt: new Date('2026-12-05T10:00:00Z'),
  status: 'todo',
  ...over,
});

test('the creator of a chore assigned to someone else owns the follow-up', () => {
  assert.equal(delegationOwner(task(), { assignerId: 'anna' }), 'anna');
  assert.equal(delegationOwner(task()), 'anna');
});

test('no delegation when people assign chores to themselves', () => {
  assert.equal(delegationOwner(task({ assignee: 'anna' }), { assignerId: 'anna' }), null);
});

test('reassigning keeps the follow-up with the creator', () => {
  assert.equal(delegationOwner(task({ assignee: 'ivan' }), { assignerId: 'nika', existingOwnerId: 'anna' }), 'anna');
  assert.equal(delegationOwner(task(), { existingOwnerId: 'ivan' }), 'anna');
  // reassigned to the creator: nothing to follow up
  assert.equal(delegationOwner(task({ assignee: 'anna' }), { assignerId: 'nika' }), null);
});

test('a task for everyone has no follow-up', () => {
  assert.equal(delegationOwner(task({ assignee: null }), { assignerId: 'anna' }), null);
});

test('if the creator has left the family, whoever assigns the task follows up', () => {
  assert.equal(delegationOwner(task({ assignee: 'ivan' }), { assignerId: 'nika', creatorGone: true }), 'nika');
  assert.equal(delegationOwner(task({ createdBy: null }), { existingOwnerId: 'ivan', creatorGone: true }), 'ivan');
});

test('the creator of a task cannot be changed', () => {
  const Task = require('../src/models/Task');
  const id = '64b000000000000000000001';
  const t = new Task({ family: id, title: 'Water plants', dueAt: new Date(), createdBy: id });
  t.isNew = false;
  t.createdBy = '64b000000000000000000002';
  assert.equal(String(t.createdBy), id);
  t.assignee = '64b000000000000000000002';
  assert.equal(String(t.assignee), '64b000000000000000000002');
});

test('the follow-up is a coordinating responsibility that mirrors the task', () => {
  const open = delegationFields(task(), 'anna');
  assert.equal(open.category, 'coordinating');
  assert.equal(open.owner, 'anna');
  assert.equal(open.title, 'Follow up: Vacuum the living room');
  assert.equal(open.status, 'active');
  assert.equal(open.completedAt, null);

  const completedAt = new Date('2026-12-05T11:00:00Z');
  const done = delegationFields(task({ status: 'done', completedAt }), 'anna');
  assert.equal(done.status, 'done');
  assert.equal(done.completedAt, completedAt);
  assert.ok(delegationFields(task({ title: 'x'.repeat(130) }), 'anna').title.length <= 120);
});

test('a delegation counts as mental effort for the assigner', () => {
  assert.equal(responsibilityEffort({ source: 'delegation', repeat: 'weekly' }), DELEGATION_POINTS);
  const a = buildAnalytics({
    members: [{ id: 'anna', name: 'Anna' }, { id: 'nika', name: 'Nika' }],
    tasks: [{ assignee: 'nika', status: 'todo', durationMinutes: 30, priority: 'medium' }],
    responsibilities: [{ owner: 'anna', category: 'coordinating', status: 'active', source: 'delegation' }],
    now: new Date('2026-12-04T12:00:00Z'),
  });
  const anna = a.members.find((m) => m.id === 'anna');
  assert.equal(anna.mentalEffort, DELEGATION_POINTS);
  assert.equal(anna.mentalByCategory.coordinating, 1);
});

test('only the assignee moves a task between stages; anyone moves a task for everyone', () => {
  const { canProgress } = require('../src/routes/tasks');
  const me = { _id: '64b000000000000000000001' };
  assert.equal(canProgress({ assignee: { _id: me._id, name: 'Nika' } }, me), true);
  assert.equal(canProgress({ assignee: '64b000000000000000000002' }, me), false);
  assert.equal(canProgress({ assignee: null }, me), true);
});

test('streaks count days in a row with a finished chore, and survive until the day is over', () => {
  const { streakDays } = require('../src/services/weekly');
  const now = new Date(2026, 11, 10, 15, 0); // Thu 10 Dec, 15:00
  const at = (day, h = 12) => new Date(2026, 11, day, h);
  assert.equal(streakDays([at(10), at(9), at(8), at(6)], now), 3);
  assert.equal(streakDays([at(9), at(8)], now), 2); // nothing yet today: still alive
  assert.equal(streakDays([at(8)], now), 0); // a whole day missed
  assert.equal(streakDays([], now), 0);
  assert.equal(streakDays([at(10, 9), at(10, 18)], now), 1); // two chores on one day = one day
});

test('the weekly summary covers this week, or on Monday the week that just ended', () => {
  const { summaryWeek, isoWeekId, summaryDay } = require('../src/services/weekly');
  assert.equal(isoWeekId(new Date(2026, 11, 10)), '2026-W50');
  assert.equal(isoWeekId(new Date(2027, 0, 1)), '2026-W53');
  const sunday = summaryWeek(new Date(2026, 11, 13, 20));
  assert.equal(sunday.id, '2026-W50');
  assert.equal(sunday.from.getDate(), 7);
  const monday = summaryWeek(new Date(2026, 11, 14, 9));
  assert.equal(monday.id, '2026-W50');
  assert.equal(monday.to.getDate(), 14);
  assert.equal(summaryDay(new Date(2026, 11, 10)), false);
  assert.equal(summaryDay(new Date(2026, 11, 13)), true);
});

test('starter packs give dated, shared chores', () => {
  const { starterTasks, PACK_KEYS } = require('../src/services/starterPacks');
  const now = new Date(2026, 11, 10, 21, 0);
  for (const key of PACK_KEYS) {
    const tasks = starterTasks(key, now);
    assert.ok(tasks.length >= 5);
    for (const t of tasks) {
      assert.equal(t.assignee, null);
      assert.ok(t.dueAt > now);
    }
  }
  assert.deepEqual(starterTasks('nope', now), []);
});

test('days and weeks follow the family’s clock, not the server’s', () => {
  const { startOfDay, streakDays, summaryDay, localAt, dayKey } = require('../src/services/weekly');
  const almaty = -300; // UTC+5
  // 21:30 UTC on Sat 12 Dec is already 02:30 on Sunday 13 Dec in Almaty
  const now = new Date(Date.UTC(2026, 11, 12, 21, 30));
  assert.equal(dayKey(now, almaty), '2026-12-13');
  assert.equal(startOfDay(now, almaty).toISOString(), '2026-12-12T19:00:00.000Z');
  assert.equal(summaryDay(now, almaty), true); // Sunday there
  assert.equal(summaryDay(now, 0), false); // still Saturday in UTC
  // chores at 23:00 Almaty on the 11th and 12th, and 01:00 on the 13th: three days in a row
  const done = [Date.UTC(2026, 11, 11, 18), Date.UTC(2026, 11, 12, 18), Date.UTC(2026, 11, 12, 20)].map((t) => new Date(t));
  assert.equal(streakDays(done, now, almaty), 3);
  // "tomorrow at 20:00" in Almaty is 15:00 UTC
  assert.equal(localAt(now, 1, 20, almaty).toISOString(), '2026-12-14T15:00:00.000Z');
});
