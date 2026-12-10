import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useRememberedParams } from '../lib/prefs';
import { Topbar } from '../components/Layout';
import { ErrorBox, EveryoneIcon, Loader, memberOptions, useApi } from '../components/ui';
import Select, { Dot } from '../components/Select';
import DatePicker from '../components/DatePicker';
import TimePicker from '../components/TimePicker';
import { post } from '../lib/api';
import { useAuth } from '../lib/auth';
import {
  addDays, assigneeLabel, EVENT_COLOR, EVENT_KIND, EVERYONE_COLOR, firstName, taskColor, joinNames, sameDay, startOfDay, startOfWeek, STATUS_LABEL, time, toDateInput,
} from '../lib/format';
import { t as tr, locale, dayFirstLocale } from '../lib/i18n';
import '../styles/calendar.css';

const WEEKDAYS = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'];
const VIEWS = ['month', 'week', 'day'];

function rangeFor(view, date) {
  if (view === 'day') return [startOfDay(date), addDays(startOfDay(date), 1)];
  if (view === 'week') {
    const s = startOfWeek(date);
    return [s, addDays(s, 7)];
  }
  const gridStart = startOfWeek(new Date(date.getFullYear(), date.getMonth(), 1));
  return [gridStart, addDays(gridStart, 42)];
}

function participantsText(e, memberCount) {
  const names = e.participants.map((p) => firstName(p.name));
  if (names.length && names.length === memberCount && memberCount > 2) return tr('Everyone');
  return joinNames(names) || tr('Everyone');
}

/** "16 NOV · 18:30" */
const stampOf = (d) =>
  `${d.toLocaleDateString(dayFirstLocale(), { day: 'numeric', month: 'short' })} · ${time(d)}`.toUpperCase();

function emptyQuick(date) {
  return { title: '', date: toDateInput(date), time: '09:00', category: 'family', location: '', who: 'everyone' };
}

export default function Calendar() {
  const { family } = useAuth();
  const members = family?.members || [];
  // Month / week / day: the last one you used (the date always starts at today)
  const restoring = useRememberedParams('calendar', ['view']);
  const [params, setParams] = useSearchParams();
  const view = VIEWS.includes(params.get('view')) ? params.get('view') : 'month';
  const date = useMemo(() => {
    const p = params.get('date');
    const d = p ? new Date(`${p}T12:00:00`) : new Date();
    return Number.isNaN(d.getTime()) ? new Date() : d;
  }, [params]);
  const [from, to] = rangeFor(view, date);
  const today = new Date();

  const ev = useApi(restoring ? null : `/events?from=${from.toISOString()}&to=${to.toISOString()}`);
  const tk = useApi(restoring ? null : `/tasks?from=${from.toISOString()}&to=${to.toISOString()}`);
  // Coming up: the next two weeks (stable for the minute so it isn't re-fetched on every render)
  const [upFrom, upTo] = useMemo(() => {
    const now = new Date();
    now.setSeconds(0, 0);
    return [now.toISOString(), addDays(now, 14).toISOString()];
  }, []);
  const upEv = useApi(`/events?from=${upFrom}&to=${upTo}`);
  const upTk = useApi(`/tasks?from=${upFrom}&to=${upTo}`);

  const [quick, setQuick] = useState(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState(null);

  const toItems = (events = [], tasks = []) =>
    [
      ...events.map((e) => ({
        key: `e${e.id}`, color: EVENT_COLOR[e.category], title: e.title, start: new Date(e.start),
        meta: [participantsText(e, members.length), e.location].filter(Boolean).join(' · '),
        href: `/app/calendar/events/${e.id}/edit`,
      })),
      ...tasks.map((t) => ({
        key: `t${t.id}`, task: true, bg: taskColor(t), title: t.title, start: new Date(t.dueAt),
        meta: `${assigneeLabel(t)} · ${STATUS_LABEL[t.status]}`, href: `/app/tasks/${t.id}`, done: t.status === 'done',
      })),
    ].sort((a, b) => a.start - b.start);

  const items = useMemo(() => toItems(ev.data?.events, tk.data?.tasks),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [ev.data, tk.data, members.length]);
  const upcoming = useMemo(() => toItems(upEv.data?.events, upTk.data?.tasks).filter((i) => !i.done).slice(0, 8),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [upEv.data, upTk.data, members.length]);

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

  let days = [];
  if (view === 'month') days = Array.from({ length: 42 }, (_, i) => addDays(from, i));
  if (view === 'week') days = Array.from({ length: 7 }, (_, i) => addDays(from, i));
  if (view === 'day') days = [date];

  let title = date.toLocaleDateString(locale(), { month: 'long', year: 'numeric' });
  if (view === 'week') {
    title = `${from.toLocaleDateString(dayFirstLocale(), { day: 'numeric', month: 'short' })} – ${addDays(from, 6).toLocaleDateString(dayFirstLocale(), { day: 'numeric', month: 'short', year: 'numeric' })}`;
  }
  if (view === 'day') {
    title = date.toLocaleDateString(locale(), { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
  }
  title = title.replace(/ г\.$/, '');
  title = title[0].toUpperCase() + title.slice(1);

  function openQuick(d = date) {
    setSaveError(null);
    setQuick(emptyQuick(d));
  }

  async function saveQuick(e) {
    e.preventDefault();
    setSaving(true);
    setSaveError(null);
    const start = new Date(`${quick.date}T${quick.time}`);
    try {
      await post('/events', {
        title: quick.title,
        start: start.toISOString(),
        end: new Date(start.getTime() + 60 * 60000).toISOString(),
        category: quick.category,
        location: quick.location,
        participants: quick.who === 'everyone' ? members.map((m) => m.id) : [quick.who],
        reminderMinutes: 60,
      });
      setQuick(null);
      go({ date: quick.date });
      ev.reload();
      upEv.reload();
    } catch (err) {
      setSaveError(err);
    } finally {
      setSaving(false);
    }
  }

  const renderItem = (it) => (
    <Link key={it.key} to={it.href} className={`cal-event-card ${it.task ? 'cal-task' : `cal-color-${it.color}`}`}
      style={{ opacity: it.done ? 0.6 : 1, background: it.bg }}>
      <span className="cal-event-date">{stampOf(it.start)}</span>
      <strong>{it.task && '✓ '}{it.title}</strong>
      <span className="cal-event-details">{it.meta}</span>
    </Link>
  );

  const loading = (ev.loading || tk.loading) && !ev.data;
  const selected = on(date);

  return (
    <>
      <Topbar crumb="Calendar" />

      <div className="cal-toolbar">
        <button type="button" className="dash-button" onClick={() => openQuick()}>{tr('+ Add event')}</button>
      </div>

      {/* MONTH AND VIEW SWITCHER */}
      <section className="cal-heading">
        <div className="cal-navigation">
          <h1>{title}</h1>
          <div className="cal-navigation-buttons">
            <button type="button" aria-label={tr('Previous period')} onClick={() => shift(-1)}>‹</button>
            <button type="button" aria-label={tr('Next period')} onClick={() => shift(1)}>›</button>
            <button type="button" className="cal-today-button" onClick={() => go({ date: '' })}>{tr('Today')}</button>
          </div>
        </div>
        <div className="cal-view-switch">
          {VIEWS.map((v) => (
            <button key={v} type="button" aria-pressed={view === v} className={view === v ? 'active' : ''}
              onClick={() => go({ view: v === 'month' ? '' : v })}>
              {tr(v[0].toUpperCase() + v.slice(1))}
            </button>
          ))}
        </div>
      </section>

      <ErrorBox error={ev.error || tk.error} />

      {/* CALENDAR */}
      <section className="cal-panel">
        {loading ? <Loader /> : (
          <div className={`cal-scroll ${view}`}>
            {view !== 'day' && (
              <div className="cal-weekdays">
                {WEEKDAYS.map((d) => <span key={d}>{tr(d)}</span>)}
              </div>
            )}
            <div className={`cal-grid cal-grid-${view}`}>
              {days.map((d) => {
                const list = on(d);
                const max = view === 'month' ? 2 : 20;
                return (
                  <button key={d.toISOString()} type="button"
                    aria-pressed={sameDay(d, date)} aria-label={tr('{date}, plans: {n}', { date: d.toLocaleDateString(locale(), { weekday: 'long', day: 'numeric', month: 'long' }), n: list.length })}
                    onClick={() => go({ date: toDateInput(d) })}
                    onDoubleClick={() => openQuick(d)}
                    className={[
                      'cal-cell',
                      sameDay(d, today) ? 'cal-current' : '',
                      sameDay(d, date) ? 'cal-selected' : '',
                      view === 'month' && d.getMonth() !== date.getMonth() ? 'cal-outside' : '',
                    ].join(' ')}>
                    <span className="cal-number">{d.getDate()}</span>
                    {list.slice(0, max).map((it) => (
                      <span key={it.key} className={`cal-cell-event ${it.task ? 'cal-task' : `cal-color-${it.color}`}`}
                        style={{ opacity: it.done ? 0.6 : 1, background: it.bg }}>
                        {it.task && '✓ '}
                        {view !== 'month' && `${time(it.start)} · `}
                        {it.title}
                      </span>
                    ))}
                    {list.length > max && <span className="cal-more">{tr('+{n} more', { n: list.length - max })}</span>}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div className="cal-legend">
          {Object.entries(EVENT_KIND).map(([k, v]) => (
            <span key={k}><i className={`cal-color-${EVENT_COLOR[k]}`} />{v.label}</span>
          ))}
          <span className="cal-legend-tasks">{tr('✓ Tasks, in each person’s colour:')}</span>
          {members.map((m) => (
            <span key={m.id}><i style={{ background: m.avatarColor }} />{firstName(m.name)}</span>
          ))}
          <span><i style={{ background: EVERYONE_COLOR }} />{tr('Everyone')}</span>
        </div>
      </section>

      {/* SELECTED DAY */}
      <section className="cal-panel cal-event-list">
        <div className="cal-section-heading">
          <h2>{(() => { const s = date.toLocaleDateString(locale(), { weekday: 'long', month: 'long', day: 'numeric' }); return s[0].toUpperCase() + s.slice(1); })()}</h2>
          <button type="button" className="cal-small-button" onClick={() => openQuick(date)}>{tr('+ Add event')}</button>
        </div>
        {selected.length > 0 ? selected.map(renderItem) : <div className="cal-empty">{tr('No events planned for this day.')}</div>}
      </section>

      {/* COMING UP */}
      <section className="cal-panel cal-event-list">
        <h2>{tr('Coming up')}</h2>
        {upcoming.length > 0 ? upcoming.map(renderItem) : <div className="cal-empty">{tr('No upcoming events.')}</div>}
      </section>

      {/* QUICK ADD EVENT */}
      {quick && (
        <div className="quick-event-overlay" onClick={() => setQuick(null)}
          onKeyDown={(e) => e.key === 'Escape' && setQuick(null)}>
          <form className="quick-event-modal" role="dialog" aria-modal="true" aria-labelledby="quick-event-title"
            onSubmit={saveQuick} onClick={(e) => e.stopPropagation()}>
            <div className="quick-event-header">
              <h2 id="quick-event-title">{tr('New event')}</h2>
              <button type="button" className="quick-event-close" aria-label={tr('Close')} onClick={() => setQuick(null)}>×</button>
            </div>

            <input className="quick-event-title" aria-label={tr('Event title')} placeholder={tr('Add title')} autoFocus required maxLength={120}
              value={quick.title} onChange={(e) => setQuick({ ...quick, title: e.target.value })} />

            <div className="quick-event-field">
              <label htmlFor="quick-date">{tr('Date')}</label>
              <DatePicker id="quick-date" size="sm" required value={quick.date} onChange={(d) => setQuick((q) => ({ ...q, date: d }))} />
            </div>

            <div className="quick-event-field">
              <label htmlFor="quick-time">{tr('Time')}</label>
              <TimePicker id="quick-time" size="sm" value={quick.time} onChange={(v) => setQuick((q) => ({ ...q, time: v }))} />
            </div>

            <div className="quick-event-field">
              <label htmlFor="quick-category">{tr('Category')}</label>
              <Select id="quick-category" size="sm" value={quick.category} onChange={(v) => setQuick((q) => ({ ...q, category: v }))}
                options={[
                  { value: 'family', label: tr('Family moment'), icon: <Dot className={`cal-color-${EVENT_COLOR.family}`} /> },
                  { value: 'appointment', label: tr('Appointment'), icon: <Dot className={`cal-color-${EVENT_COLOR.appointment}`} /> },
                  { value: 'chore', label: tr('Chore'), icon: <Dot className={`cal-color-${EVENT_COLOR.chore}`} /> },
                ]} />
            </div>

            <div className="quick-event-field">
              <label htmlFor="quick-location">{tr('Location')}</label>
              <input id="quick-location" placeholder={tr('Add location')} maxLength={120} value={quick.location}
                onChange={(e) => setQuick({ ...quick, location: e.target.value })} />
            </div>

            <div className="quick-event-field">
              <label htmlFor="quick-participants">{tr('Participants')}</label>
              <Select id="quick-participants" size="sm" value={quick.who} onChange={(v) => setQuick((q) => ({ ...q, who: v }))}
                options={[{ value: 'everyone', label: tr('Everyone'), icon: <EveryoneIcon /> }, ...memberOptions(members)]} />
            </div>

            {saveError && <p className="event-error" role="alert">{saveError.message}</p>}

            <Link className="quick-event-more" to={`/app/calendar/events/new?date=${quick.date}`}>{tr('More options →')}</Link>

            <div className="quick-event-actions">
              <button type="button" className="quick-event-cancel" onClick={() => setQuick(null)}>{tr('Cancel')}</button>
              <button type="submit" className="dash-button" disabled={saving || !quick.title.trim()}>
                {saving ? tr('Saving…') : tr('Save')}
              </button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}
