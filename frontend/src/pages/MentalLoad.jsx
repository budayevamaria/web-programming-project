import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Topbar } from '../components/Layout';
import { ErrorBox, Loader, useApi, useToast } from '../components/ui';
import { del, patch } from '../lib/api';
import { useAuth } from '../lib/auth';
import { firstName, MENTAL, MENTAL_COLOR, MENTAL_KEYS, relativeDay, REPEAT_LABEL } from '../lib/format';
import { t, locale, tServer } from '../lib/i18n';
import '../styles/mental.css';

function when(r) {
  if (r.repeat !== 'none' && r.deadline) {
    const day = new Date(r.deadline).toLocaleDateString(locale(), { weekday: 'long' });
    return r.repeat === 'weekly' ? t('Every {day}', { day }) : REPEAT_LABEL[r.repeat];
  }
  if (r.repeat !== 'none') return REPEAT_LABEL[r.repeat];
  if (r.deadline) {
    const rel = relativeDay(r.deadline, false);
    const date = new Date(r.deadline).toLocaleDateString(locale(), { weekday: 'short', month: 'short', day: 'numeric' });
    return [t('Today'), t('Tomorrow')].includes(rel) ? `${rel}, ${date.split(', ')[1]}` : date;
  }
  return t('Ongoing');
}

function relatedText(r) {
  if (r.source === 'delegation' && r.relatedTask) {
    const creator = r.relatedTask.createdBy?.name;
    const by = creator ? `${t('Created by {name}', { name: firstName(creator) })} · ` : '';
    return `${by}${t('Assigned to {name}', { name: firstName(r.relatedTask.assignee?.name || t('someone')) })} · ${t('added automatically')}`;
  }
  if (r.relatedTask) {
    const separate = r.relatedTask.assignee && r.relatedTask.assignee.id !== r.owner?.id;
    const creator = r.relatedTask.createdBy?.name;
    const by = creator ? ` · ${t('created by {name}', { name: firstName(creator) })}` : '';
    return `${t('Related chore: {title}', { title: r.relatedTask.title })}${by} · ${separate ? t('Separate assignment') : t('Same owner')}`;
  }
  return t('No linked chore');
}

export default function MentalLoad() {
  const [params, setParams] = useSearchParams();
  const { family } = useAuth();
  const members = family?.members || [];
  const category = params.get('category') || '';
  const owner = params.get('owner') || '';
  const qs = new URLSearchParams({ ...(category && { category }), ...(owner && { owner }) });
  const { data, error, loading, reload } = useApi(`/responsibilities?${qs}`);
  const [toast, showToast] = useToast();
  const [showBalance, setShowBalance] = useState(false);
  const ownerName = owner && members.find((m) => m.id === owner)?.name;

  const setParam = (k, v) => {
    const p = new URLSearchParams(params);
    if (v) p.set(k, v);
    else p.delete(k);
    setParams(p, { replace: true });
  };

  async function complete(r) {
    try {
      await patch(`/responsibilities/${r.id}`, { status: 'done' });
      showToast(r.repeat !== 'none' ? t('Done for now — rolled forward to next time.') : t('Wrapped up. Thank you for carrying it.'));
      reload();
    } catch (err) {
      showToast(err.message);
    }
  }

  async function remove(r) {
    if (!window.confirm(t('Delete “{title}”?', { title: r.title }))) return;
    try {
      await del(`/responsibilities/${r.id}`);
      reload();
    } catch (err) {
      showToast(err.message);
    }
  }

  const counts = data?.counts;
  const list = data?.responsibilities || [];

  return (
    <>
      <Topbar crumb="Mental load" />

      <div className="mental-toolbar">
        <Link to="/app/analyzer" className="dash-button dash-button-white" title={t('Find the mental load hidden in your to-do list')}>{t('Task analyzer')}</Link>
        <Link to="/app/mental-load/new" className="dash-button">{t('+ Add responsibility')}</Link>
      </div>

      {/* INTRODUCTION */}
      <section className="mental-intro">
        <h2>{t('It\'s more than getting things done.')}</h2>
        <p>{t('Planning meals isn\'t the same as cooking dinner. Remembering appointments isn\'t the same as driving there. Make the thinking visible, then decide who owns it.')}</p>
      </section>

      {/* CATEGORY STATISTICS (click to filter) */}
      <section className="mental-stat-grid">
        {MENTAL_KEYS.map((k) => (
          <button key={k} type="button" aria-pressed={category === k}
            className={`mental-stat mental-color-${MENTAL_COLOR[k]} ${category === k ? 'selected' : ''}`}
            onClick={() => setParam('category', category === k ? '' : k)}>
            <strong>{counts ? counts.byCategory[k] : '–'}</strong>
            <h3>{MENTAL[k].label}</h3>
            <span>{MENTAL[k].blurb}</span>
          </button>
        ))}
      </section>

      {/* RESPONSIBILITIES HEADER */}
      <div className="mental-section-heading">
        <h2>{ownerName ? `${firstName(ownerName)}’s responsibilities` : t('Shared responsibilities')}</h2>
        <button type="button" className="dash-button dash-button-white" onClick={() => setShowBalance(!showBalance)}>
          {showBalance ? t('Hide balance') : t('View balance →')}
        </button>
      </div>

      {/* FAMILY BALANCE */}
      {showBalance && counts && (
        <section className="dash-panel mental-balance">
          <h2>{t('Responsibility distribution')}</h2>
          {members.map((m) => {
            const count = counts.byOwner[m.name] || 0;
            const percentage = counts.total ? Math.round((count / counts.total) * 100) : 0;
            return (
              <div key={m.id} className="mental-balance-row">
                <div className="mental-balance-label">
                  <strong>{m.name}</strong>
                  <span>{t('{count} responsibilities · {percentage}%', { count, percentage })}</span>
                </div>
                <div className="mental-balance-track">
                  <div className="mental-balance-fill" style={{ width: `${percentage}%` }} />
                </div>
              </div>
            );
          })}
          <p className="mental-muted">{t('Distribution by number of responsibilities.')}{' '}<Link to="/app/analytics">{t('See the full effort balance →')}</Link>
          </p>
        </section>
      )}

      {/* ACTIVE FILTERS */}
      {category && (
        <div className="mental-filter">
          <span>{t('Showing: {label}', { label: MENTAL[category].label })}</span>
          <button type="button" onClick={() => setParam('category', '')}>{t('Clear filter ×')}</button>
        </div>
      )}
      {ownerName && (
        <div className="mental-filter">
          <span>{t('Responsibilities of {ownerName}', { ownerName })}</span>
          <button type="button" onClick={() => setParam('owner', '')}>{t('Show everyone ×')}</button>
        </div>
      )}

      <ErrorBox error={error} />
      {loading && !data && <Loader />}

      {/* RESPONSIBILITIES LIST */}
      <section className="mental-list">
        {list.map((r) => (
          <article key={r.id} className="mental-card">
            <div className="mental-card-header">
              <div className="mental-card-main">
                <span className="mental-category">{MENTAL[r.category].label}</span>
                <Link to={`/app/mental-load/${r.id}/edit`} className="mental-card-title">{r.source === 'delegation' ? tServer(r.title) : r.title}</Link>
                <div className="mental-card-details">
                  <span>{t('Owner:')}{' '}{firstName(r.owner?.name || '—')}</span>
                  <span>·</span>
                  <span>{when(r)}</span>
                </div>
              </div>

              <div className="mental-card-actions">
                <button type="button" className="mental-done-button" onClick={() => complete(r)} title={t('Mark as done')}>{t('✓ Done')}</button>
                <Link to={`/app/mental-load/${r.id}/edit`} className="mental-icon-button"
                  aria-label={t('Edit responsibility')} title={t('Edit responsibility')}>
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7">
                    <path d="M12 20H21" />
                    <path d="M16 3L21 8L8 21H3V16Z" />
                  </svg>
                </Link>
                <button type="button" className="mental-icon-button mental-delete"
                  aria-label={t('Delete responsibility')} title={t('Delete responsibility')} onClick={() => remove(r)}>
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7">
                    <path d="M3 6H21M9 6V3H15V6" />
                    <path d="M5 6L6 21H18L19 6M10 10V17M14 10V17" />
                  </svg>
                </button>
              </div>
            </div>

            <div className={`mental-related mental-color-${MENTAL_COLOR[r.category]}`}>
              {r.relatedTask ? <Link to={`/app/tasks/${r.relatedTask.id}`}>{relatedText(r)}</Link> : relatedText(r)}
            </div>
          </article>
        ))}

        {data && list.length === 0 && (
          <div className="dash-panel mental-empty">
            <h2>{t('No responsibilities here yet')}</h2>
            <p>{t('Add the planning, remembering or coordinating someone is quietly doing — or change the filter.')}</p>
            <Link to="/app/mental-load/new" className="dash-button">{t('+ Add responsibility')}</Link>
          </div>
        )}
      </section>

      {counts && list.length > 0 && (
        <p className="mental-muted">{t('Showing {shown} of {total} responsibilities', { shown: list.length, total: counts.total })}{Object.keys(counts.byOwner).length > 0 && ` · ${Object.entries(counts.byOwner).map(([n, c]) => `${firstName(n)} ${c}`).join(' / ')}`}
        </p>
      )}
      {toast}
    </>
  );
}
