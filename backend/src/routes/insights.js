/**
 * Read-only views that combine several collections:
 * dashboard, analytics, task analysis, search and the AI endpoints.
 */
const express = require('express');
const { z } = require('zod');
const Family = require('../models/Family');
const Task = require('../models/Task');
const Responsibility = require('../models/Responsibility');
const Event = require('../models/Event');
const Activity = require('../models/Activity');
const User = require('../models/User');
const { requireAuth, requireFamily } = require('../middleware/auth');
const { ah, validate } = require('../middleware/errors');
const { familyMembers } = require('../services/family');
const { buildAnalytics, mentalCounts } = require('../services/effort');
const ai = require('../services/ai');
const { serialize: serializeTask } = require('./tasks');
const { requirePremium, withPlan } = require('../middleware/premium');

const router = express.Router();
router.use(requireAuth, requireFamily);

const DAY = 86400000;
const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

async function loadHousehold(familyId) {
  const [family, members, tasks, responsibilities] = await Promise.all([
    Family.findById(familyId).lean(),
    familyMembers(familyId),
    Task.find({ family: familyId }).lean(),
    Responsibility.find({ family: familyId }).lean(),
  ]);
  return { family, members, tasks, responsibilities };
}

// ---- Dashboard ------------------------------------------------------------------------
router.get(
  '/dashboard',
  ah(async (req, res) => {
    const familyId = req.familyId;
    const now = new Date();
    const dayStart = new Date(now);
    dayStart.setHours(0, 0, 0, 0);
    const dayEnd = new Date(dayStart.getTime() + DAY);

    const populate = [
      { path: 'assignee', select: 'name avatarColor' },
      { path: 'createdBy', select: 'name avatarColor' },
      { path: 'completedBy', select: 'name avatarColor' },
    ];

    const [totalChores, completed, upcomingEvents, memberCount, todayTasks, todayEvents, activity, resps] =
      await Promise.all([
        Task.countDocuments({ family: familyId }),
        Task.countDocuments({ family: familyId, status: 'done' }),
        Event.countDocuments({ family: familyId, start: { $gte: now } }),
        User.countDocuments({ family: familyId }),
        // Focus: today's open chores, plus overdue ones, mine first
        Task.find({ family: familyId, status: { $ne: 'done' }, dueAt: { $lt: dayEnd } })
          .populate(populate)
          .sort({ dueAt: 1 })
          .limit(20),
        Event.find({ family: familyId, start: { $gte: dayStart, $lt: dayEnd } }).sort({ start: 1 }).lean(),
        Activity.find({ family: familyId }).populate('actor', 'name').sort({ createdAt: -1 }).limit(6).lean(),
        Responsibility.find({ family: familyId, status: 'active' }, 'category').lean(),
      ]);

    const me = String(req.user._id);
    const focus = todayTasks
      .map((t) => serializeTask(t))
      .sort((a, b) => {
        const am = a.assignee?.id === me ? 0 : 1;
        const bm = b.assignee?.id === me ? 0 : 1;
        const ap = a.priority === 'high' ? 0 : 1;
        const bp = b.priority === 'high' ? 0 : 1;
        return am - bm || ap - bp || new Date(a.dueAt) - new Date(b.dueAt);
      })
      .slice(0, 3);

    // Today's schedule: chores due today + events today, by time
    const todaysChores = todayTasks
      .filter((t) => t.dueAt >= dayStart)
      .map((t) => ({ type: 'task', id: t._id.toString(), title: t.title, time: t.dueAt, kind: 'chore' }));
    const schedule = [
      ...todaysChores,
      ...todayEvents.map((e) => ({ type: 'event', id: e._id.toString(), title: e.title, time: e.start, kind: e.category })),
    ]
      .sort((a, b) => new Date(a.time) - new Date(b.time))
      .slice(0, 4);

    res.json({
      stats: { totalChores, completed, upcomingEvents, members: memberCount },
      focus,
      schedule,
      activity: activity.map((a) => ({
        id: a._id.toString(),
        actor: a.actor ? { id: a.actor._id.toString(), name: a.actor.name } : null,
        isYou: a.actor && String(a.actor._id) === me,
        verb: a.verb,
        kind: a.kind,
        targetTitle: a.targetTitle,
        createdAt: a.createdAt,
      })),
      mentalByCategory: mentalCounts(resps),
    });
  })
);

// ---- Analytics ------------------------------------------------------------------------
// Free: basic statistics for the last 7 days. Premium (advanced analytics): longer periods,
// effort shares per person, the balance score and the check-in prompt.
const ADVANCED_MEMBER_FIELDS = ['choreEffort', 'mentalEffort', 'totalEffort', 'share', 'choreShare', 'mentalShare'];

router.get(
  '/analytics',
  withPlan,
  ah(async (req, res) => {
    const requested = Math.min(Math.max(Number(req.query.days) || 7, 1), 90);
    const days = req.isPremium ? requested : 7;
    const { members, tasks, responsibilities } = await loadHousehold(req.familyId);
    const analytics = buildAnalytics({ members, tasks, responsibilities, days });
    if (req.isPremium) return res.json({ ...analytics, premium: true });
    return res.json({
      ...analytics,
      premium: false,
      members: analytics.members
        .map((m) => Object.fromEntries(Object.entries(m).filter(([k]) => !ADVANCED_MEMBER_FIELDS.includes(k))))
        .sort((a, b) => a.name.localeCompare(b.name)),
      balanceScore: null,
      checkIn: null,
    });
  })
);

// ---- Task analysis: chores vs the thinking behind them -------------------------------------
router.get(
  '/analysis',
  requirePremium,
  ah(async (req, res) => {
    const { members, tasks, responsibilities } = await loadHousehold(req.familyId);
    const nameOf = new Map(members.map((m) => [m.id, m.name.split(' ')[0]]));
    const taskById = new Map(tasks.map((t) => [String(t._id), t]));
    const active = responsibilities.filter((r) => r.status !== 'done');

    const rows = active.slice(0, 12).map((r) => {
      const t = r.relatedTask ? taskById.get(String(r.relatedTask)) : null;
      return {
        id: r._id.toString(),
        area: r.title,
        category: r.category,
        physical: t ? { title: t.title, assignee: nameOf.get(String(t.assignee)) || null, separate: String(t.assignee) !== String(r.owner) } : null,
        mental: { title: r.title, owner: nameOf.get(String(r.owner)) || null },
      };
    });

    res.json({
      activeChores: tasks.filter((t) => t.status !== 'done').length,
      responsibilities: active.length,
      kinds: Object.values(mentalCounts(active)).filter((n) => n > 0).length,
      mentalByCategory: mentalCounts(active),
      rows,
    });
  })
);

// ---- Search (top bar) -------------------------------------------------------------------
router.get(
  '/search',
  ah(async (req, res) => {
    const q = String(req.query.q || '').trim();
    if (q.length < 2) return res.json({ results: [] });
    const re = { $regex: escapeRe(q), $options: 'i' };
    const [tasks, resps, events, people] = await Promise.all([
      Task.find({ family: req.familyId, title: re }, 'title status dueAt').limit(5).lean(),
      Responsibility.find({ family: req.familyId, title: re }, 'title category').limit(5).lean(),
      Event.find({ family: req.familyId, title: re }, 'title start').limit(5).lean(),
      User.find({ family: req.familyId, name: re }, 'name').limit(5).lean(),
    ]);
    return res.json({
      results: [
        ...tasks.map((t) => ({ type: 'task', id: t._id.toString(), title: t.title, meta: t.status === 'done' ? 'Done' : 'Chore' })),
        ...resps.map((r) => ({ type: 'responsibility', id: r._id.toString(), title: r.title, meta: r.category })),
        ...events.map((e) => ({ type: 'event', id: e._id.toString(), title: e.title, meta: 'Event', date: e.start })),
        ...people.map((p) => ({ type: 'person', id: p._id.toString(), title: p.name, meta: 'Family' })),
      ],
    });
  })
);

// ---- AI ---------------------------------------------------------------------------------
async function aiData(req) {
  const { family, members, tasks, responsibilities } = await loadHousehold(req.familyId);
  const analytics = buildAnalytics({ members, tasks, responsibilities, days: 7 });
  return { family, analytics, tasks, responsibilities, viewer: { id: String(req.user._id), name: req.user.name.split(' ')[0] } };
}

const chatSchema = z.object({
  messages: z
    .array(
      z.discriminatedUnion('role', [
        z.object({ role: z.literal('user'), content: z.string().trim().min(1).max(2000) }),
        // the agents' answers can be long
        z.object({ role: z.literal('assistant'), content: z.string().trim().min(1).max(12000) }),
      ])
    )
    .min(1)
    .max(30),
});

router.post(
  '/ai/chat',
  requirePremium,
  validate(chatSchema),
  ah(async (req, res) => {
    res.json(await ai.chat(req.body.messages, await aiData(req)));
  })
);

router.get(
  '/ai/recommendations',
  requirePremium,
  ah(async (req, res) => {
    const data = await aiData(req);
    const out = await ai.recommendations(data);
    const top = data.analytics.members[0];
    res.json({ ...out, context: top ? { name: top.name, share: top.share } : null });
  })
);

module.exports = router;
