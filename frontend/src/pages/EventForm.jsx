import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Topbar } from '../components/Layout';
import { Avatar, ErrorBox, Loader, Switch } from '../components/ui';
import Select, { Dot } from '../components/Select';
import DatePicker from '../components/DatePicker';
import TimePicker, { addMinutes, toMinutes } from '../components/TimePicker';
import { useAuth } from '../lib/auth';
import { del, get, patch, post } from '../lib/api';
import { EVENT_COLOR, EVENT_KIND, firstName, joinNames, REMINDERS, reminderLabel, toDateInput } from '../lib/format';
import { t, locale } from '../lib/i18n';
import '../styles/event.css';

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
  const formattedDate = form.date
    ? start.toLocaleDateString(locale(), { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })
    : t('Date not selected');

  async function submit(e) {
    e.preventDefault();
    if (end <= start) return setError(new Error(t('End time must be later than start time.')));
    if (form.participants.length === 0) return setError(new Error(t('Please select at least one participant.')));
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
    if (!window.confirm(t('Delete this event?'))) return;
    try {
      await del(`/events/${id}`);
      navigate('/app/calendar', { replace: true });
    } catch (err) {
      setError(err);
    }
  }

  return (
    <>
      <Topbar crumb="Calendar" />

      <div className="event-toolbar">
        <Link to="/app/calendar" className="dash-button dash-button-white">{t('← Back to calendar')}</Link>
      </div>

      <div className="event-create-grid">
        {/* EVENT FORM */}
        <form className="event-form" onSubmit={submit}>
          <div className="event-field">
            <label htmlFor="event-title">{t('Event title *')}</label>
            <input id="event-title" placeholder={t('Enter event title')} maxLength={120} required autoFocus={!editing}
              value={form.title} onChange={set('title')} />
          </div>

          <div className="event-field">
            <label htmlFor="event-description">{t('Description')}</label>
            <textarea id="event-description" placeholder={t('Add event details')} rows={2} maxLength={1000}
              value={form.description} onChange={set('description')} />
          </div>

          <div className="event-form-row">
            <div className="event-field">
              <label htmlFor="event-date">{t('Date *')}</label>
              <DatePicker id="event-date" required value={form.date} onChange={(d) => setForm((f) => ({ ...f, date: d }))} />
            </div>
            <div className="event-field">
              <label htmlFor="event-category">{t('Category')}</label>
              <Select id="event-category" value={form.category} onChange={(v) => setForm((f) => ({ ...f, category: v }))}
                options={Object.entries(EVENT_KIND).map(([k, v]) => ({ value: k, label: v.label, icon: <Dot className={`cal-color-${EVENT_COLOR[k]}`} /> }))} />
            </div>
          </div>

          <div className="event-form-row">
            <div className="event-field">
              <label htmlFor="event-start">{t('Start time *')}</label>
              <TimePicker id="event-start" value={form.startTime}
                onChange={(v) =>
                  setForm((f) => {
                    // Moving the start keeps the event's length, so the end moves with it
                    const length = toMinutes(f.endTime) - toMinutes(f.startTime);
                    return { ...f, startTime: v, endTime: addMinutes(v, length > 0 ? length : 60) };
                  })
                } />
            </div>
            <div className="event-field">
              <label htmlFor="event-end">{t('End time *')}</label>
              <TimePicker id="event-end" value={form.endTime} after={form.startTime}
                onChange={(v) => setForm((f) => ({ ...f, endTime: v }))} />
            </div>
          </div>

          <div className="event-field">
            <label htmlFor="event-location">{t('Location')}</label>
            <input id="event-location" placeholder={t('Enter location')} maxLength={120} value={form.location} onChange={set('location')} />
          </div>

          <fieldset className="event-participants-field">
            <legend>{t('Participants')}</legend>
            <div className="event-participants hs-people">
              {members.map((m) => (
                <label key={m.id} className="hs-person-chip">
                  <input type="checkbox" className="hs-visually-hidden" checked={form.participants.includes(m.id)} onChange={() => toggle(m.id)} />
                  <Avatar name={m.name} color={m.avatarColor} src={m.avatarUrl} size={26} />
                  <span>{m.name}</span>
                  <svg className="hs-chip-tick" viewBox="0 0 14 14" aria-hidden="true">
                    <path d="M3 7.3 5.8 10 11 4.4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </label>
              ))}
            </div>
          </fieldset>

          <div className="event-field">
            <label htmlFor="event-reminder">{t('Reminder')}</label>
            <Select id="event-reminder" value={form.reminderMinutes ?? ''}
              onChange={(v) => setForm((f) => ({ ...f, reminderMinutes: v }))}
              options={REMINDERS.map(([v, l]) => ({ value: v, label: l }))} />
          </div>

          <Switch checked={form.notifyParticipants} onChange={(v) => setForm((f) => ({ ...f, notifyParticipants: v }))}>{t('Notify all participants')}</Switch>

          {error && <p className="event-error" role="alert">{error.message}</p>}

          <button type="submit" className="dash-button" disabled={busy}>{busy ? t('Saving…') : t('Save event →')}</button>
          <button type="button" className="dash-button dash-button-light" onClick={() => navigate(-1)}>{t('Cancel')}</button>

          {editing && (
            <button type="button" className="event-delete" onClick={remove}>{t('Delete event')}</button>
          )}
        </form>

        {/* LIVE EVENT PREVIEW */}
        <aside className="event-preview">
          <h2>{t('A seat for everyone.')}</h2>
          <h3>{form.title.trim() || t('Your event')}</h3>
          <span className="event-preview-date">{formattedDate}</span>
          <div className="event-preview-details">
            <p>{form.startTime || t('Start time')} – {form.endTime || t('End time')}</p>
            <p>{form.location || t('Location not selected')}</p>
            <p>{names.length ? joinNames(names) : t('No participants selected')}</p>
          </div>
          {form.description && <p className="event-preview-description">{form.description}</p>}
          <p className="event-preview-reminder">
            {form.reminderMinutes == null ? t('No reminder selected.') : `Reminder: ${reminderLabel(form.reminderMinutes).toLowerCase()}.`}
          </p>
          <p className="event-preview-note">
            {form.notifyParticipants ? t('Everyone taking part will get the reminder.') : t('Only you will get the reminder.')}
          </p>
        </aside>
      </div>
    </>
  );
}
