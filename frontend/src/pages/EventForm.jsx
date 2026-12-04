import { useEffect, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Trash2 } from 'lucide-react';
import { Topbar } from '../components/Layout';
import { ErrorBox, Field, Loader } from '../components/ui';
import { useAuth } from '../lib/auth';
import { del, get, patch, post } from '../lib/api';
import { EVENT_KIND, firstName, joinNames, REMINDERS, reminderLabel, time, toDateInput } from '../lib/format';

const pad = (n) => String(n).padStart(2, '0');
const hm = (d) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;

export default function EventForm() {
  const { id } = useParams();
  const editing = Boolean(id);
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { family } = useAuth();
  const members = family?.members || [];
  const [form, setForm] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (editing) {
      get(`/events/${id}`)
        .then(({ event: e }) =>
          setForm({
            title: e.title,
            description: e.description,
            date: toDateInput(e.start),
            startTime: hm(new Date(e.start)),
            endTime: hm(new Date(e.end)),
            location: e.location,
            participants: e.participants.map((p) => p.id),
            category: e.category,
            reminderMinutes: e.reminderMinutes,
            notifyParticipants: e.notifyParticipants,
          })
        )
        .catch(setError);
    } else {
      setForm({
        title: '',
        description: '',
        date: params.get('date') || toDateInput(new Date()),
        startTime: '18:30',
        endTime: '20:00',
        location: '',
        participants: members.map((m) => m.id),
        category: 'family',
        reminderMinutes: 30,
        notifyParticipants: true,
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editing, id]);

  if (!form) return (<><Topbar crumb="Calendar" /><ErrorBox error={error} />{!error && <Loader />}</>);

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }));
  const toggle = (mid) =>
    setForm((f) => ({ ...f, participants: f.participants.includes(mid) ? f.participants.filter((x) => x !== mid) : [...f.participants, mid] }));

  const start = new Date(`${form.date}T${form.startTime || '00:00'}`);
  const end = new Date(`${form.date}T${form.endTime || '00:00'}`);
  const names = members.filter((m) => form.participants.includes(m.id)).map((m) => firstName(m.name));

  async function submit(e) {
    e.preventDefault();
    if (end <= start) return setError(new Error('End time must be after the start.'));
    setBusy(true);
    setError(null);
    const body = {
      title: form.title,
      description: form.description,
      start: start.toISOString(),
      end: end.toISOString(),
      location: form.location,
      participants: form.participants,
      category: form.category,
      reminderMinutes: form.reminderMinutes === '' || form.reminderMinutes == null ? null : Number(form.reminderMinutes),
      notifyParticipants: form.notifyParticipants,
    };
    try {
      if (editing) await patch(`/events/${id}`, body);
      else await post('/events', body);
      navigate(`/app/calendar?view=day&date=${form.date}`, { replace: true });
    } catch (err) {
      setError(err);
      setBusy(false);
    }
    return undefined;
  }

  async function remove() {
    if (!window.confirm('Delete this event?')) return;
    await del(`/events/${id}`);
    navigate('/app/calendar', { replace: true });
  }

  return (
    <>
      <Topbar crumb="Calendar" />
      <div className="split">
        <form className="card form" onSubmit={submit} style={{ padding: 32 }}>
          <ErrorBox error={error} />
          <Field label="Event title *">
            <input className="input" required maxLength={120} value={form.title} onChange={set('title')} placeholder="Family dinner" autoFocus={!editing} />
          </Field>
          <Field label="Description">
            <input className="input" maxLength={1000} value={form.description} onChange={set('description')} placeholder="An evening to catch up, cook and eat together." />
          </Field>
          <div className="form-row">
            <Field label="Date *">
              <input className="input" type="date" required value={form.date} onChange={set('date')} />
            </Field>
            <Field label="Kind">
              <select className="select" value={form.category} onChange={set('category')}>
                {Object.entries(EVENT_KIND).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
              </select>
            </Field>
          </div>
          <div className="form-row">
            <Field label="Start time *">
              <input className="input" type="time" required value={form.startTime} onChange={set('startTime')} />
            </Field>
            <Field label="End time *">
              <input className="input" type="time" required value={form.endTime} onChange={set('endTime')} />
            </Field>
          </div>
          <Field label="Location">
            <input className="input" maxLength={120} value={form.location} onChange={set('location')} placeholder="Home · Dining room" />
          </Field>
          <div className="field">
            <span className="label">Participants</span>
            <div className="chips">
              {members.map((m) => (
                <label key={m.id} className="checkbox" style={{ fontSize: 13 }}>
                  <input type="checkbox" checked={form.participants.includes(m.id)} onChange={() => toggle(m.id)} />
                  {firstName(m.name)}
                </label>
              ))}
            </div>
          </div>
          <Field label="Reminder">
            <select className="select" value={form.reminderMinutes ?? ''} onChange={(e) => setForm((f) => ({ ...f, reminderMinutes: e.target.value === '' ? null : Number(e.target.value) }))}>
              {REMINDERS.map(([v, l]) => <option key={l} value={v ?? ''}>{l}</option>)}
            </select>
          </Field>
          <label className="checkbox">
            <input type="checkbox" checked={form.notifyParticipants} onChange={set('notifyParticipants')} />
            Notify all participants
          </label>
          <button className="btn btn-dark btn-block" disabled={busy}>{busy ? 'Saving…' : 'Save event →'}</button>
          <button type="button" className="btn btn-light btn-block" onClick={() => navigate(-1)}>Cancel</button>
          {editing && (
            <button type="button" className="btn btn-danger btn-sm" style={{ alignSelf: 'flex-start' }} onClick={remove}>
              <Trash2 size={14} /> Delete event
            </button>
          )}
        </form>

        <aside className={`card tone-${EVENT_KIND[form.category].tone} stack`} style={{ boxShadow: 'none', gap: 12 }}>
          <h2 className="h2" style={{ fontSize: 24 }}>A seat for everyone.</h2>
          <div className="h3" style={{ fontSize: 20 }}>{form.title || 'Your event'}</div>
          <div className="eyebrow" style={{ color: 'var(--ink)', fontSize: 10 }}>
            {start.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}
          </div>
          <div style={{ lineHeight: 1.5, fontSize: 14 }}>
            {form.startTime && form.endTime ? `${time(start)}–${time(end)}` : ''}
            {form.location && <><br />{form.location}</>}
            {names.length > 0 && <><br />{joinNames(names)}</>}
          </div>
          <p className="small muted">
            {form.reminderMinutes == null
              ? 'No reminder will be sent.'
              : `${form.notifyParticipants ? 'Everyone' : 'You'} will receive a reminder ${reminderLabel(form.reminderMinutes).toLowerCase()} the event.`.replace('before the event', 'before the event').replace('at the time the event', 'when the event starts')}
          </p>
        </aside>
      </div>
    </>
  );
}
