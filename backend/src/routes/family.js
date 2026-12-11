const express = require('express');
const { z } = require('zod');
const Family = require('../models/Family');
const User = require('../models/User');
const Task = require('../models/Task');
const Responsibility = require('../models/Responsibility');
const Invitation = require('../models/Invitation');
const Event = require('../models/Event');
const Activity = require('../models/Activity');
const { requireAuth, requireFamily, requireAdmin } = require('../middleware/auth');
const { ah, validate, HttpError } = require('../middleware/errors');
const { familyMembers, freeAvatarColor } = require('../services/family');
const { planView } = require('../services/billing');

const router = express.Router();
router.use(requireAuth);

const CATEGORY_LABEL = {
  planning: 'Planning',
  remembering: 'Remembering',
  organizing: 'Organizing',
  coordinating: 'Coordinating',
};

/** "Planning & remembering" — the two mental-load kinds a member owns most. */
function ownershipSummary(resps) {
  const counts = {};
  for (const r of resps) counts[r.category] = (counts[r.category] || 0) + 1;
  const top = Object.entries(counts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 2)
    .map(([c]) => CATEGORY_LABEL[c]);
  if (!top.length) return 'Nothing yet';
  return top.length === 1 ? top[0] : `${top[0]} & ${top[1].toLowerCase()}`;
}

async function familyPayload(family, viewerId) {
  const members = await familyMembers(family._id);
  const [tasks, resps, invitations] = await Promise.all([
    Task.find({ family: family._id, status: { $ne: 'done' } }, 'assignee').lean(),
    Responsibility.find({ family: family._id, status: 'active' }, 'owner category').lean(),
    Invitation.find({ family: family._id, status: 'pending', expiresAt: { $gt: new Date() } })
      .sort({ createdAt: -1 })
      .lean(),
  ]);
  return {
    id: family._id.toString(),
    name: family.name,
    inviteCode: family.inviteCode,
    owner: family.owner.toString(),
    plan: planView(family),
    members: members.map((m) => {
      const own = resps.filter((r) => String(r.owner) === m.id);
      return {
        ...m,
        isYou: m.id === String(viewerId),
        activeChores: tasks.filter((t) => String(t.assignee) === m.id).length,
        responsibilities: own.length,
        ownership: ownershipSummary(own),
      };
    }),
    pendingInvitations: invitations.map((i) => ({
      id: i._id.toString(),
      email: i.email,
      name: i.name,
      role: i.role,
      createdAt: i.createdAt,
      expiresAt: i.expiresAt,
    })),
  };
}

// ---- Create / join -------------------------------------------------------------------

const createSchema = z.object({
  name: z.string().trim().min(1, 'Give your family a name').max(80),
});

router.post(
  '/',
  validate(createSchema),
  ah(async (req, res) => {
    if (req.user.family) throw new HttpError(409, 'You already belong to a family');
    const family = await Family.create({
      name: req.body.name,
      inviteCode: await Family.uniqueInviteCode(req.body.name),
      owner: req.user._id,
      members: [req.user._id],
    });
    req.user.family = family._id;
    req.user.familyRole = 'admin';
    await req.user.save();
    Activity.log(family._id, req.user._id, 'created', 'Family', family.name);
    res.status(201).json({ family: await familyPayload(family, req.user._id), user: req.user.toPublic() });
  })
);

// Preview a family before joining ("The Miller family · Invited by Maria · 3 members")
router.get(
  '/lookup/:code',
  ah(async (req, res) => {
    const family = await Family.findOne({ inviteCode: req.params.code.toUpperCase().replace(/\s/g, '') });
    if (!family) throw new HttpError(404, 'We couldn’t find a family with that code');
    const owner = await User.findById(family.owner, 'name');
    res.json({
      name: family.name,
      invitedBy: owner ? owner.name.split(' ')[0] : null,
      memberCount: family.members.length,
    });
  })
);

const joinSchema = z.object({ code: z.string().trim().min(4).max(20) });

router.post(
  '/join',
  validate(joinSchema),
  ah(async (req, res) => {
    if (req.user.family) throw new HttpError(409, 'You already belong to a family');
    const family = await Family.findOne({ inviteCode: req.body.code.toUpperCase().replace(/\s/g, '') });
    if (!family) throw new HttpError(404, 'We couldn’t find a family with that code');
    family.members.addToSet(req.user._id);
    await family.save();

    const invite = await Invitation.findOne({ family: family._id, email: req.user.email, status: 'pending' });
    req.user.family = family._id;
    req.user.familyRole = invite ? invite.role : 'member';
    // Keep your colour if it's free in this family, otherwise take one that is
    const color = await freeAvatarColor(family._id, req.user._id, req.user.avatarColor);
    if (color) req.user.avatarColor = color;
    await req.user.save();
    if (invite) {
      invite.status = 'accepted';
      await invite.save();
    }
    Activity.log(family._id, req.user._id, 'joined', 'Family', family.name);
    res.json({ family: await familyPayload(family, req.user._id), user: req.user.toPublic() });
  })
);

// ---- Read / update -----------------------------------------------------------------

router.get(
  '/',
  requireFamily,
  ah(async (req, res) => {
    const family = await Family.findById(req.familyId);
    if (!family) throw new HttpError(404, 'Family not found');
    res.json({ family: await familyPayload(family, req.user._id) });
  })
);

router.patch(
  '/',
  requireFamily,
  requireAdmin,
  validate(createSchema),
  ah(async (req, res) => {
    const family = await Family.findByIdAndUpdate(req.familyId, { name: req.body.name }, { new: true });
    res.json({ family: await familyPayload(family, req.user._id) });
  })
);

// ---- Invitation code: only an admin changes it ---------------------------------------
// With `code`: that code (4–20 letters A–Z and digits). Without: a new random one.
// The old code and link stop working at once.
const inviteCodeSchema = z.object({
  code: z
    .string()
    .trim()
    .transform((s) => s.toUpperCase().replace(/\s/g, ''))
    .pipe(
      z
        .string()
        .min(4, 'The code needs at least 4 characters')
        .max(20, 'The code can have at most 20 characters')
        .regex(/^[A-Z0-9]+$/, 'Use only Latin letters and digits in the code')
    )
    .optional(),
});

router.patch(
  '/invite-code',
  requireFamily,
  requireAdmin,
  validate(inviteCodeSchema),
  ah(async (req, res) => {
    const family = await Family.findById(req.familyId);
    if (!family) throw new HttpError(404, 'Family not found');
    let code = req.body.code;
    if (code) {
      if (code === family.inviteCode) throw new HttpError(400, 'That is already your code');
      if (await Family.exists({ inviteCode: code, _id: { $ne: family._id } })) {
        throw new HttpError(409, 'Another family already uses this code');
      }
    } else {
      do {
        // eslint-disable-next-line no-await-in-loop
        code = await Family.uniqueInviteCode(family.name);
      } while (code === family.inviteCode);
    }
    family.inviteCode = code;
    try {
      await family.save();
    } catch (err) {
      if (err.code === 11000) throw new HttpError(409, 'Another family already uses this code');
      throw err;
    }
    res.json({ family: await familyPayload(family, req.user._id) });
  })
);

// ---- Invitations -------------------------------------------------------------------

const inviteSchema = z.object({
  email: z.string().trim().toLowerCase().email('Please enter a valid email'),
  name: z.string().trim().max(60).optional().default(''),
  role: z.enum(['admin', 'member']).default('member'),
  note: z.string().trim().max(500).optional().default(''),
});

router.post(
  '/invitations',
  requireFamily,
  requireAdmin,
  validate(inviteSchema),
  ah(async (req, res) => {
    const { email } = req.body;
    if (await User.exists({ email, family: req.familyId })) {
      throw new HttpError(409, 'This person is already in your family');
    }
    // Re-sending replaces the previous pending invite
    await Invitation.updateMany({ family: req.familyId, email, status: 'pending' }, { status: 'cancelled' });
    const invitation = await Invitation.create({ ...req.body, family: req.familyId, invitedBy: req.user._id });
    const family = await Family.findById(req.familyId);
    // NOTE: no email provider is configured — the invite is stored and can be accepted by
    // registering with this email or by entering the family code. Plug in an email service here.
    console.log(`[invite] ${email} invited to "${family.name}" — code ${family.inviteCode}`);
    res.status(201).json({
      invitation: {
        id: invitation._id.toString(),
        email: invitation.email,
        name: invitation.name,
        role: invitation.role,
        createdAt: invitation.createdAt,
        expiresAt: invitation.expiresAt,
      },
      memberCount: family.members.length,
    });
  })
);

router.delete(
  '/invitations/:id',
  requireFamily,
  requireAdmin,
  ah(async (req, res) => {
    await Invitation.updateOne({ _id: req.params.id, family: req.familyId }, { status: 'cancelled' });
    res.status(204).end();
  })
);

// ---- Members -----------------------------------------------------------------------

router.patch(
  '/members/:id',
  requireFamily,
  requireAdmin,
  validate(
    z
      .object({
        familyRole: z.enum(['admin', 'member']).optional(), // what they may do in HomeSync
        householdRole: z.string().trim().max(30, 'Keep the role under 30 characters').optional(), // who they are at home
      })
      .refine((b) => b.familyRole || b.householdRole !== undefined, { message: 'Nothing to change' })
  ),
  ah(async (req, res) => {
    const member = await User.findOne({ _id: req.params.id, family: req.familyId });
    if (!member) throw new HttpError(404, 'Member not found');
    const { familyRole, householdRole } = req.body;
    if (familyRole && familyRole !== 'admin' && member.familyRole === 'admin') {
      const admins = await User.countDocuments({ family: req.familyId, familyRole: 'admin' });
      if (admins < 2) throw new HttpError(400, 'Your family needs at least one admin');
    }
    if (familyRole) member.familyRole = familyRole;
    if (householdRole !== undefined) member.householdRole = householdRole;
    await member.save();
    res.json({ member: member.toPublic() });
  })
);

// Remove someone from the family (admins only). Their account stays; they can join or create another family.
router.delete(
  '/members/:id',
  requireFamily,
  requireAdmin,
  ah(async (req, res) => {
    if (!/^[0-9a-fA-F]{24}$/.test(req.params.id)) throw new HttpError(404, 'Member not found');
    const family = await Family.findById(req.familyId);
    const member = await User.findOne({ _id: req.params.id, family: req.familyId });
    if (!member) throw new HttpError(404, 'Member not found');
    if (String(member._id) === String(req.user._id)) throw new HttpError(400, 'You can’t remove yourself');
    if (String(member._id) === String(family.owner)) {
      throw new HttpError(400, 'The person who created the family can’t be removed');
    }

    // Their open chores become tasks for everyone, so nobody follows up on them with one person any more
    const theirOpen = await Task.find({ family: req.familyId, assignee: member._id, status: { $ne: 'done' } }, '_id').lean();
    const [tasks, resps] = await Promise.all([
      // Their open chores still need doing: they become tasks for everyone
      Task.updateMany({ _id: { $in: theirOpen.map((t) => t._id) } }, { assignee: null }),
      // Their mental load doesn't vanish either: the admin who removed them takes it over
      Responsibility.updateMany(
        { family: req.familyId, owner: member._id, status: 'active', source: 'person' },
        { owner: req.user._id }
      ),
      // "Follow up with X" notes they made for others have no one to chase them now
      Responsibility.deleteMany({ family: req.familyId, owner: member._id, status: 'active', source: 'delegation' }),
      Event.updateMany({ family: req.familyId }, { $pull: { participants: member._id } }),
      Family.updateOne({ _id: req.familyId }, { $pull: { members: member._id } }),
      Responsibility.deleteMany({ relatedTask: { $in: theirOpen.map((t) => t._id) }, source: 'delegation' }),
    ]);
    member.family = null;
    member.familyRole = 'member';
    member.householdRole = '';
    await member.save();
    Activity.log(req.familyId, req.user._id, 'removed', 'Family', `${member.name} from the family`);

    res.json({
      family: await familyPayload(await Family.findById(req.familyId), req.user._id),
      moved: { tasks: tasks.modifiedCount, responsibilities: resps.modifiedCount },
    });
  })
);

module.exports = router;
