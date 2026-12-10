const express = require('express');
const { avatarUrl } = require('../models/User');
const { z } = require('zod');
const Event = require('../models/Event');
const Activity = require('../models/Activity');
const { requireAuth, requireFamily } = require('../middleware/auth');
const { ah, validate, HttpError } = require('../middleware/errors');
const { assertMembers } = require('../services/family');

const router = express.Router();
router.use(requireAuth, requireFamily);

const objectId = z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid id');
const POPULATE = { path: 'participants', select: 'name avatarColor avatarVersion' };

function serialize(e) {
  return {
    id: e._id.toString(),
    title: e.title,
    description: e.description,
    start: e.start,
    end: e.end,
    location: e.location,
    category: e.category,
    participants: (e.participants || []).map((p) => ({ id: p._id.toString(), name: p.name, avatarColor: p.avatarColor, avatarUrl: avatarUrl(p) })),
    reminderMinutes: e.reminderMinutes,
    notifyParticipants: e.notifyParticipants,
  };
}

const baseSchema = z.object({
  title: z.string().trim().min(1, 'Give the event a title').max(120),
  description: z.string().trim().max(1000).optional(),
  start: z.coerce.date(),
  end: z.coerce.date(),
  location: z.string().trim().max(120).optional(),
  participants: z.array(objectId).max(30).optional(),
  category: z.enum(['chore', 'family', 'appointment']).optional(),
  reminderMinutes: z.number().int().min(0).max(10080).nullable().optional(),
  notifyParticipants: z.boolean().optional(),
});

const checkTimes = (b) => !(b.start && b.end) || b.end > b.start;
const createSchema = baseSchema.refine(checkTimes, { message: 'End time must be after the start', path: ['end'] });
const updateSchema = baseSchema.partial().refine(checkTimes, { message: 'End time must be after the start', path: ['end'] });

// GET /api/events?from=ISO&to=ISO
router.get(
  '/',
  ah(async (req, res) => {
    const filter = { family: req.familyId };
    if (req.query.from || req.query.to) {
      filter.start = {};
      if (req.query.from) filter.start.$gte = new Date(req.query.from);
      if (req.query.to) filter.start.$lte = new Date(req.query.to);
    }
    const events = await Event.find(filter).populate(POPULATE).sort({ start: 1 }).limit(500);
    res.json({ events: events.map(serialize) });
  })
);

router.post(
  '/',
  validate(createSchema),
  ah(async (req, res) => {
    await assertMembers(req.familyId, req.body.participants || []);
    const event = await Event.create({ ...req.body, family: req.familyId, createdBy: req.user._id });
    Activity.log(req.familyId, req.user._id, 'planned', 'New event', event.title);
    await event.populate(POPULATE);
    res.status(201).json({ event: serialize(event) });
  })
);

async function load(req) {
  const e = await Event.findOne({ _id: req.params.id, family: req.familyId }).populate(POPULATE);
  if (!e) throw new HttpError(404, 'Event not found');
  return e;
}

router.get('/:id', ah(async (req, res) => res.json({ event: serialize(await load(req)) })));

router.patch(
  '/:id',
  validate(updateSchema),
  ah(async (req, res) => {
    const e = await load(req);
    if (req.body.participants) await assertMembers(req.familyId, req.body.participants);
    Object.assign(e, req.body);
    if (e.end <= e.start) throw new HttpError(400, 'End time must be after the start');
    await e.save();
    await e.populate(POPULATE);
    res.json({ event: serialize(e) });
  })
);

router.delete(
  '/:id',
  ah(async (req, res) => {
    const e = await load(req);
    await e.deleteOne();
    res.status(204).end();
  })
);

module.exports = router;
