/**
 * Delegation: assigning a chore to someone else is mental work too. The person who
 * assigned it keeps track of it, checks in and follows up until it is done.
 *
 * The person who created a task thought of it and handed it out, so when the task is
 * assigned to someone else the creator automatically gets a "coordinating"
 * responsibility linked to it (source: 'delegation'). The creator never changes
 * (Task.createdBy is immutable); the assignee can. The follow-up closes when the task
 * is done, reopens with it, and goes away when the task is deleted or the creator
 * takes the task on themselves. Only if the creator has left the family does the
 * person who (re)assigned the task take it over.
 */
const Responsibility = require('../models/Responsibility');
const User = require('../models/User');

const idOf = (v) => (v == null ? null : String(v._id || v));

const DELEGATION_INCLUDES =
  'Assigned this chore to someone else: keeping track of it, checking in and following up until it is done.';

/** The responsibility fields a delegated task implies (pure, for tests). */
function delegationFields(task, assignerId) {
  const done = task.status === 'done';
  return {
    title: `Follow up: ${task.title}`.slice(0, 120),
    category: 'coordinating',
    owner: assignerId,
    deadline: task.dueAt || null,
    repeat: 'none', // a repeating chore creates a new task, and so a new delegation, each time
    includes: DELEGATION_INCLUDES,
    status: done ? 'done' : 'active',
    completedAt: done ? task.completedAt || new Date() : null,
  };
}

/**
 * Who should own the delegation: the task's creator if they are not the assignee, else nobody.
 * creatorGone: the creator has left the family, so whoever assigned it follows up instead.
 */
function delegationOwner(task, { assignerId, existingOwnerId, creatorGone = false } = {}) {
  const creator = creatorGone ? null : idOf(task.createdBy);
  const assigner = creator || idOf(assignerId) || idOf(existingOwnerId);
  // A task for everyone is shared, so nobody has to chase one person about it
  if (!assigner || !idOf(task.assignee) || assigner === idOf(task.assignee)) return null;
  return assigner;
}

/**
 * Create, update or remove the delegation responsibility for a saved task.
 * @param {object} task  Task document (saved)
 * @param {object} [opts]
 * @param {string} [opts.assignerId]  the person who just (re)assigned the task
 * @returns {Promise<object|null>} the delegation responsibility, or null
 */
async function syncDelegation(task, { assignerId } = {}) {
  const existing = await Responsibility.findOne({ relatedTask: task._id, source: 'delegation' });
  const creatorId = idOf(task.createdBy);
  const creatorGone = !creatorId || !(await User.exists({ _id: creatorId, family: task.family }));
  const owner = delegationOwner(task, { assignerId, existingOwnerId: existing?.owner, creatorGone });
  if (!owner) {
    if (existing) await existing.deleteOne();
    return null;
  }
  const fields = delegationFields(task, owner);
  if (existing) {
    Object.assign(existing, fields);
    await existing.save();
    return existing;
  }
  return Responsibility.create({
    ...fields,
    family: task.family,
    createdBy: owner,
    relatedTask: task._id,
    source: 'delegation',
  });
}

/** A task was deleted: its delegation goes with it. */
function removeDelegation(taskId) {
  return Responsibility.deleteMany({ relatedTask: taskId, source: 'delegation' });
}

module.exports = { syncDelegation, removeDelegation, delegationFields, delegationOwner, DELEGATION_INCLUDES };
