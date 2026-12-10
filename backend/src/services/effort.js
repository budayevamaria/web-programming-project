/**
 * HomeSync effort model — puts chores and mental load on one scale so a family can
 * talk about balance. It is a conversation starter, not a performance score.
 *
 *  Chore effort        = durationMinutes / 10 × priority weight
 *                        (low 0.8, medium 1.0, high 1.25) → a 1-hour medium chore = 6 points
 *  Responsibility effort = 4 points (≈ 40 minutes of thinking), × 1.5 when it repeats
 *  Delegation effort     = 2 points (≈ 20 minutes of following up) for assigning a chore
 *                        to someone else
 *
 * A person's estimated effort for a period counts
 *   – chores currently assigned to them and not yet done,
 *   – chores they completed in the period,
 *   – mental-load responsibilities they currently own,
 *   – responsibilities they wrapped up in the period.
 */

const PRIORITY_WEIGHT = { low: 0.8, medium: 1, high: 1.25 };
const RESPONSIBILITY_POINTS = 4;
const DELEGATION_POINTS = 2;
const REPEAT_MULTIPLIER = 1.5;
const MENTAL_CATEGORIES = ['planning', 'remembering', 'organizing', 'coordinating'];
const CHECK_IN_THRESHOLD = 45; // % share of effort that prompts a gentle check-in

const DAY = 24 * 60 * 60 * 1000;
const round1 = (n) => Math.round(n * 10) / 10;
const idOf = (v) => (v == null ? null : String(v._id || v));

function choreEffort(task) {
  const minutes = Math.max(5, Number(task.durationMinutes) || 60);
  return round1((minutes / 10) * (PRIORITY_WEIGHT[task.priority] || 1));
}

function responsibilityEffort(resp) {
  if (resp.source === 'delegation') return DELEGATION_POINTS;
  return round1(RESPONSIBILITY_POINTS * (resp.repeat && resp.repeat !== 'none' ? REPEAT_MULTIPLIER : 1));
}

/** Normalised Gini coefficient: 0 = perfectly even, 1 = one person does everything. */
function gini(values) {
  const n = values.length;
  const total = values.reduce((a, b) => a + b, 0);
  if (n < 2 || total === 0) return 0;
  let diff = 0;
  for (const a of values) for (const b of values) diff += Math.abs(a - b);
  return diff / (2 * n * total) / ((n - 1) / n);
}

const between = (d, from, to) => d != null && new Date(d) >= from && new Date(d) <= to;

function mentalCounts(responsibilities) {
  const counts = Object.fromEntries(MENTAL_CATEGORIES.map((c) => [c, 0]));
  for (const r of responsibilities) {
    if (r.status !== 'done' && counts[r.category] !== undefined) counts[r.category] += 1;
  }
  return counts;
}

/**
 * @param {object} input
 * @param {Array<{id,name,avatarColor}>} input.members
 * @param {Array<object>} input.tasks             lean Task documents
 * @param {Array<object>} input.responsibilities  lean Responsibility documents
 * @param {number} [input.days=7]
 * @param {Date}   [input.now]
 */
function buildAnalytics({ members, tasks, responsibilities, days = 7, now = new Date() }) {
  const to = new Date(now);
  const from = new Date(to.getTime() - days * DAY);
  const prevFrom = new Date(from.getTime() - days * DAY);

  // ---- Chore completion for the period --------------------------------------------
  const periodTasks = tasks.filter(
    (t) => between(t.dueAt, from, to) || (t.status === 'done' && between(t.completedAt, from, to))
  );
  const completedInPeriod = periodTasks.filter((t) => t.status === 'done').length;
  const completionRate = periodTasks.length
    ? Math.round((completedInPeriod / periodTasks.length) * 100)
    : 0;

  // ---- Completion trend (one bar per day) ------------------------------------------
  const trend = [];
  const dayStart = new Date(to);
  dayStart.setHours(0, 0, 0, 0);
  for (let i = days - 1; i >= 0; i -= 1) {
    const start = new Date(dayStart.getTime() - i * DAY);
    const end = new Date(start.getTime() + DAY - 1);
    trend.push({
      date: start.toISOString(),
      label: start.toLocaleDateString('en-US', { weekday: 'narrow' }),
      completed: tasks.filter((t) => t.status === 'done' && between(t.completedAt, start, end)).length,
    });
  }
  const completedThisPeriod = tasks.filter(
    (t) => t.status === 'done' && between(t.completedAt, from, to)
  ).length;
  const completedPrevPeriod = tasks.filter(
    (t) => t.status === 'done' && between(t.completedAt, prevFrom, from)
  ).length;
  const changePct = completedPrevPeriod
    ? Math.round(((completedThisPeriod - completedPrevPeriod) / completedPrevPeriod) * 100)
    : null;

  // ---- Effort per member ----------------------------------------------------------
  const byId = new Map(
    members.map((m) => [
      m.id,
      {
        id: m.id,
        name: m.name,
        avatarColor: m.avatarColor,
        avatarUrl: m.avatarUrl || null,
        activeChores: 0,
        completedChores: 0,
        responsibilities: 0,
        choreEffort: 0,
        mentalEffort: 0,
        mentalByCategory: Object.fromEntries(MENTAL_CATEGORIES.map((c) => [c, 0])),
      },
    ])
  );

  for (const t of tasks) {
    const assignee = idOf(t.assignee);
    if (t.status !== 'done' && byId.has(assignee)) {
      const m = byId.get(assignee);
      m.activeChores += 1;
      m.choreEffort += choreEffort(t);
    }
    const doneBy = idOf(t.completedBy) || assignee;
    if (t.status === 'done' && between(t.completedAt, from, to) && byId.has(doneBy)) {
      const m = byId.get(doneBy);
      m.completedChores += 1;
      m.choreEffort += choreEffort(t);
    }
  }

  for (const r of responsibilities) {
    const owner = idOf(r.owner);
    if (!byId.has(owner)) continue;
    const m = byId.get(owner);
    const active = r.status !== 'done';
    if (active || between(r.completedAt, from, to)) {
      m.mentalEffort += responsibilityEffort(r);
    }
    if (active) {
      m.responsibilities += 1;
      if (m.mentalByCategory[r.category] !== undefined) m.mentalByCategory[r.category] += 1;
    }
  }

  const memberStats = [...byId.values()].map((m) => ({
    ...m,
    choreEffort: round1(m.choreEffort),
    mentalEffort: round1(m.mentalEffort),
    totalEffort: round1(m.choreEffort + m.mentalEffort),
  }));
  const totalEffort = memberStats.reduce((a, m) => a + m.totalEffort, 0);
  for (const m of memberStats) {
    m.share = totalEffort ? Math.round((m.totalEffort / totalEffort) * 100) : 0;
    m.choreShare = totalEffort ? round1((m.choreEffort / totalEffort) * 100) : 0;
    m.mentalShare = totalEffort ? round1((m.mentalEffort / totalEffort) * 100) : 0;
  }
  memberStats.sort((a, b) => b.totalEffort - a.totalEffort);

  const activeChores = tasks.filter((t) => t.status !== 'done').length;
  const activeResponsibilities = responsibilities.filter((r) => r.status !== 'done').length;

  // ---- Gentle check-in --------------------------------------------------------------
  const top = memberStats[0];
  let checkIn = null;
  if (top && memberStats.length > 1 && top.share >= CHECK_IN_THRESHOLD) {
    checkIn = {
      memberId: top.id,
      name: top.name,
      share: top.share,
      message: `${top.name.split(' ')[0]} carries ${top.share}% of estimated effort. Is there a responsibility someone else has capacity to own this week?`,
    };
  }

  return {
    period: { days, from: from.toISOString(), to: to.toISOString() },
    summary: {
      completionRate,
      completed: completedInPeriod,
      total: periodTasks.length,
      activeChores,
      activeResponsibilities,
    },
    trend: {
      days: trend,
      completed: completedThisPeriod,
      previousCompleted: completedPrevPeriod,
      changePct,
    },
    members: memberStats,
    mentalByCategory: mentalCounts(responsibilities),
    balanceScore: totalEffort ? Math.round((1 - gini(memberStats.map((m) => m.totalEffort))) * 100) : 100,
    checkIn,
    method: {
      chore: 'Chores: 1 point per 10 minutes, × 0.8 low / 1.0 medium / 1.25 high priority.',
      responsibility: `Mental-load responsibilities: ${RESPONSIBILITY_POINTS} points each (≈ 40 minutes of thinking), × ${REPEAT_MULTIPLIER} when they repeat. Assigning a chore to someone else: ${DELEGATION_POINTS} points for following up.`,
      scope: `Counts active assignments plus work completed in the last ${days} days.`,
    },
  };
}

module.exports = {
  buildAnalytics,
  choreEffort,
  responsibilityEffort,
  mentalCounts,
  gini,
  PRIORITY_WEIGHT,
  DELEGATION_POINTS,
  MENTAL_CATEGORIES,
  CHECK_IN_THRESHOLD,
};
