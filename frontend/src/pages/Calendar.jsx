import { useMemo } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import { Topbar } from '../components/Layout';
import { Empty, ErrorBox, Loader, useApi } from '../components/ui';
import {
  addDays, EVENT_KIND, firstName, joinNames, longDate, sameDay, stamp, startOfDay, startOfWeek, STATUS_LABEL, time, timeRange, toDateInput,
} from '../lib/format';

const DOW = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

function rangeFor(view, date) {
  if (view === 'day') return [startOfDay(date), addDays(startOfDay(date), 1)];
  if (view === 'week') {
    const s = startOfWeek(date);
    return [s, addDays(s, 7)];
  }
  const first = new Date(date.getFullYear(), date.getMonth(), 1);
  const gridStart = startOfWeek(first);
  return [gridStart, addDays(gridStart, 42)];
}

function participantsText(e, memberCount) {
  const names = e.participants.map((p) => firstName(p.name));
  const who = names.length && names.length === memberCount && memberCount > 2 ? 'Everyone' : joinNames(names) || 'Everyone';
  return e.location ? `${who} · ${e.location}` : who;
}

export default function Calendar() {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const view = params.get('view') || 'month';
  const date = useMemo(() => {
    const p = params.get('date');
    const d = p ? new Date(`${p}T12:00:00`) : new Date();
    return Number.isNaN(d.getTime()) ? new Date() : d;
  }, [params]);
  const [from, to] = rangeFor(view, date);
  const today = new Date();

  const ev = useApi(`/events?from=${from.toISOString()}&to=${to.toISOString()}`);
  const tk = useApi(`/tasks?from=${from.toISOString()}&to=${to.toISOString()}`);
  const fam = useApi('/family');
  // Stable for the minute so the request isn't re-issued on every render
  const upcomingPath = useMemo(() => {
    const now = new Date();
    now.setSeconds(0, 0);
    return `/events?from=${now.toISOString()}&to=${addDays(now, 60).toISOString()}`;
  }, []);
  const upcoming = useApi(view === 'month' ? upcomingPath : null);
  const memberCount = fam.data?.family.members.length || 0;

  const items = useMemo(() => {
    const events = (ev.data?.events || []).map((e) => ({
      key: `e${e.id}`, kind: e.category, title: e.title, start: new Date(e.start), end: new Date(e.end), meta: participantsText(e, memberCount), href: `/app/calendar/events/${e.id}/edit`,
    }));
    const tasks = (tk.data?.tasks || []).map((t) => ({
      key: `t${t.id}`, kind: 'chore', title: t.title, start: new Date(t.dueAt), end: new Date(new Date(t.dueAt).getTime() + t.durationMinutes * 60000),
      meta: `${firstName(t.assignee?.name || '')} · ${STATUS_LABEL[t.status]}`, href: `/app/tasks/${t.id}`, done: t.status === 'done',
    }));
    return [...events, ...tasks].sort((a, b) => a.start - b.start);
  }, [ev.data, tk.data, memberCount]);

  const on = (d) => items.filter((i) => sameDay(i.start, d));

  const go = (next) => {
    const p = new URLSearchParams(params);
    Object.entries(next).forEach(([k, v]) => (v ? p.set(k, v) : p.delete(k)));
    setParams(p, { replace: true });
  };
  const shift = (dir) => {
    const d = new Date(date);
    if (view === 'month') d.setMonth(d.getMonth() + dir, 1);
    else d.setDate(d.getDate() + (view === 'week' ? 7 : 1) * dir);
    go({ date: toDateInput(d) });
  };

  const title =
    view === 'day' ? longDate(date) : date.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  const loading = (ev.loading || tk.loading) && !ev.data;

  return (
    <>
      <Topbar crumb="Calendar" />
      <div className="row" style={{ justifyContent: 'flex-end', marginBottom: 20 }}>
        <Link to={`/app/calendar/events/new?date=${toDateInput(view === 'month' && !sameDay(date, today) ? date : view === 'day' ? date : today)}`}
          className="btn btn-dark" style={{ minWidth: 184 }}>
          <Plus size={16} /> Add event
        </Link>
      </div>

      <div className="row-between" style={{ marginBottom: 24, flexWrap: 'wrap' }}>
        <div className="row" style={{ gap: 6 }}>
          <button className="icon-btn" onClick={() => shift(-1)} aria-label="Previous"><ChevronLeft size={20} /></button>
          <h1 className="h2" style={{ fontSize: 28, minWidth: 0 }}>{title}</h1>
          <button className="icon-btn" onClick={() => shift(1)} aria-label="Next"><ChevronRight size={20} /></button>
          {!sameDay(date, today) && (
            <button className="btn btn-white btn-sm" onClick={() => go({ date: '' })}>Today</button>
          )}
        </div>
        <div className="segmented" role="tablist">
          {['month', 'week', 'day'].map((v) => (
            <button key={v} role="tab" aria-selected={view === v} className={view === v ? 'active' : ''} onClick={() => go({ view: v === 'month' ? '' : v })}>
              {v[0].toUpperCase() + v.slice(1)}
            </button>
          ))}
        </div>
      </div>

      <ErrorBox error={ev.error || tk.error} />
      {loading && <Loader />}

      {!loading && view === 'month' && (
        <div className="stack-lg">
          <section className="card">
            <div className="cal-grid">
              {DOW.map((d) => <div key={d} className="cal-dow">{d.toUpperCase()}</div>)}
              {Array.from({ length: 42 }, (_, i) => addDays(from, i)).map((d) => {
                const list = on(d);
                const other = d.getMonth() !== date.getMonth();
                return (
                  <button
                    key={d.toISOString()}
                    className={`cal-cell ${other ? 'other' : ''} ${sameDay(d, today) ? 'today' : ''}`}
                    onClick={() => go({ view: 'day', date: toDateInput(d) })}
                    aria-label={`${longDate(d)}, ${list.length} plans`}
                  >
                    <span className="d">{d.getDate()}</span>
                    {list.slice(0, 2).map((it) => (
                      <span key={it.key} className="ev" style={{ opacity: it.done ? 0.55 : 1 }}>
                        <i style={{ background: EVENT_KIND[it.kind].color }} />
                        <span>{it.title}</span>
                      </span>
                    ))}
                    {list.length > 2 && <span className="tiny muted">+{list.length - 2} more</span>}
                  </button>
                );
              })}
            </div>
            <div className="legend">
              {Object.values(EVENT_KIND).map((k) => (
                <span key={k.label}><i style={{ background: k.color }} />{k.label}</span>
              ))}
            </div>
          </section>

          <section className="card stack">
            <h2 className="h2">Coming up</h2>
            {upcoming.data && (upcoming.data.events || []).length === 0 && <Empty>No events planned yet. Add a family moment.</Empty>}
            {(upcoming.data?.events || []).slice(0, 5).map((e) => (
              <Link key={e.id} to={`/app/calendar/events/${e.id}/edit`} className={`moment tone-${EVENT_KIND[e.category].tone}`}>
                <span className="when">{stamp(e.start)}</span>
                <span className="what">{e.title}</span>
                <span className="who">{participantsText(e, memberCount)}</span>
              </Link>
            ))}
          </section>
        </div>
      )}

      {!loading && view === 'week' && (
        <div className="stack-lg">
          <section className="card">
            <div className="week-grid">
              {Array.from({ length: 7 }, (_, i) => addDays(from, i)).map((d, i) => {
                const list = on(d);
                return (
                  <div key={d.toISOString()} className={`week-col ${sameDay(d, today) ? 'today' : ''}`}>
                    <button style={{ textAlign: 'left' }} onClick={() => go({ view: 'day', date: toDateInput(d) })}>
                      <div className="tiny muted semibold">{DOW[i].toUpperCase()}</div>
                      <div className="num">{d.getDate()}</div>
                    </button>
                    {list.length === 0 && <div className="mini"><span>—</span><span>No plans yet</span></div>}
                    {list.map((it) => (
                      <Link key={it.key} to={it.href} className={`mini ${it.kind === 'chore' ? '' : `tone-${EVENT_KIND[it.kind].tone}`}`} style={{ opacity: it.done ? 0.6 : 1 }}>
                        <span className="muted">{time(it.start)}</span>
                        <span className="semibold" style={{ fontSize: 12 }}>{it.title}</span>
                      </Link>
                    ))}
                  </div>
                );
              })}
            </div>
          </section>
          <section className="card stack">
            <h2 className="h2">This week’s moments</h2>
            {items.filter((i) => i.key.startsWith('e')).length === 0 && <Empty>No events this week.</Empty>}
            {items.filter((i) => i.key.startsWith('e')).map((it) => (
              <Link key={it.key} to={it.href} className={`moment tone-${EVENT_KIND[it.kind].tone}`}>
                <span className="when">{stamp(it.start)}</span>
                <span className="what">{it.title}</span>
                <span className="who">{it.meta}</span>
              </Link>
            ))}
          </section>
        </div>
      )}

      {!loading && view === 'day' && (
        <section className="card stack">
          <h2 className="h2">{sameDay(date, today) ? 'Today, at your pace.' : 'Plans for the day.'}</h2>
          {on(date).length === 0 && <Empty>Nothing planned for this day.</Empty>}
          {on(date).map((it, i) => (
            <Link key={it.key} to={it.href} className={`moment tone-${it.kind === 'chore' ? ['olive', 'mist', 'sand'][i % 3] : EVENT_KIND[it.kind].tone}`} style={{ opacity: it.done ? 0.65 : 1 }}>
              <span className="when">{timeRange(it.start, it.end)}</span>
              <span className="what">{it.title}</span>
              <span className="who">{it.meta}</span>
            </Link>
          ))}
          <button className="btn btn-light btn-block" onClick={() => navigate(`/app/calendar/events/new?date=${toDateInput(date)}`)}>
            <Plus size={14} /> Make another plan
          </button>
        </section>
      )}
    </>
  );
}
