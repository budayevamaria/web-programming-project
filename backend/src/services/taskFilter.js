/**
 * The MongoDB filter behind the Tasks page's search and filters (GET /api/tasks).
 *
 *   view      all | mine (yours + everyone's) | high | week (this calendar week)
 *   status    todo | in_progress | done
 *   assignee  a member's id, or "everyone" (tasks for the whole family)
 *   priority  low | medium | high
 *   work      physical | planning | remembering | organizing | coordinating (the kind of work)
 *   due       overdue | today | next7 | later | repeating
 *   q         words in the title or description, or a family member's name
 *   from, to  due between these dates
 *
 * Every filter narrows the list (they combine with AND). Unknown values are ignored.
 */
const { startOfDay, startOfWeek, DAY } = require('./weekly');

const STATUSES = ['todo', 'in_progress', 'done'];
const PRIORITIES = ['low', 'medium', 'high'];
const WORK = ['physical', 'planning', 'remembering', 'organizing', 'coordinating'];
const DUE = ['overdue', 'today', 'next7', 'later', 'repeating'];
const isId = (v) => typeof v === 'string' && /^[0-9a-fA-F]{24}$/.test(v);
const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const validDate = (v) => (v && !Number.isNaN(new Date(v).getTime()) ? new Date(v) : null);

/**
 * @param {object} query  req.query
 * @param {object} ctx    { familyId, userId, now, tz, peopleIds: ids of members whose name matches q }
 * @returns {{ filter: object, work: string|null }} work: the kind of work, checked again after
 *          tasks without a label get one (see workDetector.labelTasks)
 */
function taskFilter(query, { familyId, userId, now = new Date(), tz, peopleIds = [] }) {
  const and = [];
  const { view, status, assignee, priority, work, due } = query;
  const q = typeof query.q === 'string' ? query.q.trim().slice(0, 100) : '';

  if (view === 'mine') and.push({ assignee: { $in: [userId, null] } }); // "Mine" includes the tasks for everyone
  if (view === 'high') and.push({ priority: 'high' });
  if (view === 'week') {
    const s = startOfWeek(now, tz);
    and.push({ dueAt: { $gte: s, $lt: new Date(s.getTime() + 7 * DAY) } });
  }

  if (STATUSES.includes(status)) and.push({ status });
  if (assignee === 'everyone') and.push({ assignee: null });
  else if (isId(assignee)) and.push({ assignee });
  if (PRIORITIES.includes(priority)) and.push({ priority });

  if (DUE.includes(due)) {
    const today = startOfDay(now, tz);
    if (due === 'overdue') and.push({ status: { $ne: 'done' }, dueAt: { $lt: now } });
    if (due === 'today') and.push({ dueAt: { $gte: today, $lt: startOfDay(new Date(today.getTime() + 1.5 * DAY), tz) } });
    if (due === 'next7') and.push({ dueAt: { $gte: now, $lt: new Date(now.getTime() + 7 * DAY) } });
    if (due === 'later') and.push({ dueAt: { $gte: new Date(now.getTime() + 7 * DAY) } });
    if (due === 'repeating') and.push({ repeat: { $in: ['daily', 'weekly', 'monthly'] } });
  }

  const from = validDate(query.from);
  const to = validDate(query.to);
  if (from) and.push({ dueAt: { $gte: from } });
  if (to) and.push({ dueAt: { $lte: to } });

  // Tasks not labelled yet are kept here and labelled before the final check
  const kind = WORK.includes(work) ? work : null;
  if (kind) and.push({ $or: [{ 'work.label': kind }, { work: null }] });

  if (q) {
    const re = { $regex: escapeRe(q), $options: 'i' };
    const or = [{ title: re }, { description: re }];
    if (peopleIds.length) or.push({ assignee: { $in: peopleIds } });
    and.push({ $or: or });
  }

  return { filter: and.length ? { family: familyId, $and: and } : { family: familyId }, work: kind };
}

module.exports = { taskFilter, escapeRe, STATUSES, PRIORITIES, WORK, DUE };
