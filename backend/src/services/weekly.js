/**
 * Date helpers for days, weeks and streaks in the person's own time zone.
 * `tz` is the browser's getTimezoneOffset(): minutes behind UTC (Almaty = -300).
 * The server may run in UTC, so "today" and "this week" are worked out in the person's zone.
 */

const DAY = 86400000;
const MIN = 60000;

/** The offset the app sent (X-TZ-Offset header), or the server's own. */
function tzOf(req) {
  const v = Number(req?.get?.('x-tz-offset'));
  return Number.isInteger(v) && v >= -840 && v <= 840 ? v : new Date().getTimezoneOffset();
}

const zone = (tz, d) => (tz === undefined ? new Date(d).getTimezoneOffset() : tz);
// The local wall-clock time, stored in a Date's UTC fields
const shift = (d, tz) => new Date(new Date(d).getTime() - zone(tz, d) * MIN);
const unshift = (s, tz) => new Date(s.getTime() + zone(tz, s) * MIN);

/** Local midnight of the day that contains `d`. */
function startOfDay(d, tz) {
  const s = shift(d, tz);
  s.setUTCHours(0, 0, 0, 0);
  return unshift(s, tz);
}

/** "YYYY-MM-DD" of `d` in the person's zone. */
const dayKey = (d, tz) => shift(d, tz).toISOString().slice(0, 10);

/** Local Monday 00:00 of the week that contains `d`. */
function startOfWeek(d = new Date(), tz) {
  const s = shift(d, tz);
  s.setUTCHours(0, 0, 0, 0);
  s.setUTCDate(s.getUTCDate() - ((s.getUTCDay() + 6) % 7));
  return unshift(s, tz);
}

/** Local day of the week, 0 = Sunday. */
const weekday = (d, tz) => shift(d, tz).getUTCDay();

/** ISO week id, e.g. "2026-W50". */
function isoWeekId(d = new Date(), tz) {
  const t = shift(d, tz);
  t.setUTCHours(0, 0, 0, 0);
  t.setUTCDate(t.getUTCDate() - ((t.getUTCDay() + 6) % 7) + 3); // Thursday of this week decides the year
  const firstThursday = new Date(Date.UTC(t.getUTCFullYear(), 0, 4));
  const week = 1 + Math.round(((t - firstThursday) / DAY - 3 + ((firstThursday.getUTCDay() + 6) % 7)) / 7);
  return `${t.getUTCFullYear()}-W${String(week).padStart(2, '0')}`;
}

/**
 * Which week the summary is about: on Sunday the current week, on Monday the week that just
 * ended (so it's still there the next morning); other days the current week so far.
 */
function summaryWeek(now = new Date(), tz) {
  const isMonday = weekday(now, tz) === 1;
  const from = startOfWeek(isMonday ? new Date(now.getTime() - DAY) : now, tz);
  const to = isMonday ? startOfWeek(now, tz) : now;
  return { id: isoWeekId(from, tz), from, to, ended: isMonday || weekday(now, tz) === 0 };
}

/** Is it the time to show the weekly summary by itself (Sunday or Monday)? */
const summaryDay = (now = new Date(), tz) => [0, 1].includes(weekday(now, tz));

/**
 * Streak: days in a row with at least one finished chore, counting back from today.
 * A streak isn't lost until a whole day passes without one (today can still be done).
 */
function streakDays(dates, now = new Date(), tz) {
  const days = new Set(dates.filter(Boolean).map((d) => dayKey(d, tz)));
  let cursor = startOfDay(now, tz);
  if (!days.has(dayKey(cursor, tz))) cursor = startOfDay(new Date(cursor.getTime() - DAY / 2), tz);
  let n = 0;
  while (days.has(dayKey(cursor, tz))) {
    n += 1;
    cursor = startOfDay(new Date(cursor.getTime() - DAY / 2), tz);
  }
  return n;
}

/** A local wall-clock time `days` from today, at `hour`:00, as a real moment. */
function localAt(now, days, hour, tz) {
  const s = shift(now, tz);
  s.setUTCDate(s.getUTCDate() + days);
  s.setUTCHours(hour, 0, 0, 0);
  return unshift(s, tz);
}

module.exports = { tzOf, startOfDay, startOfWeek, isoWeekId, summaryWeek, summaryDay, streakDays, dayKey, localAt, weekday, DAY };
