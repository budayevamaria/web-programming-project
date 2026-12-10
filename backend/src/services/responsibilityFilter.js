/**
 * The MongoDB filter behind the Mental Load page's search and filters (GET /api/responsibilities).
 *
 *   status    active (default) | done | all
 *   category  planning | remembering | organizing | coordinating
 *   owner     a member's id, or "me"
 *   source    person (added by someone) | delegation (follow-ups added when a chore is assigned to someone else)
 *   due       overdue | next7 | repeating | ongoing (no date, doesn't repeat)
 *   q         words in the title or "includes", or a family member's name
 *
 * Every filter narrows the list (they combine with AND). Unknown values are ignored.
 */
const { escapeRe } = require('./taskFilter');

const CATEGORIES = ['planning', 'remembering', 'organizing', 'coordinating'];
const SOURCES = ['person', 'delegation'];
const DUE = ['overdue', 'next7', 'repeating', 'ongoing'];
const DAY = 86400000;
const isId = (v) => typeof v === 'string' && /^[0-9a-fA-F]{24}$/.test(v);

/**
 * @param {object} query  req.query
 * @param {object} ctx    { familyId, userId, now, peopleIds: ids of members whose name matches q }
 */
function responsibilityFilter(query, { familyId, userId, now = new Date(), peopleIds = [] }) {
  const and = [];
  const { status, category, owner, source, due } = query;
  const q = typeof query.q === 'string' ? query.q.trim().slice(0, 100) : '';

  if (status === 'done') and.push({ status: 'done' });
  else if (status !== 'all') and.push({ status: 'active' });
  if (CATEGORIES.includes(category)) and.push({ category });
  if (owner === 'me') and.push({ owner: userId });
  else if (isId(owner)) and.push({ owner });
  if (SOURCES.includes(source)) and.push(source === 'person' ? { source: { $ne: 'delegation' } } : { source: 'delegation' });

  if (DUE.includes(due)) {
    if (due === 'overdue') and.push({ status: 'active', deadline: { $ne: null, $lt: now } });
    if (due === 'next7') and.push({ deadline: { $gte: now, $lt: new Date(now.getTime() + 7 * DAY) } });
    if (due === 'repeating') and.push({ repeat: { $in: ['daily', 'weekly', 'monthly'] } });
    if (due === 'ongoing') and.push({ deadline: null, repeat: 'none' });
  }

  if (q) {
    const re = { $regex: escapeRe(q), $options: 'i' };
    const or = [{ title: re }, { includes: re }];
    if (peopleIds.length) or.push({ owner: { $in: peopleIds } });
    and.push({ $or: or });
  }

  return { family: familyId, $and: and };
}

module.exports = { responsibilityFilter, CATEGORIES, SOURCES, DUE };
