import { Link } from 'react-router-dom';
import { longDate, reminderLabel, time } from '../lib/format';
import { t } from '../lib/i18n';
import '../styles/tasks.css';

/** Right-hand card on task screens: "Everyone knows their part." */
export default function OwnerCard({ title = 'Everyone knows their part.', owner, due, reminderMinutes, related = [] }) {
  return (
    <aside className="task-preview">
      <h2>{t(title)}</h2>

      <div className="task-preview-item">
        <span>{t('OWNER')}</span>
        <strong>{owner || t('Not assigned yet')}</strong>
        <p>{t('The person doing this chore.')}</p>
      </div>

      <div className="task-preview-item">
        <span>{t('DUE')}</span>
        <strong>{due ? `${longDate(due).replace(/^([^\s,]+), /, (m, d) => `${d.slice(0, 3)}, `)} · ${time(due)}` : t('Not selected')}</strong>
      </div>

      <div className="task-preview-item">
        <span>{t('REMINDER')}</span>
        <strong>{reminderLabel(reminderMinutes)}</strong>
      </div>

      <div className="task-preview-mental">
        <h3>{t('The thinking behind the doing')}</h3>
        <p>
          {related.length
            ? related.map((r) => t('{title} is a separate mental-load responsibility owned by {name}.', { title: r.title, name: r.owner?.name.split(' ')[0] })).join(' ') +
              ' ' + t('Chores and planning don’t have to have the same owner.')
            : t('Planning, buying supplies and remembering when it’s due can be a separate mental-load responsibility. Chores and planning don’t have to have the same owner.')}
        </p>
      </div>

      <Link to="/app/mental-load?owner=all" className="dash-button dash-button-white">{t('View mental load →')}</Link>
    </aside>
  );
}
