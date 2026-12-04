import { Link } from 'react-router-dom';
import { longDate, reminderLabel, time } from '../lib/format';

/** Right-hand card on task screens: "Everyone knows their part." */
export default function OwnerCard({ title = 'Everyone knows their part.', tone = 'tone-mist', owner, due, reminderMinutes, related = [] }) {
  return (
    <aside className={`card ${tone} stack`} style={{ boxShadow: 'none', gap: 14 }}>
      <h2 className="h2">{title}</h2>
      <div className="stack-sm">
        <span className="eyebrow" style={{ fontSize: 10 }}>Owner</span>
        <span className="h4" style={{ fontSize: 17 }}>{owner || 'Not assigned yet'}</span>
        <span className="small muted">The person doing this chore.</span>
      </div>
      <div className="stack-sm">
        <span className="eyebrow" style={{ fontSize: 10 }}>Due</span>
        <span style={{ fontSize: 16, lineHeight: 1.4 }}>
          {due ? (
            <>
              {longDate(due).replace(/^(\w+), /, (m, d) => `${d.slice(0, 3)}, `)}
              <br />
              {time(due)}
            </>
          ) : (
            'Pick a deadline'
          )}
        </span>
      </div>
      <div className="stack-sm">
        <span className="eyebrow" style={{ fontSize: 10 }}>Reminder</span>
        <span className="semibold small">{reminderLabel(reminderMinutes)}</span>
      </div>
      <div className="stack-sm">
        <span className="h4">The thinking behind the doing</span>
        <span className="small muted" style={{ lineHeight: 1.5 }}>
          {related.length
            ? related.map((r) => `${r.title} is a separate mental-load responsibility owned by ${r.owner?.name.split(' ')[0]}.`).join(' ') +
              ' Chores and planning don’t have to have the same owner.'
            : 'Planning, buying supplies and remembering when it’s due can be a separate mental-load responsibility. Chores and planning don’t have to have the same owner.'}
        </span>
      </div>
      <Link to="/app/mental-load" className="btn btn-white btn-block">View mental load →</Link>
    </aside>
  );
}
