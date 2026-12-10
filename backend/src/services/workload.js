/**
 * Next week's workload forecast: how many minutes of chores each family member will probably do
 * in the coming 7 days, with a likely range.
 *
 * buildFeatures() turns the family's chores, responsibilities and events into the inputs of the
 * ML service's weekly workload forecaster (ml/workload_model.py); forecastWorkload() asks it and,
 * when it is not running, falls back to a simple rule (plan × how much the person usually finishes).
 */
const { nextOccurrence } = require('./recurrence');
const ml = require('./ml');

const DAY = 86400000;
const WEEK = 7 * DAY;
const MAX_MINUTES = 10080; // a week; the ML service rejects more

const minutesOf = (t) => Number(t.durationMinutes) || 0;
const idOf = (v) => (v == null ? null : String(v._id || v));
const clampMinutes = (m) => Math.min(Math.max(Math.round(m), 0), MAX_MINUTES);
const round5 = (m) => 5 * Math.round(Math.max(0, m) / 5);

/**
 * Dates a chore is due within [from, to): its own due date and, for a repeating chore, the
 * repeats that will be created after it (HomeSync creates the next one when the current is done).
 */
function occurrences(task, from, to) {
  const out = [];
  let d = task.dueAt ? new Date(task.dueAt) : null;
  for (let i = 0; d && d < to && i < 400; i += 1) {
    if (d >= from) out.push(d);
    d = nextOccurrence(d, task.repeat);
  }
  return out;
}

/** The forecaster's inputs for every member, for the 7 days starting at `now`. */
function buildFeatures({ members, tasks, responsibilities, events, now = new Date() }) {
  const from = now;
  const to = new Date(now.getTime() + WEEK);
  const size = Math.max(members.length, 1);
  const open = tasks.filter((t) => t.status !== 'done');

  // Chores for everyone (no assignee): each person's equal part
  const sharedTotal = open
    .filter((t) => !t.assignee)
    .reduce((sum, t) => sum + occurrences(t, from, to).length * minutesOf(t), 0);
  const eventCount = (events || []).filter((e) => new Date(e.start) >= from && new Date(e.start) < to).length;

  const doneIn = (id, weeksAgo) => {
    const start = now.getTime() - (weeksAgo + 1) * WEEK;
    const end = now.getTime() - weeksAgo * WEEK;
    return tasks
      .filter((t) => t.status === 'done' && idOf(t.completedBy) === id && t.completedAt)
      .filter((t) => new Date(t.completedAt).getTime() >= start && new Date(t.completedAt).getTime() < end)
      .reduce((sum, t) => sum + minutesOf(t), 0);
  };

  return members.map((m) => {
    const id = String(m.id);
    const mine = open.filter((t) => idOf(t.assignee) === id);

    let planned = 0;
    let recurring = 0;
    let count = 0;
    for (const t of mine) {
      const n = occurrences(t, from, to).length;
      planned += n * minutesOf(t);
      count += n;
      if (t.repeat && t.repeat !== 'none') recurring += n * minutesOf(t);
    }
    const overdue = mine.filter((t) => new Date(t.dueAt) < now).reduce((sum, t) => sum + minutesOf(t), 0);

    const history = [0, 1, 2, 3].map((w) => doneIn(id, w));
    // How much of what was due to them in the last 4 weeks they finished (1 when nothing was due)
    const monthAgo = now.getTime() - 4 * WEEK;
    const duePast = tasks
      .filter((t) => idOf(t.assignee) === id && t.dueAt)
      .filter((t) => new Date(t.dueAt).getTime() >= monthAgo && new Date(t.dueAt) < now)
      .reduce((sum, t) => sum + minutesOf(t), 0);
    const doneMonth = history.reduce((a, b) => a + b, 0);
    const rate = duePast > 0 ? Math.min(doneMonth / duePast, 2) : 1;

    return {
      id,
      planned_minutes: clampMinutes(planned),
      planned_tasks: Math.min(count, 1000),
      recurring_minutes: clampMinutes(recurring),
      shared_minutes: clampMinutes(sharedTotal / size),
      overdue_minutes: clampMinutes(overdue),
      done_last_week: clampMinutes(history[0]),
      done_2_weeks_ago: clampMinutes(history[1]),
      done_avg_4_weeks: clampMinutes(doneMonth / 4),
      completion_rate: Math.round(rate * 1000) / 1000,
      mental_load: responsibilities.filter((r) => r.status !== 'done' && r.source !== 'delegation' && idOf(r.owner) === id).length,
      family_size: Math.min(size, 20),
      events: Math.min(eventCount, 500),
    };
  });
}

/** Used when the ML service is down: the plan, scaled by how much the person usually finishes. */
function fallbackForecast(features) {
  const rows = features.map((f) => {
    const minutes = round5(f.planned_minutes * Math.min(f.completion_rate, 1) + 0.35 * f.overdue_minutes + 0.5 * f.shared_minutes);
    return { id: f.id, minutes, low: round5(minutes * 0.75), high: round5(minutes * 1.25) };
  });
  const total = rows.reduce((sum, r) => sum + r.minutes, 0) || 1;
  return rows.map((r, i) => ({
    ...r,
    hours: Math.round((r.minutes / 60) * 10) / 10,
    share: Math.round((1000 * r.minutes) / total) / 10,
    vsPlanned: r.minutes - round5(features[i].planned_minutes),
  }));
}

async function forecastWorkload({ members, tasks, responsibilities, events, now = new Date() }) {
  const features = buildFeatures({ members, tasks, responsibilities, events, now });
  let rows;
  let source = 'ml';
  let model = null;
  try {
    const out = await ml.predictWorkload(features);
    rows = out.members;
    model = out.model?.metrics ? { meanErrorMinutes: out.model.metrics.cv_mae_minutes, rangeCoverage: out.model.metrics.range_coverage } : null;
  } catch {
    rows = fallbackForecast(features);
    source = 'fallback';
  }

  const byId = new Map(rows.map((r) => [String(r.id), r]));
  const result = members.map((m, i) => {
    const r = byId.get(String(m.id)) || fallbackForecast([features[i]])[0];
    return {
      id: String(m.id),
      name: m.name,
      avatarColor: m.avatarColor,
      avatarUrl: m.avatarUrl,
      minutes: r.minutes,
      hours: r.hours,
      low: r.low,
      high: r.high,
      share: r.share,
      vsPlanned: r.vsPlanned,
      plannedMinutes: features[i].planned_minutes,
      plannedTasks: features[i].planned_tasks,
      overdueMinutes: features[i].overdue_minutes,
      doneLastWeek: features[i].done_last_week,
    };
  });

  return {
    from: now,
    to: new Date(now.getTime() + WEEK),
    source,
    model,
    familyMinutes: result.reduce((sum, r) => sum + r.minutes, 0),
    members: result.sort((a, b) => b.minutes - a.minutes),
  };
}

module.exports = { buildFeatures, fallbackForecast, forecastWorkload, occurrences };
