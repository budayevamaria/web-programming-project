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
const Invitation = require('../models/Invitation');
const Comment = require('../models/Comment');
const { langOf } = require('../services/lang');
const { avatarUrl } = User;
const { startOfDay, startOfWeek, summaryWeek, summaryDay, streakDays, isoWeekId, tzOf } = require('../services/weekly');
const { requireAuth, requireFamily } = require('../middleware/auth');
const { ah, validate } = require('../middleware/errors');
const { familyMembers } = require('../services/family');
const { buildAnalytics, mentalCounts } = require('../services/effort');
const ai = require('../services/ai');
const { forecastWorkload } = require('../services/workload');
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
    const tz = tzOf(req); // "today" on the family's clock, not the server's
    const dayStart = startOfDay(now, tz);
    const dayEnd = startOfDay(new Date(dayStart.getTime() + DAY * 1.5), tz);

    const populate = [
      { path: 'assignee', select: 'name avatarColor avatarVersion' },
      { path: 'createdBy', select: 'name avatarColor avatarVersion' },
      { path: 'completedBy', select: 'name avatarColor avatarVersion' },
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
        // Tasks for everyone are yours too
        const am = !a.assignee || a.assignee.id === me ? 0 : 1;
        const bm = !b.assignee || b.assignee.id === me ? 0 : 1;
        const ap = a.priority === 'high' ? 0 : 1;
        const bp = b.priority === 'high' ? 0 : 1;
        return am - bm || ap - bp || new Date(a.dueAt) - new Date(b.dueAt);
      })
      .slice(0, 3);

    // Today's schedule: chores due today + events today, by time
    const todaysChores = todayTasks
      .filter((t) => t.dueAt >= dayStart)
      .map((t) => ({
        type: 'task', id: t._id.toString(), title: t.title, time: t.dueAt, kind: 'chore',
        // only the colour is needed to paint it; null = everyone
        assignee: t.assignee ? { name: t.assignee.name, avatarColor: t.assignee.avatarColor } : null,
      }));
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
      me: await myProgress(req.user._id, familyId, now, tz),
    });
  })
);

/** Your streak and the thanks you got this week (dashboard). */
async function myProgress(userId, familyId, now = new Date(), tz = undefined) {
  const since = new Date(now.getTime() - 120 * DAY);
  const weekStart = startOfWeek(now, tz);
  const done = await Task.find(
    { family: familyId, status: 'done', completedBy: userId, completedAt: { $gte: since } },
    'completedAt thanks'
  ).lean();
  const thanksWeek = done.reduce((n, t) => n + (t.thanks || []).filter((x) => x.at >= weekStart).length, 0);
  return {
    streak: streakDays(done.map((t) => t.completedAt), now, tz),
    doneThisWeek: done.filter((t) => t.completedAt >= weekStart).length,
    thanksThisWeek: thanksWeek,
  };
}

// ---- Getting started ------------------------------------------------------------------
// The first steps of a new family; each one is ticked off by doing it, not by clicking.
router.get(
  '/getting-started',
  ah(async (req, res) => {
    const f = req.familyId;
    const u = req.user;
    const [members, invites, task, event, mental, shopping] = await Promise.all([
      User.countDocuments({ family: f }),
      Invitation.countDocuments({ family: f }),
      Task.exists({ family: f }),
      Event.exists({ family: f }),
      Responsibility.exists({ family: f, source: { $ne: 'delegation' } }),
      require('../models/ShoppingItem').exists({ family: f }),
    ]);
    const steps = [
      { key: 'invite', done: members > 1 || invites > 0 },
      { key: 'task', done: Boolean(task) },
      { key: 'event', done: Boolean(event) },
      { key: 'mental', done: Boolean(mental) },
      { key: 'shopping', done: Boolean(shopping) },
      { key: 'profile', done: Boolean(u.avatarVersion || u.phone || u.birthday || u.bio) },
    ];
    res.json({
      steps,
      complete: steps.every((s) => s.done),
      dismissed: Boolean(u.prefs?.onboarding?.dismissed),
      tour: Boolean(u.prefs?.onboarding?.tour),
      hasTasks: Boolean(task),
    });
  })
);

// ---- Weekly summary -------------------------------------------------------------------
router.get(
  '/week-summary',
  ah(async (req, res) => {
    const now = new Date();
    const tz = tzOf(req);
    const week = summaryWeek(now, tz);
    const f = req.familyId;
    const [members, done, openOverdue, events, resps] = await Promise.all([
      User.find({ family: f }).sort({ createdAt: 1 }).lean(),
      Task.find({ family: f, status: 'done', completedAt: { $gte: week.from, $lt: week.to } }, 'completedBy thanks durationMinutes').lean(),
      Task.countDocuments({ family: f, status: { $ne: 'done' }, dueAt: { $lt: now } }),
      Event.countDocuments({ family: f, start: { $gte: week.from, $lt: week.to } }),
      Responsibility.find({ family: f, status: 'active' }, 'owner').lean(),
    ]);
    const rows = members.map((m) => {
      const id = String(m._id);
      const mine = done.filter((t) => String(t.completedBy) === id);
      return {
        id,
        name: m.name,
        avatarColor: m.avatarColor,
        avatarUrl: avatarUrl(m),
        done: mine.length,
        minutes: mine.reduce((n, t) => n + (t.durationMinutes || 0), 0),
        thanks: mine.reduce((n, t) => n + (t.thanks || []).length, 0),
        mental: resps.filter((r) => String(r.owner) === id).length,
      };
    });
    const top = (key) => {
      const best = [...rows].sort((a, b) => b[key] - a[key])[0];
      return best && best[key] > 0 ? { id: best.id, name: best.name, value: best[key] } : null;
    };
    res.json({
      week: week.id,
      from: week.from,
      to: week.to,
      ended: week.ended,
      showNow: summaryDay(now, tz),
      seen: req.user.prefs?.summary?.seen === week.id,
      totals: { done: done.length, overdue: openOverdue, events },
      members: rows,
      highlights: { topDoer: top('done'), mentalLeader: top('mental'), mostThanked: top('thanks') },
    });
  })
);

// ---- Notifications (beyond due chores and events, which the app builds itself) --------
router.get(
  '/notifications',
  ah(async (req, res) => {
    const me = req.user._id;
    const now = new Date();
    const weekAgo = new Date(now.getTime() - 7 * DAY);
    const items = [];

    // Comments from others on chores you do or created
    const myTasks = await Task.find({ family: req.familyId, $or: [{ assignee: me }, { createdBy: me }] }, '_id title').lean();
    const titles = new Map(myTasks.map((t) => [String(t._id), t.title]));
    const comments = await Comment.find({ task: { $in: myTasks.map((t) => t._id) }, author: { $ne: me }, createdAt: { $gte: weekAgo } })
      .populate('author', 'name')
      .sort({ createdAt: -1 })
      .limit(20)
      .lean();
    for (const c of comments) {
      items.push({
        type: 'comment', id: String(c._id), when: c.createdAt, href: `/app/tasks/${c.task}#comments`,
        kind: `${c.author?.name?.split(' ')[0] || 'Someone'} commented`,
        title: `${titles.get(String(c.task))}: “${c.text.length > 60 ? `${c.text.slice(0, 60)}…` : c.text}”`,
      });
    }

    // Thanks for chores you finished
    const thanked = await Task.find({ family: req.familyId, completedBy: me, 'thanks.at': { $gte: new Date(now.getTime() - 14 * DAY) } }, 'title thanks')
      .populate('thanks.from', 'name')
      .lean();
    for (const t of thanked) {
      for (const x of t.thanks || []) {
        if (x.at < new Date(now.getTime() - 14 * DAY)) continue;
        items.push({
          type: 'thanks', id: `${t._id}-${x.from?._id || x.from}`, when: x.at, href: `/app/tasks/${t._id}`,
          kind: 'Thank you', title: `${x.from?.name?.split(' ')[0] || 'Someone'} thanked you for “${t.title}”`,
        });
      }
    }

    // The weekly summary, on Sunday and Monday
    const tz = tzOf(req);
    if (summaryDay(now, tz)) {
      const week = summaryWeek(now, tz);
      // a fixed time (that week's Sunday), so the notification stays read once read
      const sunday = new Date(week.from.getTime() + 6 * DAY);
      items.push({ type: 'summary', id: week.id, when: sunday, href: '/app?week=1', kind: 'Weekly summary', title: 'Your family’s week in HomeSync' });
    }

    items.sort((a, b) => new Date(b.when) - new Date(a.when));
    res.json({ items, week: isoWeekId(now, tz) });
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

// ---- Next week's workload forecast (ML) -------------------------------------------------
router.get(
  '/forecast',
  ah(async (req, res) => {
    const now = new Date();
    const [{ members, tasks, responsibilities }, events] = await Promise.all([
      loadHousehold(req.familyId),
      Event.find({ family: req.familyId, start: { $gte: now, $lt: new Date(now.getTime() + 7 * DAY) } }, 'start').lean(),
    ]);
    res.json(await forecastWorkload({ members, tasks, responsibilities, events, now }));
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
        physical: t ? { title: t.title, assignee: t.assignee ? nameOf.get(String(t.assignee)) || null : 'Everyone', separate: String(t.assignee) !== String(r.owner) } : null,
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
  return { family, analytics, tasks, responsibilities, viewer: { id: String(req.user._id), name: req.user.name.split(' ')[0] }, lang: langOf(req) };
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
