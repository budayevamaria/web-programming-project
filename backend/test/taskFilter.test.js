// The Tasks page's filters: which MongoDB conditions each one adds.
const test = require('node:test');
const assert = require('node:assert/strict');
const { taskFilter } = require('../src/services/taskFilter');

const ctx = { familyId: 'fam', userId: 'me', now: new Date('2026-12-10T12:00:00Z'), tz: 0 };
const conds = (query, extra = {}) => taskFilter(query, { ...ctx, ...extra }).filter.$and || [];

test('no filters: just the family', () => {
  assert.deepEqual(taskFilter({}, ctx), { filter: { family: 'fam' }, work: null });
});

test('person: a member or the tasks for everyone', () => {
  assert.deepEqual(conds({ assignee: '0123456789abcdef01234567' }), [{ assignee: '0123456789abcdef01234567' }]);
  assert.deepEqual(conds({ assignee: 'everyone' }), [{ assignee: null }]);
  assert.deepEqual(conds({ assignee: 'not-an-id' }), []);
});

test('priority and status', () => {
  assert.deepEqual(conds({ priority: 'low', status: 'done' }), [{ status: 'done' }, { priority: 'low' }]);
  assert.deepEqual(conds({ priority: 'urgent', status: 'whatever' }), []);
});

test('due: overdue, today, next 7 days, later, repeating', () => {
  assert.deepEqual(conds({ due: 'overdue' }), [{ status: { $ne: 'done' }, dueAt: { $lt: ctx.now } }]);
  assert.deepEqual(conds({ due: 'today' }), [
    { dueAt: { $gte: new Date('2026-12-10T00:00:00Z'), $lt: new Date('2026-12-11T00:00:00Z') } },
  ]);
  assert.deepEqual(conds({ due: 'next7' }), [{ dueAt: { $gte: ctx.now, $lt: new Date('2026-12-17T12:00:00Z') } }]);
  assert.deepEqual(conds({ due: 'later' }), [{ dueAt: { $gte: new Date('2026-12-17T12:00:00Z') } }]);
  assert.deepEqual(conds({ due: 'repeating' }), [{ repeat: { $in: ['daily', 'weekly', 'monthly'] } }]);
});

test('kind of work keeps unlabelled tasks for the label check after the query', () => {
  const { filter, work } = taskFilter({ work: 'planning' }, ctx);
  assert.equal(work, 'planning');
  assert.deepEqual(filter.$and, [{ $or: [{ 'work.label': 'planning' }, { work: null }] }]);
  assert.equal(taskFilter({ work: 'dancing' }, ctx).work, null);
});

test('search: title, description and people by name; special characters are literal', () => {
  assert.deepEqual(conds({ q: ' a.b ' }, { peopleIds: ['p1'] }), [
    { $or: [{ title: { $regex: 'a\\.b', $options: 'i' } }, { description: { $regex: 'a\\.b', $options: 'i' } }, { assignee: { $in: ['p1'] } }] },
  ]);
});

test('filters combine, including a view tab and a date range, without overwriting each other', () => {
  const c = conds({ view: 'mine', due: 'next7', from: '2026-12-12', to: 'nonsense', assignee: 'everyone' });
  assert.deepEqual(c[0], { assignee: { $in: ['me', null] } });
  assert.equal(c.length, 4);
  assert.deepEqual(c[3], { dueAt: { $gte: new Date('2026-12-12') } });
});
