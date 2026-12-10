import { Brain, CheckCheck, Heart, X } from 'lucide-react';
import { Avatar } from './ui';
import { firstName } from '../lib/format';
import { locale, t } from '../lib/i18n';

const day = (d) => new Date(d).toLocaleDateString(locale() === 'en-US' ? 'en-GB' : locale(), { day: 'numeric', month: 'short' });

/** "Your family's week": who did what, who carried the invisible work, who got thanked. */
export default function WeekSummary({ data, onClose }) {
  const lastDay = new Date(new Date(data.to).getTime() - (data.ended ? 1 : 0));
  const maxDone = Math.max(1, ...data.members.map((m) => m.done));
  const { topDoer, mentalLeader, mostThanked } = data.highlights;
  const highlights = [
    topDoer && { icon: CheckCheck, tone: 'green', label: t('Most chores done'), who: topDoer.name, value: t('{n} chores', { n: topDoer.value }) },
    mentalLeader && { icon: Brain, tone: 'lavender', label: t('Carried the most invisible work'), who: mentalLeader.name, value: t('{n} responsibilities', { n: mentalLeader.value }) },
    mostThanked && { icon: Heart, tone: 'beige', label: t('Got the most thanks'), who: mostThanked.name, value: t('{n} thank-yous', { n: mostThanked.value }) },
  ].filter(Boolean);

  return (
    <section className="dash-panel week-summary" aria-labelledby="week-summary-title">
      <div className="week-summary-head">
        <div>
          <span className="week-summary-kicker">{data.ended ? t('Weekly summary') : t('Your week so far')} · {day(data.from)}–{day(lastDay)}</span>
          <h2 id="week-summary-title">{t('Your family’s week in HomeSync')}</h2>
        </div>
        <button type="button" className="getting-started-close" onClick={onClose} aria-label={t('Close the weekly summary')} title={t('Close')}>
          <X size={18} />
        </button>
      </div>

      <div className="week-summary-totals">
        <span><strong>{data.totals.done}</strong>{' '}{t('chores done')}</span>
        <span><strong>{data.totals.events}</strong>{' '}{t('events')}</span>
        <span className={data.totals.overdue ? 'week-overdue' : ''}><strong>{data.totals.overdue}</strong>{' '}{t('overdue now')}</span>
      </div>

      {highlights.length > 0 ? (
        <div className="week-summary-highlights">
          {highlights.map(({ icon: Icon, tone, label, who, value }) => (
            <div key={label} className={`week-highlight dash-color-${tone}`}>
              <Icon size={18} />
              <span>{label}</span>
              <strong>{firstName(who)}</strong>
              <em>{value}</em>
            </div>
          ))}
        </div>
      ) : (
        <p className="dash-empty">{t('A quiet week so far. Finish a chore or two and they’ll show up here.')}</p>
      )}

      <ul className="week-summary-people">
        {data.members.map((m) => (
          <li key={m.id}>
            <Avatar name={m.name} color={m.avatarColor} src={m.avatarUrl} size={30} />
            <span className="week-person-name">{firstName(m.name)}</span>
            <span className="week-bar" aria-hidden="true">
              <span style={{ width: `${(m.done / maxDone) * 100}%`, background: m.avatarColor }} />
            </span>
            <span className="week-person-stats">
              {t('{done} done · {mental} invisible · {thanks} ♡', { done: m.done, mental: m.mental, thanks: m.thanks })}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
