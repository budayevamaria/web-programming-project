import Select from './Select';

const pad = (n) => String(n).padStart(2, '0');
const toMinutes = (hm) => {
  const m = /^(\d{1,2}):(\d{2})/.exec(hm || '');
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
};
const fromMinutes = (min) => `${pad(Math.floor(min / 60) % 24)}:${pad(min % 60)}`;

/** "45 min", "1 h", "1 h 30 min" */
export function durationLabel(minutes) {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (!h) return `${m} min`;
  return m ? `${h} h ${m} min` : `${h} h`;
}

/** Adds minutes to "HH:MM" (stays within the day). */
export const addMinutes = (hm, minutes) => fromMinutes(Math.min(24 * 60 - 1, Math.max(0, toMinutes(hm) + minutes)));
export { toMinutes };

const ClockIcon = () => (
  <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
    <circle cx="8" cy="8" r="6.4" fill="none" stroke="#262626" strokeWidth="1.5" />
    <path d="M8 4.6V8l2.3 1.5" fill="none" stroke="#262626" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

/**
 * Time of day ("HH:MM") as a list in the site's style, every 15 minutes.
 * Type "18" to jump to 18:00. A time that isn't on the 15-minute grid (e.g. 18:10) is kept and shown.
 * after: for an end time, the start time. Earlier times can't be picked and each option shows the length.
 */
export default function TimePicker({ id, value, onChange, disabled, size, label, after, step = 15, placeholder = '--:--' }) {
  const start = toMinutes(after);
  const times = [];
  for (let t = 0; t < 24 * 60; t += step) times.push(t);
  const current = toMinutes(value);
  if (current !== null && !times.includes(current)) times.push(current);
  times.sort((a, b) => a - b);

  const options = times.map((t) => {
    const tooEarly = start !== null && t <= start;
    return {
      value: fromMinutes(t),
      label: fromMinutes(t),
      hint: start !== null && !tooEarly ? durationLabel(t - start) : undefined,
      disabled: tooEarly,
    };
  });

  return (
    <Select id={id} value={value || ''} onChange={onChange} options={options} disabled={disabled} size={size}
      label={label} placeholder={placeholder} icon={<ClockIcon />} className="hs-time" menuClassName="hs-time-menu" />
  );
}
