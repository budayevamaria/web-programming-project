import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Topbar } from '../components/Layout';
import { AssigneeChip, ErrorBox, Loader, useApi } from '../components/ui';
import { del, patch } from '../lib/api';
import { useRememberedParams } from '../lib/prefs';
import { canProgress, PRIORITY_LABEL, progressLockText, relativeDay, STATUS_LABEL, taskColor } from '../lib/format';
import { useAuth } from '../lib/auth';
import { TaskWorkChip } from '../components/WorkDetector';
import StatusSelect from '../components/StatusSelect';
import { t as tr } from '../lib/i18n';
import '../styles/tasks.css';

const VIEWS = [
  ['all', 'All tasks'],
  ['mine', 'My tasks'],
  ['high', 'High priority'],
  ['week', 'This week'],
];
const STATUSES = ['todo', 'in_progress', 'done'];

export default function Tasks() {
  // The view and status you picked last time come back when you open Tasks again
  const restoring = useRememberedParams('tasks', ['view', 'status']);
  const [params, setParams] = useSearchParams();
  const view = params.get('view') || 'all';
  const status = params.get('status') || '';
  const [q, setQ] = useState(params.get('q') || '');
  const [debounced, setDebounced] = useState(q);
  const [actionError, setActionError] = useState(null);

  useEffect(() => {
    const t = setTimeout(() => setDebounced(q), 250);
    return () => clearTimeout(t);
  }, [q]);

  const qs = new URLSearchParams({ view, ...(status && { status }), ...(debounced && { q: debounced }) });
  const { data, error, loading, reload } = useApi(restoring ? null : `/tasks?${qs}`);
  const { user } = useAuth();
  const counts = data?.counts;

  const setParam = (k, v) => {
    const next = new URLSearchParams(params);
    if (v) next.set(k, v);
    else next.delete(k);
    setParams(next, { replace: true });
  };

  async function changeStatus(task, next) {
    setActionError(null);
    try {
      await patch(`/tasks/${task.id}`, { status: next });
      reload();
    } catch (err) {
      setActionError(err);
    }
  }

  async function deleteTask(task) {
    if (!window.confirm(tr('Delete “{title}”?', { title: task.title }))) return;
    setActionError(null);
    try {
      await del(`/tasks/${task.id}`);
      reload();
    } catch (err) {
      setActionError(err);
    }
  }

  const clearFilters = () => {
    setQ('');
    setParams(new URLSearchParams(), { replace: true });
  };

  return (
    <>
      <Topbar crumb="Tasks" />

      <div className="tasks-toolbar">
        <h1>{tr('Tasks')}</h1>
        <Link to="/app/tasks/new" className="dash-button">{tr('+ Create task')}</Link>
      </div>

      {/* SEARCH AND FILTERS */}
      <section className="tasks-filter-panel">
        <div className="tasks-search">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
            <circle cx="10" cy="10" r="6" />
            <path d="M15 15L21 21" />
          </svg>
          <input type="search" aria-label={tr('Search tasks')} placeholder={tr('Search tasks, people or rooms')}
            value={q} onChange={(e) => setQ(e.target.value)} />
        </div>

        <div className="tasks-filters">
          {VIEWS.map(([key, label]) => (
            <button key={key} type="button" aria-pressed={view === key}
              className={`tasks-filter ${view === key ? 'active' : ''}`}
              onClick={() => setParam('view', key === 'all' ? '' : key)}>
              {tr(label)}
              {counts && (key === 'all' || key === 'mine') ? ` ${counts[key]}` : ''}
            </button>
          ))}
        </div>
      </section>

      {/* TASK COUNTERS (click to filter by status) */}
      <section className="tasks-stats">
        {STATUSES.map((k) => (
          <button key={k} type="button" className={`tasks-stat ${status === k ? 'active' : ''}`}
            aria-pressed={status === k} onClick={() => setParam('status', status === k ? '' : k)}>
            <span>{STATUS_LABEL[k]}</span>
            <strong>{counts ? counts[k] : '–'}</strong>
          </button>
        ))}
      </section>

      <ErrorBox error={error || actionError} />

      {/* TASK TABLE */}
      <section className="tasks-table">
        <div className="tasks-table-heading">
          <span>{tr('Task')}</span>
          <span>{tr('Assignee')}</span>
          <span>{tr('Due')}</span>
          <span>{tr('Status')}</span>
          <span>{tr('Actions')}</span>
        </div>

        {loading && !data && <Loader />}

        {data?.tasks.map((t) => (
          <article key={t.id}
            className={`tasks-row ${t.status === 'done' ? 'tasks-row-done' : t.priority === 'high' ? 'tasks-row-high' : ''}`}
            style={{ background: taskColor(t) }}>
            <Link to={`/app/tasks/${t.id}`} className="tasks-title">
              <strong>{t.title}</strong>
              <span className="tasks-title-meta">{PRIORITY_LABEL[t.priority]} <TaskWorkChip work={t.work} /></span>
            </Link>

            <span className="tasks-assignee"><AssigneeChip person={t.assignee} /></span>

            <span className="tasks-due">
              {relativeDay(t.status === 'done' ? t.completedAt || t.dueAt : t.dueAt, true)}
            </span>

            <StatusSelect value={t.status} label={tr('Status of {title}', { title: t.title })} onChange={(next) => changeStatus(t, next)}
              locked={!canProgress(t, user)} lockedTitle={progressLockText(t)} />

            <div className="tasks-row-actions">
              <Link to={`/app/tasks/${t.id}/edit`} className="tasks-action" title={tr('Edit task')} aria-label={tr('Edit task')}>
                <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7">
                  <path d="M12 20H21" />
                  <path d="M16 3L21 8L8 21H3V16Z" />
                </svg>
              </Link>
              <button type="button" className="tasks-action tasks-delete" title={tr('Delete task')} aria-label={tr('Delete task')}
                onClick={() => deleteTask(t)}>
                <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7">
                  <path d="M3 6H21M9 6V3H15V6" />
                  <path d="M5 6L6 21H18L19 6M10 10V17M14 10V17" />
                </svg>
              </button>
            </div>
          </article>
        ))}

        {data?.tasks.length === 0 && (
          <div className="tasks-empty">
            <h2>{debounced || status || view !== 'all' ? tr('No tasks found') : tr('No tasks yet')}</h2>
            <p>{debounced || status || view !== 'all' ? tr('Try changing the search or create a new task.') : tr('Create the first one.')}</p>
            {(debounced || status || view !== 'all') && (
              <button type="button" className="dash-button" onClick={clearFilters}>{tr('Clear filters')}</button>
            )}
          </div>
        )}
      </section>

      {counts && data.tasks.length > 0 && (
        <p className="tasks-footer">{tr('Showing {length} of {all} tasks · {completedLast7Days} completed in the last 7 days', { length: data.tasks.length, all: counts.all, completedLast7Days: counts.completedLast7Days })}</p>
      )}
    </>
  );
}
