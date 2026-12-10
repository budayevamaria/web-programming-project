import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Topbar } from '../components/Layout';
import { AssigneeChip, ErrorBox, EveryoneIcon, Loader, memberOptions, useApi } from '../components/ui';
import Select from '../components/Select';
import { del, patch } from '../lib/api';
import { useRememberedParams } from '../lib/prefs';
import { canProgress, PRIORITY_LABEL, progressLockText, relativeDay, STATUS_LABEL, taskColor } from '../lib/format';
import { useAuth } from '../lib/auth';
import { TaskWorkChip, WORK, WORK_KEYS } from '../components/WorkDetector';
import StatusSelect from '../components/StatusSelect';
import { t as tr } from '../lib/i18n';
import '../styles/tasks.css';

// Everyone starts with their own chores (and the ones for everyone); the rest of the family is one click away
const DEFAULT_VIEW = 'mine';
const VIEWS = [
  ['mine', 'My tasks'],
  ['all', 'All tasks'],
  ['high', 'High priority'],
  ['week', 'This week'],
];
const STATUSES = ['todo', 'in_progress', 'done'];
// The drop-down filters (backend: services/taskFilter.js); they live in the address bar, so a filtered list can be shared
const FILTERS = ['assignee', 'priority', 'work', 'due'];
const DUE = [
  ['overdue', 'Overdue'],
  ['today', 'Due today'],
  ['next7', 'Next 7 days'],
  ['later', 'Later'],
  ['repeating', 'Repeating'],
];

export default function Tasks() {
  // The view and status you picked last time come back when you open Tasks again
  const restoring = useRememberedParams('tasks', ['view', 'status']);
  const [params, setParams] = useSearchParams();
  const view = params.get('view') || DEFAULT_VIEW;
  const status = params.get('status') || '';
  const filters = Object.fromEntries(FILTERS.map((k) => [k, params.get(k) || '']));
  const [q, setQ] = useState(params.get('q') || '');
  const [debounced, setDebounced] = useState(q);
  const [actionError, setActionError] = useState(null);

  useEffect(() => {
    const t = setTimeout(() => setDebounced(q), 250);
    return () => clearTimeout(t);
  }, [q]);

  const qs = new URLSearchParams({
    view,
    ...(status && { status }),
    ...Object.fromEntries(Object.entries(filters).filter(([, v]) => v)),
    ...(debounced && { q: debounced }),
  });
  const { data, error, loading, reload } = useApi(restoring ? null : `/tasks?${qs}`);
  const { user, family } = useAuth();
  const members = family?.members || [];
  const counts = data?.counts;
  const filtering = Boolean(debounced || status || view !== DEFAULT_VIEW || FILTERS.some((k) => filters[k]));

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

  // Someone else's chores aren't in "My tasks": picking another person shows the whole family's list
  function chooseAssignee(v) {
    const next = new URLSearchParams(params);
    if (v) next.set('assignee', v);
    else next.delete('assignee');
    if (v && v !== user?.id && v !== 'everyone' && view === 'mine') next.set('view', 'all');
    setParams(next, { replace: true });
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
              onClick={() => setParam('view', key === DEFAULT_VIEW ? '' : key)}>
              {tr(label)}
              {counts && (key === 'all' || key === 'mine') ? ` ${counts[key]}` : ''}
            </button>
          ))}
        </div>

        <div className="tasks-dropdowns">
          <Select variant="round" size="sm" className={filters.assignee ? 'tasks-dropdown-on' : ''} label={tr('Person')} value={filters.assignee} onChange={chooseAssignee}
            options={[
              { value: '', label: tr('Anyone') },
              { value: 'everyone', label: tr('For everyone'), icon: <EveryoneIcon /> },
              ...memberOptions(members),
            ]} />
          <Select variant="round" size="sm" className={filters.priority ? 'tasks-dropdown-on' : ''} label={tr('Priority')} value={filters.priority} onChange={(v) => setParam('priority', v)}
            options={[{ value: '', label: tr('Any priority') }, ...['high', 'medium', 'low'].map((p) => ({ value: p, label: PRIORITY_LABEL[p] }))]} />
          <Select variant="round" size="sm" className={filters.work ? 'tasks-dropdown-on' : ''} label={tr('Kind of work')} value={filters.work} onChange={(v) => setParam('work', v)}
            options={[
              { value: '', label: tr('Any kind of work') },
              ...WORK_KEYS.map((k) => ({ value: k, label: WORK[k].label, icon: <i className="hs-select-dot" style={{ background: WORK[k].color }} /> })),
            ]} />
          <Select variant="round" size="sm" className={filters.due ? 'tasks-dropdown-on' : ''} label={tr('Due')} value={filters.due} onChange={(v) => setParam('due', v)}
            options={[{ value: '', label: tr('Any time') }, ...DUE.map(([value, label]) => ({ value, label: tr(label) }))]} />
          {filtering && (
            <button type="button" className="tasks-clear" onClick={clearFilters}>{tr('Clear filters')}</button>
          )}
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
            {!filtering && counts?.all > 0 ? (
              // Nothing for you, but the family has chores
              <>
                <h2>{tr('Nothing on your list right now')}</h2>
                <p>{tr('There are no chores for you or for everyone. See what the rest of the family is doing.')}</p>
                <button type="button" className="dash-button" onClick={() => setParam('view', 'all')}>{tr('See all tasks')}</button>
              </>
            ) : (
              <>
                <h2>{filtering ? tr('No tasks found') : tr('No tasks yet')}</h2>
                <p>{filtering ? tr('Try changing the search or create a new task.') : tr('Create the first one.')}</p>
                {filtering && (
                  <button type="button" className="dash-button" onClick={clearFilters}>{tr('Clear filters')}</button>
                )}
              </>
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
