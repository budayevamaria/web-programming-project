import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Plus, Search } from 'lucide-react';
import { Topbar } from '../components/Layout';
import { Empty, ErrorBox, Loader, useApi } from '../components/ui';
import { firstName, PRIORITY_LABEL, relativeDay, STATUS_LABEL } from '../lib/format';
import { TaskWorkChip } from '../components/WorkDetector';

const VIEWS = [
  ['all', 'All tasks'],
  ['mine', 'My tasks'],
  ['high', 'High priority'],
  ['week', 'This week'],
];

export default function Tasks() {
  const [params, setParams] = useSearchParams();
  const view = params.get('view') || 'all';
  const status = params.get('status') || '';
  const [q, setQ] = useState(params.get('q') || '');
  const [debounced, setDebounced] = useState(q);

  useEffect(() => {
    const t = setTimeout(() => setDebounced(q), 250);
    return () => clearTimeout(t);
  }, [q]);

  const qs = new URLSearchParams({ view, ...(status && { status }), ...(debounced && { q: debounced }) });
  const { data, error, loading } = useApi(`/tasks?${qs}`);
  const counts = data?.counts;

  const setParam = (k, v) => {
    const next = new URLSearchParams(params);
    if (v) next.set(k, v);
    else next.delete(k);
    setParams(next, { replace: true });
  };

  return (
    <>
      <Topbar crumb="Tasks" />
      <div className="row" style={{ justifyContent: 'flex-end', marginBottom: 24 }}>
        <Link to="/app/tasks/new" className="btn btn-dark" style={{ minWidth: 184 }}>
          <Plus size={16} /> Create task
        </Link>
      </div>

      <div className="stack-lg">
        <section className="card stack" style={{ gap: 14 }}>
          <div className="search" style={{ width: '100%' }}>
            <Search size={14} style={{ top: 15 }} />
            <input
              style={{ background: 'var(--bg)', height: 44, fontSize: 13 }}
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search tasks, people or rooms"
              aria-label="Search tasks"
            />
          </div>
          <div className="tabs" role="tablist">
            {VIEWS.map(([key, label]) => (
              <button
                key={key}
                role="tab"
                aria-selected={view === key}
                className={`tab ${view === key ? 'active' : ''} ${key === 'high' && view !== key ? 'soft' : ''}`}
                onClick={() => setParam('view', key === 'all' ? '' : key)}
              >
                {label}
                {counts && (key === 'all' || key === 'mine') && <span>{counts[key]}</span>}
              </button>
            ))}
          </div>
        </section>

        <section className="grid-3">
          {[
            ['todo', 'To do'],
            ['in_progress', 'In progress'],
            ['done', 'Done'],
          ].map(([k, label]) => (
            <button
              key={k}
              className="stat tone-mist"
              style={{ padding: '14px 16px', textAlign: 'left', outline: status === k ? '2px solid var(--ink)' : 'none' }}
              onClick={() => setParam('status', status === k ? '' : k)}
              aria-pressed={status === k}
            >
              <span className="small" style={{ fontWeight: 500 }}>{label}</span>
              <span style={{ fontSize: 22, fontWeight: 700 }}>{counts ? counts[k] : '–'}</span>
            </button>
          ))}
        </section>

        <ErrorBox error={error} />
        <section className="task-table">
          <div className="task-head">
            <span>Task</span>
            <span>Assignee</span>
            <span>Due</span>
            <span>Status</span>
          </div>
          {loading && !data && <Loader />}
          {data?.tasks.length === 0 && (
            <Empty>
              {debounced || status || view !== 'all' ? 'No tasks match this view.' : 'No tasks yet — create the first one.'}
            </Empty>
          )}
          {data?.tasks.map((t) => (
            <Link key={t.id} to={`/app/tasks/${t.id}`} className={`task-row ${t.status}`}>
              <div>
                <div className="t">{t.title}</div>
                <div className="p row" style={{ gap: 8 }}>{PRIORITY_LABEL[t.priority]}<TaskWorkChip work={t.work} /></div>
              </div>
              <span className="who">{firstName(t.assignee?.name || '—')}</span>
              <span className="due">{relativeDay(t.status === 'done' ? t.completedAt || t.dueAt : t.dueAt, true)}</span>
              <span className="st">{STATUS_LABEL[t.status]}</span>
            </Link>
          ))}
        </section>
        {counts && data.tasks.length > 0 && (
          <p className="small muted">
            Showing {data.tasks.length} of {counts.all} tasks · {counts.completedLast7Days} completed in the last 7 days
          </p>
        )}
      </div>
    </>
  );
}
