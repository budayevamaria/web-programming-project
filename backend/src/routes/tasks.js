const express = require('express');
const { z } = require('zod');
const Task = require('../models/Task');
const Responsibility = require('../models/Responsibility');
const Activity = require('../models/Activity');
const { requireAuth, requireFamily } = require('../middleware/auth');
const { ah, validate, HttpError } = require('../middleware/errors');
const { assertMembers } = require('../services/family');
const { nextOccurrence } = require('../services/recurrence');
const { estimateMinutes } = require('../services/ml');
const detector = require('../services/workDetector');
const { WORK_LABELS } = require('../models/WorkLabel');

const router = express.Router();
router.use(requireAuth, requireFamily);

const objectId = z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid id');
const POPULATE = [
  { path: 'assignee', select: 'name avatarColor' },
  { path: 'createdBy', select: 'name avatarColor' },
  { path: 'completedBy', select: 'name avatarColor' },
];

const person = (u) => (u && u._id ? { id: u._id.toString(), name: u.name, avatarColor: u.avatarColor } : null);

function serialize(t, related = []) {
  return {
    id: t._id.toString(),
    title: t.title,
    description: t.description,
    assignee: person(t.assignee),
    createdBy: person(t.createdBy),
    completedBy: person(t.completedBy),
    dueAt: t.dueAt,
    durationMinutes: t.durationMinutes,
    priority: t.priority,
    reminderMinutes: t.reminderMinutes,
    repeat: t.repeat,
    notifyAssignee: t.notifyAssignee,
    status: t.status,
    subtasks: (t.subtasks || []).map((s) => ({ id: s._id.toString(), title: s.title, done: s.done })),
    completedAt: t.completedAt,
    createdAt: t.createdAt,
    relatedResponsibilities: related,
    work: t.work && t.work.label
      ? { label: t.work.label, confidence: t.work.confidence, confident: t.work.confident, source: t.work.source }
      : null,
  };
}

const baseSchema = {
  title: z.string().trim().min(1, 'Give the task a title').max(120),
  description: z.string().trim().max(1000).optional(),
  assignee: objectId,
  dueAt: z.coerce.date(),
  durationMinutes: z.number().int().min(5).max(720).optional(),
  priority: z.enum(['low', 'medium', 'high']).optional(),
  reminderMinutes: z.number().int().min(0).max(10080).nullable().optional(),
  repeat: z.enum(['none', 'daily', 'weekly', 'monthly']).optional(),
  notifyAssignee: z.boolean().optional(),
  status: z.enum(['todo', 'in_progress', 'done']).optional(),
  subtasks: z
    .array(z.object({ id: z.string().optional(), title: z.string().trim().min(1).max(120), done: z.boolean().optional() }))
    .max(30)
    .optional(),
};
// workLabel: the kind of work a person chose (otherwise the detector labels the task)
const createSchema = z.object({ ...baseSchema, workLabel: z.enum(WORK_LABELS).optional() });
const updateSchema = z.object({ ...baseSchema, workLabel: z.enum(WORK_LABELS).optional() }).partial();

function startOfWeek(d = new Date()) {
  const s = new Date(d);
  const day = (s.getDay() + 6) % 7; // Monday = 0
  s.setDate(s.getDate() - day);
  s.setHours(0, 0, 0, 0);
  return s;
}

// GET /api/tasks?view=all|mine|high|week&status=&q=&from=&to=&limit=
router.get(
  '/',
  ah(async (req, res) => {
    const family = req.familyId;
    const { view = 'all', status, q, from, to } = req.query;
    const limit = Math.min(Number(req.query.limit) || 200, 500);

    const filter = { family };
    if (view === 'mine') filter.assignee = req.user._id;
    if (view === 'high') filter.priority = 'high';
    if (view === 'week') {
      const s = startOfWeek();
      filter.dueAt = { $gte: s, $lt: new Date(s.getTime() + 7 * 86400000) };
    }
    if (from || to) {
      filter.dueAt = { ...(filter.dueAt || {}) };
      if (from) filter.dueAt.$gte = new Date(from);
      if (to) filter.dueAt.$lte = new Date(to);
    }
    if (status) filter.status = status;
    if (q) filter.title = { $regex: q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' };

    const sevenDaysAgo = new Date(Date.now() - 7 * 86400000);
    const [tasks, total, mine, high, week, statusCounts, completedRecently] = await Promise.all([
      // Open tasks first (soonest due), then done ones (most recent first)
      Task.find(filter).populate(POPULATE).sort({ status: -1, dueAt: 1 }).limit(limit),
      Task.countDocuments({ family }),
      Task.countDocuments({ family, assignee: req.user._id }),
      Task.countDocuments({ family, priority: 'high' }),
      Task.countDocuments({
        family,
        dueAt: { $gte: startOfWeek(), $lt: new Date(startOfWeek().getTime() + 7 * 86400000) },
      }),
      Task.aggregate([{ $match: { family } }, { $group: { _id: '$status', n: { $sum: 1 } } }]),
      Task.countDocuments({ family, status: 'done', completedAt: { $gte: sevenDaysAgo } }),
    ]);

    // Sort: in progress → to do → done, then by due date
    const order = { in_progress: 0, todo: 1, done: 2 };
    tasks.sort((a, b) => order[a.status] - order[b.status] || (a.status === 'done'
      ? new Date(b.completedAt || b.dueAt) - new Date(a.completedAt || a.dueAt)
      : new Date(a.dueAt) - new Date(b.dueAt)));

    await detector.labelTasks(tasks, family); // tasks without a kind of work get one

    const byStatus = Object.fromEntries(statusCounts.map((s) => [s._id, s.n]));
    res.json({
      tasks: tasks.map((t) => serialize(t)),
      counts: {
        all: total,
        mine,
        high,
        week,
        todo: byStatus.todo || 0,
        in_progress: byStatus.in_progress || 0,
        done: byStatus.done || 0,
        completedLast7Days: completedRecently,
      },
    });
  })
);

// ML-powered duration estimate for the create form
router.post(
  '/estimate',
  validate(z.object({ title: z.string().trim().min(1).max(120), description: z.string().max(1000).optional() })),
  ah(async (req, res) => {
    res.json(await estimateMinutes(req.body.title, req.body.description));
  })
);

router.post(
  '/',
  validate(createSchema),
  ah(async (req, res) => {
    await assertMembers(req.familyId, [req.body.assignee]);
    const { workLabel, ...body } = req.body;
    const [estimate, work] = await Promise.all([
      body.durationMinutes == null ? estimateMinutes(body.title, body.description) : null,
      workLabel ? detector.personWork(workLabel) : detector.workForTitle(body.title, req.familyId),
    ]);
    if (estimate) body.durationMinutes = estimate.minutes;
    const task = await Task.create({ ...body, work, family: req.familyId, createdBy: req.user._id });
    Activity.log(req.familyId, req.user._id, 'added', 'New task', task.title);
    await task.populate(POPULATE);
    res.status(201).json({ task: serialize(task) });
  })
);

async function loadTask(req) {
  const task = await Task.findOne({ _id: req.params.id, family: req.familyId }).populate(POPULATE);
  if (!task) throw new HttpError(404, 'Task not found');
  return task;
}

router.get(
  '/:id',
  ah(async (req, res) => {
    const task = await loadTask(req);
    await detector.labelTasks([task], req.familyId);
    const related = await Responsibility.find({ relatedTask: task._id, status: 'active' })
      .populate('owner', 'name avatarColor')
      .lean();
    res.json({
      task: serialize(
        task,
        related.map((r) => ({ id: r._id.toString(), title: r.title, category: r.category, owner: person(r.owner) }))
      ),
    });
  })
);

/** Mark done and, for repeating chores, schedule the next one. */
async function completeTask(task, user, familyId) {
  const wasDone = task.status === 'done';
  task.status = 'done';
  task.completedAt = task.completedAt || new Date();
  task.completedBy = task.completedBy || user._id;
  task.subtasks.forEach((s) => {
    s.done = true;
  });
  await task.save();
  if (wasDone) return null;
  Activity.log(familyId, user._id, 'completed', 'Chore completed', task.title);

  const nextDue = nextOccurrence(task.dueAt, task.repeat);
  if (!nextDue) return null;
  const next = await Task.create({
    family: familyId,
    title: task.title,
    description: task.description,
    assignee: task.assignee._id || task.assignee,
    createdBy: task.createdBy._id || task.createdBy,
    dueAt: nextDue,
    durationMinutes: task.durationMinutes,
    priority: task.priority,
    reminderMinutes: task.reminderMinutes,
    repeat: task.repeat,
    notifyAssignee: task.notifyAssignee,
    subtasks: task.subtasks.map((s) => ({ title: s.title, done: false })),
    work: task.work ? task.work.toObject?.() || task.work : null,
  });
  return next._id.toString();
}

router.patch(
  '/:id',
  validate(updateSchema),
  ah(async (req, res) => {
    const task = await loadTask(req);
    if (req.body.assignee) await assertMembers(req.familyId, [req.body.assignee]);
    const { status, subtasks, workLabel, ...rest } = req.body;
    const renamed = rest.title !== undefined && rest.title !== task.title;
    const before = task.work && task.work.source !== 'person' ? task.work : null; // what the model had said
    Object.assign(task, rest);
    if (workLabel) {
      // A person corrected the label: it sticks, and it becomes training data
      task.work = detector.personWork(workLabel);
      await detector.saveLabel({
        familyId: req.familyId,
        userId: req.user._id,
        text: task.title,
        label: workLabel,
        predicted: before ? before.label : null,
        confidence: before ? before.confidence : null,
        source: 'task-form',
      });
    } else if (renamed && task.work?.source !== 'person') {
      task.work = await detector.workForTitle(task.title, req.familyId);
    }
    if (subtasks) {
      task.subtasks = subtasks.map((s) => ({ ...(s.id ? { _id: s.id } : {}), title: s.title, done: !!s.done }));
    }
    let nextTaskId = null;
    if (status === 'done') {
      nextTaskId = await completeTask(task, req.user, req.familyId);
    } else {
      if (status) {
        task.status = status;
        task.completedAt = null;
        task.completedBy = null;
      }
      await task.save();
    }
    await task.populate(POPULATE);
    res.json({ task: serialize(task), nextTaskId });
  })
);

router.post(
  '/:id/complete',
  ah(async (req, res) => {
    const task = await loadTask(req);
    const nextTaskId = await completeTask(task, req.user, req.familyId);
    await task.populate(POPULATE);
    res.json({ task: serialize(task), nextTaskId });
  })
);

// Toggle a checklist step; starting the first step moves the task to "in progress"
router.patch(
  '/:id/subtasks/:subId',
  validate(z.object({ done: z.boolean() })),
  ah(async (req, res) => {
    const task = await loadTask(req);
    const sub = task.subtasks.id(req.params.subId);
    if (!sub) throw new HttpError(404, 'Step not found');
    sub.done = req.body.done;
    if (task.status === 'todo' && req.body.done) task.status = 'in_progress';
    await task.save();
    await task.populate(POPULATE);
    res.json({ task: serialize(task) });
  })
);

router.delete(
  '/:id',
  ah(async (req, res) => {
    const task = await loadTask(req);
    await Responsibility.updateMany({ relatedTask: task._id }, { relatedTask: null });
    await task.deleteOne();
    res.status(204).end();
  })
);

module.exports = router;
module.exports.serialize = serialize;
