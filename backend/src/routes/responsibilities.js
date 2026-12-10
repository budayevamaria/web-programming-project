const express = require('express');
const User = require('../models/User');
const { avatarUrl } = User;
const { z } = require('zod');
const Responsibility = require('../models/Responsibility');
const Task = require('../models/Task');
const Activity = require('../models/Activity');
const { requireAuth, requireFamily } = require('../middleware/auth');
const { ah, validate, HttpError } = require('../middleware/errors');
const { assertMembers } = require('../services/family');
const { nextOccurrence } = require('../services/recurrence');
const { classifyResponsibility } = require('../services/ml');
const { mentalCounts } = require('../services/effort');
const { responsibilityFilter } = require('../services/responsibilityFilter');
const { escapeRe } = require('../services/taskFilter');

const router = express.Router();
router.use(requireAuth, requireFamily);

const objectId = z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid id');
const POPULATE = [
  { path: 'owner', select: 'name avatarColor avatarVersion' },
  {
    path: 'relatedTask',
    select: 'title assignee createdBy status',
    populate: [
      { path: 'assignee', select: 'name' },
      { path: 'createdBy', select: 'name avatarColor avatarVersion' },
    ],
  },
];
const person = (u) => (u && u._id ? { id: u._id.toString(), name: u.name, avatarColor: u.avatarColor, avatarUrl: avatarUrl(u) } : null);

function serialize(r) {
  const t = r.relatedTask;
  return {
    id: r._id.toString(),
    title: r.title,
    category: r.category,
    owner: person(r.owner),
    deadline: r.deadline,
    repeat: r.repeat,
    reminderMinutes: r.reminderMinutes,
    includes: r.includes,
    relatedTask:
      t && t._id
        ? { id: t._id.toString(), title: t.title, status: t.status, assignee: person(t.assignee), createdBy: person(t.createdBy) }
        : null,
    status: r.status,
    source: r.source || 'person',
    completedAt: r.completedAt,
    createdAt: r.createdAt,
  };
}

const baseSchema = {
  title: z.string().trim().min(1, 'Give the responsibility a title').max(120),
  category: z.enum(['planning', 'remembering', 'organizing', 'coordinating']),
  owner: objectId,
  deadline: z.coerce.date().nullable().optional(),
  repeat: z.enum(['none', 'daily', 'weekly', 'monthly']).optional(),
  reminderMinutes: z.number().int().min(0).max(10080).nullable().optional(),
  includes: z.string().trim().max(1000).optional(),
  relatedTask: objectId.nullable().optional(),
  status: z.enum(['active', 'done']).optional(),
};

async function assertTask(familyId, taskId) {
  if (taskId && !(await Task.exists({ _id: taskId, family: familyId }))) {
    throw new HttpError(400, 'Related chore not found');
  }
}

router.get(
  '/',
  ah(async (req, res) => {
    // ?status=&category=&owner=&source=&due=&q= (what each means: services/responsibilityFilter.js)
    const q = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 100) : '';
    const people = q ? await User.find({ family: req.familyId, name: { $regex: escapeRe(q), $options: 'i' } }, '_id').lean() : [];
    const filter = responsibilityFilter(req.query, { familyId: req.familyId, userId: req.user._id, peopleIds: people.map((p) => p._id) });
    const [items, all] = await Promise.all([
      Responsibility.find(filter).populate(POPULATE).sort({ deadline: 1, createdAt: -1 }),
      Responsibility.find({ family: req.familyId, status: 'active' }, 'category owner').lean(),
    ]);
    // Active responsibilities per person, by user id (names can repeat)
    const byOwner = {};
    for (const r of all) {
      const id = r.owner ? String(r.owner) : 'unowned';
      byOwner[id] = (byOwner[id] || 0) + 1;
    }
    res.json({
      responsibilities: items.map(serialize),
      counts: { total: all.length, byCategory: mentalCounts(all), byOwner },
    });
  })
);

// ML-powered category suggestion for the form
router.post(
  '/classify',
  validate(z.object({ title: z.string().trim().min(1).max(120), includes: z.string().max(1000).optional() })),
  ah(async (req, res) => res.json(await classifyResponsibility(req.body.title, req.body.includes)))
);

router.post(
  '/',
  validate(z.object(baseSchema)),
  ah(async (req, res) => {
    await assertMembers(req.familyId, [req.body.owner]);
    await assertTask(req.familyId, req.body.relatedTask);
    const r = await Responsibility.create({ ...req.body, family: req.familyId, createdBy: req.user._id });
    Activity.log(req.familyId, req.user._id, 'took on', 'Responsibility', r.title);
    await r.populate(POPULATE);
    res.status(201).json({ responsibility: serialize(r) });
  })
);

async function load(req) {
  const r = await Responsibility.findOne({ _id: req.params.id, family: req.familyId }).populate(POPULATE);
  if (!r) throw new HttpError(404, 'Responsibility not found');
  return r;
}

router.get('/:id', ah(async (req, res) => res.json({ responsibility: serialize(await load(req)) })));

router.patch(
  '/:id',
  validate(z.object(baseSchema).partial()),
  ah(async (req, res) => {
    const r = await load(req);
    if (req.body.owner) await assertMembers(req.familyId, [req.body.owner]);
    if (req.body.relatedTask) await assertTask(req.familyId, req.body.relatedTask);
    const becameDone = req.body.status === 'done' && r.status !== 'done';
    Object.assign(r, req.body);
    if (req.body.status === 'active') r.completedAt = null;

    if (becameDone) {
      const next = nextOccurrence(r.deadline, r.repeat);
      if (next) {
        // Repeating responsibilities roll forward instead of closing
        r.deadline = next;
        r.status = 'active';
      } else {
        r.completedAt = new Date();
      }
      Activity.log(req.familyId, req.user._id, 'wrapped up', 'Responsibility', r.title);
    }
    await r.save();
    await r.populate(POPULATE);
    res.json({ responsibility: serialize(r) });
  })
);

router.delete(
  '/:id',
  ah(async (req, res) => {
    const r = await load(req);
    await r.deleteOne();
    res.status(204).end();
  })
);

module.exports = router;
