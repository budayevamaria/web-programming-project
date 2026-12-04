import { Link, useSearchParams } from 'react-router-dom';
import { Check, Plus, ScanSearch } from 'lucide-react';
import { Topbar } from '../components/Layout';
import { Empty, ErrorBox, Loader, useApi, useToast } from '../components/ui';
import { patch } from '../lib/api';
import { useAuth } from '../lib/auth';
import { firstName, MENTAL, MENTAL_KEYS, relativeDay, REPEAT_LABEL } from '../lib/format';

function when(r) {
  if (r.repeat !== 'none' && r.deadline) {
    const day = new Date(r.deadline).toLocaleDateString('en-US', { weekday: 'long' });
    return r.repeat === 'weekly' ? `Every ${day}` : REPEAT_LABEL[r.repeat];
  }
  if (r.repeat !== 'none') return REPEAT_LABEL[r.repeat];
  if (r.deadline) {
    const rel = relativeDay(r.deadline, false);
    const date = new Date(r.deadline).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
    return ['Today', 'Tomorrow'].includes(rel) ? `${rel}, ${date.split(', ')[1]}` : date;
  }
  return 'Ongoing';
}

export default function MentalLoad() {
  const [params, setParams] = useSearchParams();
  const { family } = useAuth();
  const category = params.get('category') || '';
  const owner = params.get('owner') || '';
  const qs = new URLSearchParams({ ...(category && { category }), ...(owner && { owner }) });
  const { data, error, loading, reload } = useApi(`/responsibilities?${qs}`);
  const [toast, showToast] = useToast();
  const ownerName = owner && family?.members.find((m) => m.id === owner)?.name;

  const setParam = (k, v) => {
    const p = new URLSearchParams(params);
    if (v) p.set(k, v);
    else p.delete(k);
    setParams(p, { replace: true });
  };

  async function complete(r) {
    try {
      await patch(`/responsibilities/${r.id}`, { status: 'done' });
      showToast(r.repeat !== 'none' ? 'Done for now — rolled forward to next time.' : 'Wrapped up. Thank you for carrying it.');
      reload();
    } catch (err) {
      showToast(err.message);
    }
  }

  const counts = data?.counts;
  return (
    <>
      <Topbar crumb="Mental load" />
      <div className="row" style={{ justifyContent: 'flex-end', marginBottom: 24, gap: 10, flexWrap: 'wrap' }}>
        <Link to="/app/analyzer" className="btn btn-white" title="Find the mental load hidden in your to-do list">
          <ScanSearch size={16} /> Task analyzer
        </Link>
        <Link to="/app/mental-load/new" className="btn btn-dark" style={{ minWidth: 210 }}>
          <Plus size={16} /> Add responsibility
        </Link>
      </div>

      <div className="stack-lg">
        <section className="card stack-sm" style={{ padding: 28 }}>
          <h1 className="h2" style={{ fontSize: 28 }}>It’s more than getting things done.</h1>
          <p className="muted" style={{ maxWidth: 760, lineHeight: 1.5 }}>
            Planning meals isn’t the same as cooking dinner. Remembering appointments isn’t the same as driving there.
            Make the thinking visible, then decide who owns it.
          </p>
        </section>

        <section className="grid-4">
          {MENTAL_KEYS.map((k) => (
            <button key={k} className={`cat-tile tone-${MENTAL[k].tone}`} style={{ textAlign: 'left', outline: category === k ? '2px solid var(--ink)' : 'none' }}
              onClick={() => setParam('category', category === k ? '' : k)} aria-pressed={category === k}>
              <span className="n">{counts ? counts.byCategory[k] : '–'}</span>
              <span className="h4">{MENTAL[k].label}</span>
              <span className="tiny muted">{MENTAL[k].blurb}</span>
            </button>
          ))}
        </section>

        <section className="stack">
          <div className="row-between">
            <h2 className="h2">
              {ownerName ? `${firstName(ownerName)}’s responsibilities` : 'Shared responsibilities'}
              {category && <span className="muted"> · {MENTAL[category].label}</span>}
            </h2>
            <div className="row">
              {(owner || category) && <button className="btn btn-white btn-sm" onClick={() => setParams({}, { replace: true })}>Show all</button>}
              <Link to="/app/analytics" className="btn btn-white btn-sm">View balance →</Link>
            </div>
          </div>
          <ErrorBox error={error} />
          {loading && !data && <Loader />}
          {data?.responsibilities.length === 0 && (
            <Empty>No responsibilities here yet. Add the planning, remembering or coordinating someone is quietly doing.</Empty>
          )}
          {data?.responsibilities.map((r) => (
            <article key={r.id} className="resp">
              <Link to={`/app/mental-load/${r.id}/edit`} className="stack-sm" style={{ gap: 6 }}>
                <span className="eyebrow" style={{ color: 'var(--ink)', fontSize: 10 }}>{MENTAL[r.category].label}</span>
                <span className="h4" style={{ fontSize: 18 }}>{r.title}</span>
                <span className="small muted" style={{ whiteSpace: 'pre' }}>
                  {`Owner: ${firstName(r.owner?.name || '—')}   ·   ${when(r)}`}
                </span>
              </Link>
              <div className="row" style={{ flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                <span className="pill" style={{ background: r.relatedTask ? 'var(--mist)' : 'var(--bg)' }}>
                  {r.relatedTask
                    ? `Related chore: ${r.relatedTask.title}${r.relatedTask.assignee && r.relatedTask.assignee.id !== r.owner?.id ? ' · Separate assignment' : ''}`
                    : 'No linked chore'}
                </span>
                <button className="btn btn-olive btn-sm" onClick={() => complete(r)} title="Mark as done">
                  <Check size={14} /> Done
                </button>
              </div>
            </article>
          ))}
          {counts && data.responsibilities.length > 0 && (
            <p className="small muted">
              Showing {data.responsibilities.length} of {counts.total} responsibilities
              {Object.keys(counts.byOwner).length > 0 && ` · ${Object.entries(counts.byOwner).map(([n, c]) => `${n} ${c}`).join(' / ')}`}
            </p>
          )}
        </section>
      </div>
      {toast}
    </>
  );
}
