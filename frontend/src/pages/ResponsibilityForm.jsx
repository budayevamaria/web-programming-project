import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Sparkles } from 'lucide-react';
import { Topbar } from '../components/Layout';
import DatePicker from '../components/DatePicker';
import TimePicker from '../components/TimePicker';
import { ErrorBox, Loader, memberOptions, useApi } from '../components/ui';
import Select, { Dot } from '../components/Select';
import { ResponsibilityFormWorkHint } from '../components/WorkDetector';
import { useAuth } from '../lib/auth';
import { del, get, patch, post } from '../lib/api';
import { firstName, MENTAL, MENTAL_KEYS, REMINDERS, toLocalInput } from '../lib/format';
import { t as tr } from '../lib/i18n';
import '../styles/mental.css';

const VERB = { planning: 'plan', remembering: 'keep track of', organizing: 'organize', coordinating: 'coordinate' };

export default function ResponsibilityForm() {
  const { id } = useParams();
  const editing = Boolean(id);
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { user, family } = useAuth();
  const members = family?.members || [];
  const tasks = useApi('/tasks?limit=200');
  const [form, setForm] = useState(null);
  const [suggested, setSuggested] = useState(null);
  const [categoryTouched, setCategoryTouched] = useState(editing || Boolean(params.get('category')));
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (editing) {
      get(`/responsibilities/${id}`)
        .then(({ responsibility: r }) =>
          setForm({
            title: r.title,
            category: r.category,
            owner: r.owner?.id || user.id,
            deadline: r.deadline ? toLocalInput(r.deadline) : '',
            repeat: r.repeat,
            reminderMinutes: r.reminderMinutes,
            includes: r.includes,
            relatedTask: r.relatedTask?.id || '',
            relatedTitle: r.relatedTask?.title,
          })
        )
        .catch(setError);
    } else {
      setForm({
        title: params.get('title') || '',
        category: params.get('category') || 'planning',
        owner: params.get('owner') || user.id,
        deadline: '',
        repeat: params.get('repeat') || 'none',
        reminderMinutes: 1440,
        includes: '',
        relatedTask: '',
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editing, id]);

  // ML suggestion for the category while typing the title
  useEffect(() => {
    if (!form?.title || form.title.trim().length < 4 || editing) return undefined;
    const t = setTimeout(() => {
      post('/responsibilities/classify', { title: form.title })
        .then((r) => {
          setSuggested(r);
          if (!categoryTouched && r.confidence >= 0.4) setForm((f) => ({ ...f, category: r.category }));
        })
        .catch(() => {});
    }, 450);
    return () => clearTimeout(t);
  }, [form?.title, editing, categoryTouched]);

  if (!form) return (<><Topbar crumb="Mental load" /><ErrorBox error={error} />{!error && <Loader />}</>);

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const ownerName = members.find((m) => m.id === form.owner)?.name || tr('The owner');
  const taskOptions = (tasks.data?.tasks || []).filter((t) => t.status !== 'done');
  const relatedTask = taskOptions.find((t) => t.id === form.relatedTask);
  const deadlineDate = form.deadline.slice(0, 10);
  const deadlineTime = form.deadline.slice(11, 16);

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const body = {
      title: form.title,
      category: form.category,
      owner: form.owner,
      deadline: form.deadline ? new Date(form.deadline).toISOString() : null,
      repeat: form.repeat,
      reminderMinutes: form.reminderMinutes === '' || form.reminderMinutes == null ? null : Number(form.reminderMinutes),
      includes: form.includes,
      relatedTask: form.relatedTask || null,
    };
    try {
      if (editing) await patch(`/responsibilities/${id}`, body);
      else await post('/responsibilities', body);
      navigate('/app/mental-load', { replace: true });
    } catch (err) {
      setError(err);
      setBusy(false);
    }
  }

  async function remove() {
    if (!window.confirm(tr('Delete this responsibility?'))) return;
    try {
      await del(`/responsibilities/${id}`);
      navigate('/app/mental-load', { replace: true });
    } catch (err) {
      setError(err);
    }
  }

  return (
    <>
      <Topbar crumb="Mental load" />

      <div className="mental-form-toolbar">
        <Link to="/app/mental-load" className="dash-button dash-button-white">{tr('← Back to mental load')}</Link>
      </div>

      <div className="mental-create-grid">
        {/* FORM */}
        <form className="mental-form" onSubmit={submit}>
          <ErrorBox error={error} />

          <div className="mental-field">
            <label htmlFor="mental-title">{tr('Responsibility title *')}</label>
            <input id="mental-title" placeholder={tr('Enter responsibility title')} maxLength={120} required autoFocus={!editing}
              value={form.title} onChange={set('title')} />
          </div>
          {!editing && <ResponsibilityFormWorkHint title={form.title} category={form.category} />}

          <div className="mental-field">
            <label htmlFor="mental-category">{tr('Category *')}</label>
            <Select id="mental-category" value={form.category}
              onChange={(v) => { setCategoryTouched(true); setForm((f) => ({ ...f, category: v })); }}
              options={MENTAL_KEYS.map((k) => ({ value: k, label: MENTAL[k].label, hint: MENTAL[k].blurb, icon: <Dot color={MENTAL[k].color} /> }))} />
            {suggested && !editing && (
              <span className="ai-hint">
                <Sparkles size={12} />{' '}{tr('Looks like {category}', { category: MENTAL[suggested.category].label.toLowerCase() })}
                {form.category !== suggested.category && (
                  <button type="button" onClick={() => setForm((f) => ({ ...f, category: suggested.category }))}>{tr('Use it')}</button>
                )}
              </span>
            )}
          </div>

          <div className="mental-field">
            <label htmlFor="mental-owner">{tr('Owner *')}</label>
            <Select id="mental-owner" value={form.owner} onChange={(v) => setForm((f) => ({ ...f, owner: v }))}
              options={memberOptions(members)} />
          </div>

          <div className="mental-field">
            <label htmlFor="mental-deadline-date">{tr('Deadline')}</label>
            <div className="mental-field-row">
              <DatePicker id="mental-deadline-date" value={deadlineDate} dateFormat="d MMM yyyy"
                onChange={(date) => setForm((f) => ({ ...f, deadline: date ? `${date}T${f.deadline.slice(11, 16) || '12:00'}` : '' }))} />
              <TimePicker id="mental-deadline-time" label={tr('Deadline time')} value={deadlineTime} disabled={!deadlineDate}
                onChange={(v) => setForm((f) => ({ ...f, deadline: `${f.deadline.slice(0, 10)}T${v}` }))} />
            </div>
          </div>

          <div className="mental-field">
            <label htmlFor="mental-repeat">{tr('Repeat')}</label>
            <Select id="mental-repeat" value={form.repeat} onChange={(v) => setForm((f) => ({ ...f, repeat: v }))}
              options={[
                { value: 'none', label: tr('Does not repeat') },
                { value: 'daily', label: tr('Every day') },
                { value: 'weekly', label: tr('Every week') },
                { value: 'monthly', label: tr('Every month') },
              ]} />
          </div>

          <div className="mental-field">
            <label htmlFor="mental-description">{tr('What does ownership include?')}</label>
            <textarea id="mental-description" rows={3} maxLength={1000}
              placeholder={tr('Describe what needs to be planned, remembered or organized.')}
              value={form.includes} onChange={set('includes')} />
          </div>

          <div className="mental-field">
            <label htmlFor="mental-reminder">{tr('Reminder')}</label>
            <Select id="mental-reminder" value={form.reminderMinutes ?? ''}
              onChange={(v) => setForm((f) => ({ ...f, reminderMinutes: v }))}
              options={REMINDERS.map(([v, l]) => ({ value: v, label: l }))} />
          </div>

          <div className="mental-field">
            <label htmlFor="mental-related">{tr('Related chore (optional)')}</label>
            <Select id="mental-related" value={form.relatedTask} onChange={(v) => setForm((f) => ({ ...f, relatedTask: v }))}
              options={[
                { value: '', label: tr('None · Keep this separate') },
                ...(form.relatedTask && !relatedTask && form.relatedTitle ? [{ value: form.relatedTask, label: form.relatedTitle }] : []),
                ...taskOptions.map((t) => ({ value: t.id, label: t.title, hint: t.assignee ? firstName(t.assignee.name) : tr('Everyone') })),
              ]} />
          </div>

          <button type="submit" className="dash-button" disabled={busy}>
            {busy ? tr('Saving…') : editing ? tr('Save changes →') : tr('Save responsibility →')}
          </button>
          <button type="button" className="dash-button dash-button-light" onClick={() => navigate(-1)}>{tr('Cancel')}</button>

          {editing && (
            <button type="button" className="mental-delete-button" onClick={remove}>{tr('Delete responsibility')}</button>
          )}
        </form>

        {/* RIGHT INFORMATION PANEL */}
        <aside className="mental-preview">
          <h2>{tr('Own the whole loop.')}</h2>
          <h3>{tr('Notice it. Plan it.')}<br />{tr('Remember it. Follow through.')}</h3>
          <p>{tr('An owner carries the responsibility, not just the reminder. Anyone can still help with the doing.')}</p>
          <span className="mental-preview-label">{tr('CHORE OWNER ≠ MENTAL-LOAD OWNER')}</span>

          {relatedTask ? (
            <div className="mental-preview-assignment">
              <span>{tr('MENTAL-LOAD OWNER')}</span>
              <strong>{ownerName}</strong>
              <span>{tr('RELATED CHORE')}</span>
              <strong>{relatedTask.title}</strong>
              <span>{tr('CHORE OWNER')}</span>
              <strong>{relatedTask.assignee?.name || tr('Not assigned')}</strong>
              <p>
                {relatedTask.assignee?.id === form.owner
                  ? tr('The same person is responsible for both planning and doing.')
                  : tr('{owner} can own “{title}” while {doer} handles the chore. Ownership stays clear for both.', { owner: firstName(ownerName), title: form.title || tr('this'), doer: firstName(relatedTask.assignee?.name || tr('someone')) })}
              </p>
            </div>
          ) : (
            <p>
              {tr(`{name} can ${VERB[form.category]} this while someone else handles a related chore. Ownership stays clear for both.`, { name: firstName(ownerName) })}</p>
          )}
        </aside>
      </div>
    </>
  );
}
