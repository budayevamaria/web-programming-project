/**
 * Report exports (Premium). GET /api/reports/export?days=30
 * One CSV file (opens in Excel / Google Sheets) with the effort summary,
 * every chore in the period and every mental-load responsibility.
 */
const express = require('express');
const Family = require('../models/Family');
const Task = require('../models/Task');
const Responsibility = require('../models/Responsibility');
const { requireAuth, requireFamily } = require('../middleware/auth');
const { requirePremium } = require('../middleware/premium');
const { ah } = require('../middleware/errors');
const { familyMembers } = require('../services/family');
const { buildAnalytics } = require('../services/effort');

const router = express.Router();
router.use(requireAuth, requireFamily, requirePremium);

const DAY = 86400000;

/** One CSV cell. Quotes when needed and defuses spreadsheet formulas. */
function cell(v) {
  if (v === null || v === undefined) return '';
  let s = v instanceof Date ? v.toISOString().slice(0, 16).replace('T', ' ') : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
const line = (values) => values.map(cell).join(',');

router.get(
  '/export',
  ah(async (req, res) => {
    const days = Math.min(Math.max(Number(req.query.days) || 30, 1), 365);
    const now = new Date();
    const from = new Date(now.getTime() - days * DAY);
    const [family, members, tasks, responsibilities] = await Promise.all([
      Family.findById(req.familyId).lean(),
      familyMembers(req.familyId),
      Task.find({ family: req.familyId }).lean(),
      Responsibility.find({ family: req.familyId }).lean(),
    ]);
    const analytics = buildAnalytics({ members, tasks, responsibilities, days, now });
    const nameOf = new Map(members.map((m) => [m.id, m.name]));
    const who = (id) => nameOf.get(String(id)) || '';
    const assignedTo = (id) => (id == null ? 'Everyone' : who(id));

    const inPeriod = tasks
      .filter((t) => (t.dueAt >= from && t.dueAt <= now) || (t.completedAt && t.completedAt >= from) || t.status !== 'done')
      .sort((a, b) => a.dueAt - b.dueAt);

    const rows = [
      line(['HomeSync report']),
      line(['Family', family.name]),
      line(['Period', `${from.toISOString().slice(0, 10)} to ${now.toISOString().slice(0, 10)} (${days} days)`]),
      line(['Generated', now]),
      '',
      line(['Summary']),
      line(['Chore completion rate (%)', analytics.summary.completionRate]),
      line(['Chores completed', analytics.summary.completed]),
      line(['Chores due in period', analytics.summary.total]),
      line(['Active chores', analytics.summary.activeChores]),
      line(['Active mental-load responsibilities', analytics.summary.activeResponsibilities]),
      line(['Balance score (0-100)', analytics.balanceScore]),
      '',
      line(['Effort by member']),
      line(['Member', 'Share of effort (%)', 'Chore points', 'Mental-load points', 'Active chores', 'Chores completed', 'Responsibilities', 'Planning', 'Remembering', 'Organizing', 'Coordinating']),
      ...analytics.members.map((m) =>
        line([m.name, m.share, m.choreEffort, m.mentalEffort, m.activeChores, m.completedChores, m.responsibilities,
          m.mentalByCategory.planning, m.mentalByCategory.remembering, m.mentalByCategory.organizing, m.mentalByCategory.coordinating])
      ),
      '',
      line(['Chores']),
      line(['Title', 'Assigned to', 'Status', 'Due', 'Duration (min)', 'Priority', 'Repeats', 'Completed by', 'Completed at']),
      ...inPeriod.map((t) =>
        line([t.title, assignedTo(t.assignee), t.status.replace('_', ' '), t.dueAt, t.durationMinutes, t.priority, t.repeat, who(t.completedBy), t.completedAt])
      ),
      '',
      line(['Mental-load responsibilities']),
      line(['Title', 'Category', 'Owner', 'Status', 'Deadline', 'Repeats', 'What it includes']),
      ...responsibilities.map((r) => line([r.title, r.category, who(r.owner), r.status, r.deadline, r.repeat, r.includes])),
      '',
      line([analytics.method.chore]),
      line([analytics.method.responsibility]),
    ];

    const slug = family.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'family';
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="homesync-${slug}-${now.toISOString().slice(0, 10)}.csv"`);
    res.send(`﻿${rows.join('\r\n')}\r\n`); // BOM so Excel reads UTF-8
  })
);

module.exports = router;
