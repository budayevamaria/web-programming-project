const express = require('express');
const bcrypt = require('bcryptjs');
const { z } = require('zod');
const User = require('../models/User');
const Family = require('../models/Family');
const Invitation = require('../models/Invitation');
const Activity = require('../models/Activity');
const { signToken, requireAuth } = require('../middleware/auth');
const { ah, validate, HttpError } = require('../middleware/errors');
const crypto = require('crypto');
const config = require('../config');
const { colorOwner, freeAvatarColor } = require('../services/family');
const { sendMail } = require('../services/mailer');

const router = express.Router();

const registerSchema = z.object({
  name: z.string().trim().min(1, 'Please enter your name').max(60),
  email: z.string().trim().toLowerCase().email('Please enter a valid email'),
  // Design: "At least 8 characters, with a number."
  password: z
    .string()
    .min(8, 'At least 8 characters')
    .max(100)
    .regex(/\d/, 'Include at least one number'),
});

const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(1),
  remember: z.boolean().optional(),
});

router.post(
  '/register',
  validate(registerSchema),
  ah(async (req, res) => {
    const { name, email, password } = req.body;
    if (await User.exists({ email })) throw new HttpError(409, 'This email is already registered');
    const user = await User.create({ name, email, passwordHash: await bcrypt.hash(password, 10) });

    // If someone invited this email, join their family straight away.
    const invite = await Invitation.findOne({
      email,
      status: 'pending',
      expiresAt: { $gt: new Date() },
    }).sort({ createdAt: -1 });
    if (invite) {
      const family = await Family.findById(invite.family);
      if (family) {
        family.members.addToSet(user._id);
        await family.save();
        user.family = family._id;
        user.familyRole = invite.role;
        user.avatarColor = (await freeAvatarColor(family._id, user._id, user.avatarColor)) || user.avatarColor;
        await user.save();
        invite.status = 'accepted';
        await invite.save();
        Activity.log(family._id, user._id, 'joined', 'Family', family.name);
      }
    }

    res.status(201).json({ token: signToken(user), user: user.toPublic() });
  })
);

router.post(
  '/login',
  validate(loginSchema),
  ah(async (req, res) => {
    const { email, password, remember } = req.body;
    const user = await User.findOne({ email }).select('+passwordHash');
    if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
      throw new HttpError(401, 'Wrong email or password');
    }
    res.json({ token: signToken(user, remember === false ? '1d' : undefined), user: user.toPublic() });
  })
);

router.get('/me', requireAuth, (req, res) => res.json({ user: req.user.toPublic() }));

const updateSchema = z.object({
  name: z.string().trim().min(1).max(60).optional(),
  // Only the avatar palette: the "everyone" task colour must never belong to one person
  avatarColor: z
    .string()
    .transform((v) => v.toUpperCase())
    .refine((v) => User.AVATAR_COLORS.includes(v), { message: 'Pick one of the avatar colours' })
    .optional(),
  // Empty string clears a field
  phone: z
    .string()
    .trim()
    .refine((v) => v === '' || (/^\+?[0-9\s()\-]{7,25}$/.test(v) && v.replace(/\D/g, '').length >= 7 && v.replace(/\D/g, '').length <= 15), {
      message: 'Please enter a valid phone number',
    })
    .optional(),
  birthday: z
    .string()
    .refine((v) => v === '' || isPastDate(v), { message: 'Please enter a real date in the past' })
    .optional(),
  bio: z.string().trim().max(160, 'Keep it under 160 characters').optional(),
});

/** "YYYY-MM-DD" that exists on the calendar, is not in the future and is after 1900. */
function isPastDate(v) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const d = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v && v >= '1900-01-01' && d <= new Date();
}

router.patch(
  '/me',
  requireAuth,
  validate(updateSchema),
  ah(async (req, res) => {
    const color = req.body.avatarColor;
    if (color && color !== String(req.user.avatarColor).toUpperCase()) {
      const owner = await colorOwner(req.user.family, req.user._id, color);
      // Sharing is only allowed once every colour is taken (families bigger than the palette)
      if (owner && (await freeAvatarColor(req.user.family, req.user._id))) {
        throw new HttpError(409, `${owner.name.split(' ')[0]} already uses this colour — pick another so your tasks don’t get mixed up`);
      }
    }
    Object.assign(req.user, req.body);
    await req.user.save();
    res.json({ user: req.user.toPublic() });
  })
);

// Remembered filters: only known pages and values ('' = back to the default)
const prefsSchema = z
  .object({
    tasks: z
      .object({ view: z.enum(['', 'all', 'mine', 'high', 'week']).optional(), status: z.enum(['', 'todo', 'in_progress', 'done']).optional() })
      .strict()
      .optional(),
    calendar: z.object({ view: z.enum(['', 'month', 'week', 'day']).optional() }).strict().optional(),
    onboarding: z.object({ dismissed: z.boolean().optional(), tour: z.boolean().optional() }).strict().optional(),
    summary: z.object({ seen: z.string().regex(/^(\d{4}-W\d{2})?$/).optional() }).strict().optional(),
    theme: z.enum(['', 'light', 'dark', 'system']).optional(),
    lang: z.enum(['', 'en', 'ru']).optional(),
  })
  .strict();

router.patch(
  '/me/prefs',
  requireAuth,
  validate(prefsSchema),
  ah(async (req, res) => {
    const set = {};
    for (const [page, values] of Object.entries(req.body)) {
      if (typeof values === 'string') {
        set[`prefs.${page}`] = values; // a single setting, e.g. theme
        continue;
      }
      for (const [key, value] of Object.entries(values || {})) set[`prefs.${page}.${key}`] = value;
    }
    const user = Object.keys(set).length
      ? await User.findByIdAndUpdate(req.user._id, { $set: set }, { new: true })
      : req.user;
    res.json({ user: user.toPublic() });
  })
);

// Which notifications you have read. A key includes the due time, so a moved or repeated task notifies again.
const NOTIFICATION_KEEP = 300;
router.get(
  '/me/notifications/read',
  requireAuth,
  ah(async (req, res) => {
    const u = await User.findById(req.user._id).select('+readNotifications').lean();
    res.json({ keys: u.readNotifications || [] });
  })
);

router.post(
  '/me/notifications/read',
  requireAuth,
  validate(z.object({ keys: z.array(z.string().trim().min(1).max(120)).min(1).max(100) })),
  ah(async (req, res) => {
    const u = await User.findById(req.user._id).select('+readNotifications');
    const seen = new Set(u.readNotifications);
    const added = req.body.keys.filter((k) => !seen.has(k));
    u.readNotifications = [...u.readNotifications, ...added].slice(-NOTIFICATION_KEEP);
    await u.save();
    res.json({ keys: u.readNotifications });
  })
);

// Profile photo. The browser crops and shrinks it first, so it arrives as a small data URL.
const AVATAR_MAX_BYTES = 120 * 1024;
const avatarSchema = z.object({
  image: z
    .string()
    .max(200000, 'That photo is too large')
    .regex(/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/, 'Use a JPEG, PNG or WebP image'),
});

router.put(
  '/me/avatar',
  requireAuth,
  validate(avatarSchema),
  ah(async (req, res) => {
    const [, mime, b64] = /^data:(image\/\w+);base64,(.+)$/.exec(req.body.image);
    const data = Buffer.from(b64, 'base64');
    if (!data.length || data.length > AVATAR_MAX_BYTES) throw new HttpError(400, 'That photo is too large');
    req.user.avatarData = data;
    req.user.avatarMime = mime;
    req.user.avatarVersion = Date.now();
    await req.user.save();
    res.json({ user: req.user.toPublic() });
  })
);

router.delete(
  '/me/avatar',
  requireAuth,
  ah(async (req, res) => {
    req.user.avatarData = undefined;
    req.user.avatarMime = undefined;
    req.user.avatarVersion = 0;
    await req.user.save();
    res.json({ user: req.user.toPublic() });
  })
);

// Change password (profile page): needs the current password; same rules as registration.
const passwordSchema = z.object({
  currentPassword: z.string().min(1, 'Enter your current password'),
  newPassword: registerSchema.shape.password,
});

router.post(
  '/password',
  requireAuth,
  validate(passwordSchema),
  ah(async (req, res) => {
    const user = await User.findById(req.user._id).select('+passwordHash');
    if (!(await bcrypt.compare(req.body.currentPassword, user.passwordHash))) {
      throw new HttpError(400, 'Your current password is not right');
    }
    user.passwordHash = await bcrypt.hash(req.body.newPassword, 10);
    user.passwordChangedAt = new Date(); // other devices are signed out
    await user.save();
    // this device stays signed in with a fresh token
    res.json({ ok: true, token: signToken(user) });
  })
);

// ---- Forgot password ------------------------------------------------------------------
// 1) POST /forgot-password {email}: always answers the same, so nobody can probe which
//    emails have accounts; if the account exists, a link valid for 30 minutes is emailed.
// 2) POST /reset-password {token, password}: sets the new password, signs out other sessions.
const RESET_MINUTES = 30;
const RESET_COOLDOWN_MS = 60 * 1000;
const lastResetMail = new Map(); // email -> time, so the form can't be used to flood an inbox
const hashToken = (t) => crypto.createHash('sha256').update(t).digest('hex');

router.post(
  '/forgot-password',
  validate(z.object({ email: z.string().trim().toLowerCase().email('Please enter a valid email') })),
  ah(async (req, res) => {
    const { email } = req.body;
    const answer = { ok: true, message: 'If this email has an account, we have sent a link to reset the password.' };
    const last = lastResetMail.get(email) || 0;
    if (Date.now() - last < RESET_COOLDOWN_MS) return res.json(answer);
    lastResetMail.set(email, Date.now());

    const user = await User.findOne({ email });
    if (user) {
      const token = crypto.randomBytes(32).toString('hex');
      user.resetTokenHash = hashToken(token);
      user.resetTokenExpires = new Date(Date.now() + RESET_MINUTES * 60000);
      await user.save();
      const link = `${config.appUrl}/reset-password?token=${token}`;
      await sendMail({
        to: user.email,
        subject: 'Reset your HomeSync password',
        text: `Hi ${user.name.split(' ')[0]},\n\nSomeone (hopefully you) asked to reset your HomeSync password.\nOpen this link within ${RESET_MINUTES} minutes to choose a new one:\n\n${link}\n\nIf it wasn't you, just ignore this email. Your password stays the same.\n\nHomeSync`,
      }).catch((err) => console.error('[mail] could not send reset email:', err.message));
    }
    return res.json(answer);
  })
);

router.post(
  '/reset-password',
  validate(z.object({ token: z.string().regex(/^[a-f0-9]{64}$/, 'This link is not valid'), password: registerSchema.shape.password })),
  ah(async (req, res) => {
    const user = await User.findOne({
      resetTokenHash: hashToken(req.body.token),
      resetTokenExpires: { $gt: new Date() },
    }).select('+resetTokenHash +resetTokenExpires');
    if (!user) throw new HttpError(400, 'This link has expired or was already used. Ask for a new one.');
    user.passwordHash = await bcrypt.hash(req.body.password, 10);
    user.resetTokenHash = undefined;
    user.resetTokenExpires = undefined;
    user.passwordChangedAt = new Date();
    await user.save();
    res.json({ token: signToken(user), user: user.toPublic() });
  })
);

module.exports = router;
