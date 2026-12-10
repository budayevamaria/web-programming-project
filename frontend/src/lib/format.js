import { t as tr, locale } from './i18n';

/** A label map whose values are translated each time they are read. */
export const translated = (map) =>
  new Proxy(map, {
    get: (o, k) => {
      const v = o[k];
      if (typeof v === 'string') return tr(v);
      return v && typeof v === 'object' ? translated(v) : v;
    },
  });

const pad = (n) => String(n).padStart(2, '0');

export const firstName = (name = '') => name.split(' ')[0];

export function time(d) {
  const x = new Date(d);
  return `${pad(x.getHours())}:${pad(x.getMinutes())}`;
}

export function timeRange(start, minutesOrEnd) {
  const s = new Date(start);
  const e = typeof minutesOrEnd === 'number' ? new Date(s.getTime() + minutesOrEnd * 60000) : new Date(minutesOrEnd);
  return `${time(s)}–${time(e)}`;
}

export function sameDay(a, b) {
  const x = new Date(a);
  const y = new Date(b);
  return x.getFullYear() === y.getFullYear() && x.getMonth() === y.getMonth() && x.getDate() === y.getDate();
}

export function startOfDay(d = new Date()) {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}

export function addDays(d, n) {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
}

/** Monday-based week start. */
export function startOfWeek(d = new Date()) {
  const x = startOfDay(d);
  return addDays(x, -((x.getDay() + 6) % 7));
}

/** "Today, 10:00" · "Tomorrow" · "Yesterday" · "Thu, Nov 19" */
export function relativeDay(d, withTime = true) {
  const x = new Date(d);
  const today = startOfDay();
  const diff = Math.round((startOfDay(x) - today) / 86400000);
  const tm = withTime ? `, ${time(x)}` : '';
  if (diff === 0) return `${tr('Today')}${tm}`;
  if (diff === 1) return tr('Tomorrow');
  if (diff === -1) return tr('Yesterday');
  return x.toLocaleDateString(locale(), { weekday: 'short', month: 'short', day: 'numeric' }) + (withTime ? tm : '');
}

export function longDate(d) {
  return new Date(d).toLocaleDateString(locale(), { weekday: 'long', month: 'long', day: 'numeric' });
}

export function shortDate(d) {
  return new Date(d).toLocaleDateString(locale(), { month: 'short', day: 'numeric' });
}

/** "18 NOV · 18:30" */
export function stamp(d) {
  const x = new Date(d);
  return `${x.getDate()} ${x.toLocaleDateString(locale(), { month: 'short' }).replace('.', '').toUpperCase()} · ${time(x)}`;
}

export function timeAgo(d) {
  const s = Math.max(1, Math.round((Date.now() - new Date(d)) / 1000));
  if (s < 60) return tr('just now');
  const m = Math.round(s / 60);
  if (m < 60) return tr('{n} minutes ago', { n: m });
  const h = Math.round(m / 60);
  if (h < 24) return tr('{n} hours ago', { n: h });
  const days = Math.round(h / 24);
  if (days < 7) return tr('{n} days ago', { n: days });
  return shortDate(d);
}

/** Value for <input type="datetime-local"> */
export function toLocalInput(d) {
  const x = new Date(d);
  return `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}T${pad(x.getHours())}:${pad(x.getMinutes())}`;
}
export function toDateInput(d) {
  return toLocalInput(d).slice(0, 10);
}

export function joinNames(names) {
  if (names.length <= 1) return names.join('');
  const and = tr(' & ');
  if (names.length === 2) return `${names[0]}${and}${names[1]}`;
  return `${names.slice(0, -1).join(', ')}${and}${names[names.length - 1]}`;
}

const PRIORITY_LABEL_EN = { low: 'Low priority', medium: 'Medium priority', high: 'High priority' };
export const PRIORITY_LABEL = translated(PRIORITY_LABEL_EN);
const STATUS_LABEL_EN = { todo: 'To do', in_progress: 'In progress', done: 'Done' };
export const STATUS_LABEL = translated(STATUS_LABEL_EN);
const ROLE_LABEL_EN = { admin: 'Family admin', member: 'Family member' };
export const ROLE_LABEL = translated(ROLE_LABEL_EN);
const REPEAT_LABEL_EN = { none: 'Does not repeat', daily: 'Every day', weekly: 'Every week', monthly: 'Every month' };
export const REPEAT_LABEL = translated(REPEAT_LABEL_EN);

export const REMINDERS = translated([
  [null, 'No reminder'],
  [0, 'At the time'],
  [15, '15 minutes before'],
  [30, '30 minutes before'],
  [60, '1 hour before'],
  [1440, 'One day before'],
]);
export const reminderLabel = (m) => tr((REMINDERS.find(([v]) => v === m) || [null, 'No reminder'])[1]);

export const MENTAL = translated({
  planning: { label: 'Planning', blurb: 'Anticipate what’s next', tone: 'lavender', color: 'var(--lavender)' },
  remembering: { label: 'Remembering', blurb: 'Keep the little things in mind', tone: 'olive', color: 'var(--olive)' },
  organizing: { label: 'Organizing', blurb: 'Create the plan and prepare', tone: 'sand', color: '#d9d5c4' },
  coordinating: { label: 'Coordinating', blurb: 'Bring people and plans together', tone: 'mist', color: '#c9cee0' },
});
export const MENTAL_KEYS = Object.keys(MENTAL);

export const EVENT_KIND = translated({
  chore: { label: 'Chores', tone: 'olive', color: 'var(--olive)' },
  family: { label: 'Family moments', tone: 'lavender', color: 'var(--lavender)' },
  appointment: { label: 'Appointments', tone: 'mist', color: '#c9cee0' },
});

/** Rotating card colours used across the design. */
export const TONES = ['olive', 'mist', 'sand', 'lavender'];

/** Colour names used by the new design's CSS (dash-color-*, mental-color-*, cal-color-* …). */
export const MENTAL_COLOR = { planning: 'purple', remembering: 'green', organizing: 'beige', coordinating: 'lavender' };
export const EVENT_COLOR = { chore: 'green', family: 'purple', appointment: 'lavender' };
export const PRIORITY_COLOR = { high: 'dark', medium: 'green', low: 'purple' };

/** Days until the next birthday (0 = today) and the age then, for a 'YYYY-MM-DD' birthday. */
export function nextBirthday(birthday, now = new Date()) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(birthday || '');
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]) - 1, Number(m[3])];
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  let year = today.getFullYear();
  // Feb 29 birthdays are celebrated on Feb 28 in other years
  const on = (yr) => new Date(yr, mo, mo === 1 && d === 29 && new Date(yr, 1, 29).getMonth() !== 1 ? 28 : d);
  if (on(year) < today) year += 1;
  return { days: Math.round((on(year) - today) / 86400000), age: year - y };
}

/** 'Birthday today!', 'Birthday tomorrow', 'Birthday in 12 days' or 'Birthday on 3 September'. */
export function birthdayLabel(birthday) {
  const next = nextBirthday(birthday);
  if (!next) return null;
  if (next.days === 0) return tr('Birthday today! Turns {age}', { age: next.age });
  if (next.days === 1) return tr('Birthday tomorrow · turns {age}', { age: next.age });
  if (next.days <= 30) return tr('Birthday in {n} days · turns {age}', { n: next.days, age: next.age });
  const [, mo, d] = birthday.split('-').map(Number);
  return tr('Birthday on {date}', { date: new Date(2000, mo - 1, d).toLocaleDateString(locale(), { day: 'numeric', month: 'long' }) });
}

/** Link target for a phone number as people type it ('+7 701 555-01-42' → 'tel:+77015550142'). */
export const telHref = (phone) => `tel:${phone.trim().startsWith('+') ? '+' : ''}${phone.replace(/\D/g, '')}`;

/**
 * Tasks wear their assignee's avatar colour, so each person can spot theirs at a glance.
 * Tasks for everyone get a colour of their own that no avatar can use.
 */
export const EVERYONE_COLOR = '#F7E08A';
export const taskColor = (t) => (t?.assignee ? t.assignee.avatarColor || '#E0E3ED' : EVERYONE_COLOR);
export const assigneeLabel = (t) => (t?.assignee ? firstName(t.assignee.name) : tr('Everyone'));
/** Only the assignee moves a task between stages; a task for everyone, anyone can (the server checks too). */
export const canProgress = (t, user) => !t?.assignee || t.assignee.id === user?.id;
export const progressLockText = (t) => tr('Only {name} can change the stage of this task', { name: assigneeLabel(t) });

/** The server's "Planning & remembering" (a member's top mental-load kinds), in the interface language. */
export function ownershipText(s) {
  if (!s || !s.includes(' & ')) return tr(s);
  return s
    .split(' & ')
    .map((w, i) => (i ? tr(w[0].toUpperCase() + w.slice(1)).toLowerCase() : tr(w)))
    .join(tr(' & '));
}

/** Tenge: "1 250 ₸" (ru) · "₸1,250" (en); kopecks only when there are any */
export function money(n) {
  return new Intl.NumberFormat(locale(), {
    style: 'currency', currency: 'KZT', currencyDisplay: 'narrowSymbol', minimumFractionDigits: Number.isInteger(Number(n) || 0) ? 0 : 2, maximumFractionDigits: 2,
  }).format(Number(n) || 0);
}

/** "Wednesday, 10 December" with today / yesterday spelled out */
export function dayTitle(d) {
  const diff = Math.round((startOfDay(d) - startOfDay()) / 86400000);
  const date = new Date(d).toLocaleDateString(locale(), { day: 'numeric', month: 'long', ...(new Date(d).getFullYear() !== new Date().getFullYear() ? { year: 'numeric' } : {}) });
  if (diff === 0) return `${tr('Today')}, ${date}`;
  if (diff === -1) return `${tr('Yesterday')}, ${date}`;
  return `${new Date(d).toLocaleDateString(locale(), { weekday: 'long' })}, ${date}`;
}
