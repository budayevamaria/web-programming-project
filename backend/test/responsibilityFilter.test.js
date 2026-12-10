// The Mental Load page's filters: which MongoDB conditions each one adds.
const test = require('node:test');
const assert = require('node:assert/strict');
const { responsibilityFilter } = require('../src/services/responsibilityFilter');

const now = new Date('2026-12-10T12:00:00Z');
const ctx = { familyId: 'fam', userId: 'me', now };
const conds = (query, extra = {}) => responsibilityFilter(query, { ...ctx, ...extra }).$and;

test('active by default; done; all', () => {
  assert.deepEqual(conds({}), [{ status: 'active' }]);
  assert.deepEqual(conds({ status: 'done' }), [{ status: 'done' }]);
  assert.deepEqual(conds({ status: 'all' }), []);
  assert.equal(responsibilityFilter({}, ctx).family, 'fam');
});

test('category, person and type', () => {
  assert.deepEqual(conds({ status: 'all', category: 'planning' }), [{ category: 'planning' }]);
  assert.deepEqual(conds({ status: 'all', owner: 'me' }), [{ owner: 'me' }]);
  assert.deepEqual(conds({ status: 'all', owner: '0123456789abcdef01234567' }), [{ owner: '0123456789abcdef01234567' }]);
  assert.deepEqual(conds({ status: 'all', source: 'delegation' }), [{ source: 'delegation' }]);
  assert.deepEqual(conds({ status: 'all', source: 'person' }), [{ source: { $ne: 'delegation' } }]);
  // unknown values are ignored instead of failing
  assert.deepEqual(conds({ status: 'all', category: 'x', owner: 'bad', source: 'x', due: 'x' }), []);
});

test('when: overdue, next 7 days, repeating, ongoing', () => {
  assert.deepEqual(conds({ status: 'all', due: 'overdue' }), [{ status: 'active', deadline: { $ne: null, $lt: now } }]);
  assert.deepEqual(conds({ status: 'all', due: 'next7' }), [{ deadline: { $gte: now, $lt: new Date('2026-12-17T12:00:00Z') } }]);
  assert.deepEqual(conds({ status: 'all', due: 'repeating' }), [{ repeat: { $in: ['daily', 'weekly', 'monthly'] } }]);
  assert.deepEqual(conds({ status: 'all', due: 'ongoing' }), [{ deadline: null, repeat: 'none' }]);
});

test('search: title, what it includes and people by name', () => {
  assert.deepEqual(conds({ status: 'all', q: 'dentist?' }, { peopleIds: ['p1'] }), [
    { $or: [{ title: { $regex: 'dentist\\?', $options: 'i' } }, { includes: { $regex: 'dentist\\?', $options: 'i' } }, { owner: { $in: ['p1'] } }] },
  ]);
});
