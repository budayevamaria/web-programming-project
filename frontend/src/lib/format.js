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
  const t = withTime ? `, ${time(x)}` : '';
  if (diff === 0) return `Today${t}`;
  if (diff === 1) return 'Tomorrow';
  if (diff === -1) return 'Yesterday';
  return x.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }) + (withTime ? t : '');
}

export function longDate(d) {
  return new Date(d).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
}

export function shortDate(d) {
  return new Date(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

/** "18 NOV · 18:30" */
export function stamp(d) {
  const x = new Date(d);
  return `${x.getDate()} ${x.toLocaleDateString('en-US', { month: 'short' }).toUpperCase()} · ${time(x)}`;
}

export function timeAgo(d) {
  const s = Math.max(1, Math.round((Date.now() - new Date(d)) / 1000));
  if (s < 60) return 'just now';
  const m = Math.round(s / 60);
  if (m < 60) return `${m} minute${m > 1 ? 's' : ''} ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} hour${h > 1 ? 's' : ''} ago`;
  const days = Math.round(h / 24);
  if (days < 7) return `${days} day${days > 1 ? 's' : ''} ago`;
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
  if (names.length === 2) return `${names[0]} & ${names[1]}`;
  return `${names.slice(0, -1).join(', ')} & ${names[names.length - 1]}`;
}

export const PRIORITY_LABEL = { low: 'Low priority', medium: 'Medium priority', high: 'High priority' };
export const STATUS_LABEL = { todo: 'To do', in_progress: 'In progress', done: 'Done' };
export const ROLE_LABEL = { admin: 'Family admin', member: 'Family member' };
export const REPEAT_LABEL = { none: 'Does not repeat', daily: 'Every day', weekly: 'Every week', monthly: 'Every month' };

export const REMINDERS = [
  [null, 'No reminder'],
  [0, 'At the time'],
  [15, '15 minutes before'],
  [30, '30 minutes before'],
  [60, '1 hour before'],
  [1440, 'One day before'],
];
export const reminderLabel = (m) => (REMINDERS.find(([v]) => v === m) || [null, 'No reminder'])[1];

export const MENTAL = {
  planning: { label: 'Planning', blurb: 'Anticipate what’s next', tone: 'lavender', color: 'var(--lavender)' },
  remembering: { label: 'Remembering', blurb: 'Keep the little things in mind', tone: 'olive', color: 'var(--olive)' },
  organizing: { label: 'Organizing', blurb: 'Create the plan and prepare', tone: 'sand', color: '#d9d5c4' },
  coordinating: { label: 'Coordinating', blurb: 'Bring people and plans together', tone: 'mist', color: '#c9cee0' },
};
export const MENTAL_KEYS = Object.keys(MENTAL);

export const EVENT_KIND = {
  chore: { label: 'Chores', tone: 'olive', color: 'var(--olive)' },
  family: { label: 'Family moments', tone: 'lavender', color: 'var(--lavender)' },
  appointment: { label: 'Appointments', tone: 'mist', color: '#c9cee0' },
};

/** Rotating card colours used across the design. */
export const TONES = ['olive', 'mist', 'sand', 'lavender'];
