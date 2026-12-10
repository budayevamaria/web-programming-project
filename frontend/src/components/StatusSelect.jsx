import { Lock } from 'lucide-react';
import { STATUS_LABEL } from '../lib/format';
import Select from './Select';

const STATUSES = ['todo', 'in_progress', 'done'];

/** Small status icon: empty ring (to do), half-filled (in progress), tick (done). */
export function StatusIcon({ status }) {
  if (status === 'done') {
    return (
      <svg className="status-icon" width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
        <circle cx="8" cy="8" r="8" fill="#5f7d2c" />
        <path d="M4.6 8.3 7 10.6l4.4-4.6" fill="none" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }
  if (status === 'in_progress') {
    return (
      <svg className="status-icon" width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
        <circle cx="8" cy="8" r="6.6" fill="none" stroke="#262626" strokeWidth="1.8" />
        <path d="M8 3.4a4.6 4.6 0 0 1 0 9.2z" fill="#262626" />
      </svg>
    );
  }
  return (
    <svg className="status-icon" width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
      <circle cx="8" cy="8" r="6.6" fill="none" stroke="#262626" strokeWidth="1.8" strokeDasharray="3 2.2" />
    </svg>
  );
}

/** A task's status as a pill; clicking opens a small menu in the site's style. */
export default function StatusSelect({ value, onChange, label, locked = false, lockedTitle = '' }) {
  if (locked) {
    // Someone else's task: the stage is shown, but only they can change it
    return (
      <span className={`hs-select hs-select-pill status-${value} status-locked`} title={lockedTitle}>
        <span className="hs-select-trigger" role="img" aria-label={`${label}: ${STATUS_LABEL[value]}. ${lockedTitle}`}>
          <span className="hs-select-icon"><StatusIcon status={value} /></span>
          <span className="hs-select-value">{STATUS_LABEL[value]}</span>
          <Lock className="status-lock" size={12} aria-hidden="true" />
        </span>
      </span>
    );
  }
  return (
    <Select variant="pill" className={`status-${value}`} label={label} value={value} onChange={onChange}
      options={STATUSES.map((s) => ({ value: s, label: STATUS_LABEL[s], icon: <StatusIcon status={s} /> }))} />
  );
}
