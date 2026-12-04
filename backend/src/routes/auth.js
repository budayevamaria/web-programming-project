const express = require('express');
const bcrypt = require('bcryptjs');
const { z } = require('zod');
const User = require('../models/User');
const Family = require('../models/Family');
const Invitation = require('../models/Invitation');
const Activity = require('../models/Activity');
const { signToken, requireAuth } = require('../middleware/auth');
const { ah, validate, HttpError } = require('../middleware/errors');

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
  avatarColor: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/)
    .optional(),
});

router.patch(
  '/me',
  requireAuth,
  validate(updateSchema),
  ah(async (req, res) => {
    Object.assign(req.user, req.body);
    await req.user.save();
    res.json({ user: req.user.toPublic() });
  })
);

module.exports = router;
