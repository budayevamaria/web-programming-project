import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, Download, Gem, Lock } from 'lucide-react';
import { useAuth } from '../lib/auth';
import { download } from '../lib/api';
import { Topbar } from './Layout';
import { t } from '../lib/i18n';

// The two plans from the project presentation (the server sends the same list with prices).
export const FREE_FEATURES = ['Basic tasks', 'Family groups', 'Reminders', 'Statistics'];
export const PREMIUM_FEATURES = ['Advanced analytics', 'AI recommendations', 'Report exports'];

/** Plan feature names as shown (the lists above are the keys). */
export const featureLabel = (f) => t(f);

export const kzt = (n) => `${Number(n).toLocaleString('ru-RU')} ₸`;

/** The family's plan, as the server last reported it. */
export function usePlan() {
  const { family } = useAuth();
  return family?.plan || { tier: 'free', isPremium: false, premiumUntil: null };
}

export function PremiumBadge({ small }) {
  return (
    <span className={`premium-badge${small ? ' small' : ''}`}>
      <Gem size={small ? 11 : 13} />{' '}{t('Premium')}</span>
  );
}

/** Shown in place of a Premium feature for families on the Free plan. */
export function Upsell({ title, text, compact }) {
  const { user } = useAuth();
  const isAdmin = user?.familyRole === 'admin';
  return (
    <section className={`upsell${compact ? ' compact' : ''}`}>
      <div className="stack-sm">
        <PremiumBadge />
        <h2 className={compact ? 'h3' : 'h2'} style={{ fontSize: compact ? 19 : 26 }}>{t(title)}</h2>
        <p className="small" style={{ lineHeight: 1.5, maxWidth: 560 }}>{t(text)}</p>
      </div>
      {!compact && (
        <ul className="check-list">
          {PREMIUM_FEATURES.map((f) => (
            <li key={f}><Check size={15} /> {t(f)}</li>
          ))}
        </ul>
      )}
      <div className="row" style={{ flexWrap: 'wrap' }}>
        <Link to="/app/billing" className="btn btn-dark">
          {isAdmin ? t('Upgrade to Premium →') : t('See plans →')}
        </Link>
        {!isAdmin && <span className="tiny muted">{t('Ask a family admin to upgrade. Premium covers the whole family.')}</span>}
      </div>
    </section>
  );
}

/** Full-page gate for Premium screens (AI workspace). */
export function PremiumGate({ crumb, title, text, children }) {
  const plan = usePlan();
  if (plan.isPremium) return children;
  return (
    <>
      <Topbar crumb={crumb} />
      <Upsell title={title} text={text} />
    </>
  );
}

/** Small card that stands in for one locked section of a page. */
export function LockedCard({ title, text }) {
  return (
    <Link to="/app/billing" className="card locked-card">
      <div className="row-between">
        <h2 className="h3">{t(title)}</h2>
        <Lock size={18} />
      </div>
      <p className="small muted" style={{ lineHeight: 1.5 }}>{t(text)}</p>
      <span className="small semibold">{t('Included in Premium →')}</span>
    </Link>
  );
}

/** "Export report" (Premium): downloads the CSV report from the server. */
export function ExportButton({ days = 30 }) {
  const plan = usePlan();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  if (!plan.isPremium) {
    return (
      <Link to="/app/billing" className="btn btn-white" title={t('Report exports are part of Premium')}>
        <Lock size={14} />{' '}{t('Export report')}</Link>
    );
  }
  async function run() {
    setBusy(true);
    setError(null);
    try {
      await download(`/reports/export?days=${days}`, 'homesync-report.csv');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <span className="row" style={{ gap: 8 }}>
      <button className="btn btn-white" onClick={run} disabled={busy}>
        <Download size={14} /> {busy ? t('Preparing…') : t('Export report (CSV)')}
      </button>
      {error && <span className="tiny" style={{ color: 'var(--danger)' }}>{error}</span>}
    </span>
  );
}
