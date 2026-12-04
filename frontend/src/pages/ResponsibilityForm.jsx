import { useEffect, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Sparkles, Trash2 } from 'lucide-react';
import { Topbar } from '../components/Layout';
import { ErrorBox, Field, Loader, useApi } from '../components/ui';
import { ResponsibilityFormWorkHint } from '../components/WorkDetector';
import { useAuth } from '../lib/auth';
import { del, get, patch, post } from '../lib/api';
import { firstName, MENTAL, MENTAL_KEYS, REMINDERS, toLocalInput } from '../lib/format';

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
  const ownerName = members.find((m) => m.id === form.owner)?.name || 'The owner';
  const taskOptions = (tasks.data?.tasks || []).filter((t) => t.status !== 'done');
  const relatedTask = taskOptions.find((t) => t.id === form.relatedTask);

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
    if (!window.confirm('Delete this responsibility?')) return;
    await del(`/responsibilities/${id}`);
    navigate('/app/mental-load', { replace: true });
  }

  return (
    <>
      <Topbar crumb="Mental load" />
      <div className="split">
        <form className="card form" onSubmit={submit} style={{ padding: 32 }}>
          <ErrorBox error={error} />
          <Field label="Responsibility title *">
            <input className="input" required maxLength={120} value={form.title} onChange={set('title')} placeholder="Plan weekend activities" autoFocus={!editing} />
          </Field>
          {!editing && <ResponsibilityFormWorkHint title={form.title} category={form.category} />}
          <div className="form-row">
            <Field
              label="Category *"
              hint={suggested && !editing ? (
                <span className="ai-hint">
                  <Sparkles size={12} /> Looks like {MENTAL[suggested.category].label.toLowerCase()}
                  {form.category !== suggested.category && (
                    <button type="button" onClick={() => setForm((f) => ({ ...f, category: suggested.category }))}>Use it</button>
                  )}
                </span>
              ) : null}
            >
              <select className="select" value={form.category} onChange={(e) => { setCategoryTouched(true); set('category')(e); }}>
                {MENTAL_KEYS.map((k) => <option key={k} value={k}>{MENTAL[k].label}</option>)}
              </select>
            </Field>
            <Field label="Owner *">
              <select className="select" value={form.owner} onChange={set('owner')}>
                {members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
              </select>
            </Field>
          </div>
          <div className="form-row">
            <Field label="Deadline">
              <input className="input" type="datetime-local" value={form.deadline} onChange={set('deadline')} />
            </Field>
            <Field label="Repeat">
              <select className="select" value={form.repeat} onChange={set('repeat')}>
                <option value="none">Does not repeat</option>
                <option value="daily">Every day</option>
                <option value="weekly">Every week</option>
                <option value="monthly">Every month</option>
              </select>
            </Field>
          </div>
          <Field label="What does ownership include?">
            <textarea className="textarea" rows={3} maxLength={1000} value={form.includes} onChange={set('includes')}
              placeholder="Find options, check everyone’s calendar and book what’s needed." />
          </Field>
          <div className="form-row">
            <Field label="Reminder">
              <select className="select" value={form.reminderMinutes ?? ''} onChange={(e) => setForm((f) => ({ ...f, reminderMinutes: e.target.value === '' ? null : Number(e.target.value) }))}>
                {REMINDERS.map(([v, l]) => <option key={l} value={v ?? ''}>{l}</option>)}
              </select>
            </Field>
            <Field label="Related chore (optional)">
              <select className="select" value={form.relatedTask} onChange={set('relatedTask')}>
                <option value="">None · Keep this separate</option>
                {form.relatedTask && !relatedTask && form.relatedTitle && <option value={form.relatedTask}>{form.relatedTitle}</option>}
                {taskOptions.map((t) => <option key={t.id} value={t.id}>{t.title} · {firstName(t.assignee?.name || '')}</option>)}
              </select>
            </Field>
          </div>
          <button className="btn btn-dark btn-block" disabled={busy}>{busy ? 'Saving…' : 'Save responsibility →'}</button>
          <button type="button" className="btn btn-light btn-block" onClick={() => navigate(-1)}>Cancel</button>
          {editing && (
            <button type="button" className="btn btn-danger btn-sm" style={{ alignSelf: 'flex-start' }} onClick={remove}>
              <Trash2 size={14} /> Delete responsibility
            </button>
          )}
        </form>

        <aside className="card tone-lavender stack" style={{ boxShadow: 'none' }}>
          <h2 className="h2" style={{ fontSize: 24 }}>Own the whole loop.</h2>
          <p className="small" style={{ lineHeight: 1.5 }}>
            An owner carries the responsibility, not just the reminder. Anyone can still help with the doing.
          </p>
          <span className="eyebrow" style={{ color: 'var(--ink)', marginTop: 8 }}>Chore owner ≠ mental-load owner</span>
          <p className="small" style={{ lineHeight: 1.5 }}>
            {relatedTask && relatedTask.assignee?.id !== form.owner
              ? `${firstName(ownerName)} can own “${form.title || 'this'}” while ${firstName(relatedTask.assignee.name)} handles ${relatedTask.title.toLowerCase()}. Ownership stays clear for both.`
              : `${firstName(ownerName)} can ${VERB[form.category]} this while someone else handles a related chore. Ownership stays clear for both.`}
          </p>
        </aside>
      </div>
    </>
  );
}
