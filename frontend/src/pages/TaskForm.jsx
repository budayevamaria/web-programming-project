import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Plus, Sparkles, Trash2, X } from 'lucide-react';
import { Topbar } from '../components/Layout';
import OwnerCard from '../components/OwnerCard';
import { TaskAnalyzerPanel, TaskFormWorkHint, useTitleAnalysis } from '../components/WorkDetector';
import { ErrorBox, Field, Loader } from '../components/ui';
import { useAuth } from '../lib/auth';
import { del, get, patch, post } from '../lib/api';
import { firstName, REMINDERS, toLocalInput } from '../lib/format';

const DURATIONS = [10, 15, 20, 30, 45, 60, 90, 120, 180, 240];

function defaultDue() {
  const d = new Date();
  d.setHours(d.getHours() + 2, 0, 0, 0);
  return d;
}

export default function TaskForm() {
  const { id } = useParams();
  const editing = Boolean(id);
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { user, family } = useAuth();
  const members = family?.members || [];

  const [form, setForm] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [estimate, setEstimate] = useState(null);
  const [durationTouched, setDurationTouched] = useState(editing);
  const [newStep, setNewStep] = useState('');
  // Task analyzer: live kind of work for the title (one detection for the hint and the panel)
  const analysis = useTitleAnalysis(form?.title || '');

  useEffect(() => {
    if (editing) {
      get(`/tasks/${id}`)
        .then(({ task }) =>
          setForm({
            title: task.title,
            description: task.description,
            assignee: task.assignee?.id || user.id,
            dueAt: toLocalInput(task.dueAt),
            durationMinutes: task.durationMinutes,
            priority: task.priority,
            reminderMinutes: task.reminderMinutes,
            repeat: task.repeat,
            notifyAssignee: task.notifyAssignee,
            subtasks: task.subtasks,
            status: task.status,
            related: task.relatedResponsibilities,
          })
        )
        .catch(setError);
    } else {
      setForm({
        title: params.get('title') || '',
        description: '',
        assignee: params.get('assignee') || user.id,
        dueAt: toLocalInput(defaultDue()),
        durationMinutes: 60,
        priority: 'medium',
        reminderMinutes: 15,
        repeat: 'none',
        notifyAssignee: true,
        subtasks: [],
        related: [],
      });
    }
  }, [editing, id, params, user.id]);

  // ML duration estimate as the title is typed (new tasks only)
  useEffect(() => {
    if (editing || !form?.title || form.title.trim().length < 3) return undefined;
    const t = setTimeout(() => {
      post('/tasks/estimate', { title: form.title })
        .then((r) => {
          setEstimate(r);
          if (!durationTouched) setForm((f) => ({ ...f, durationMinutes: r.minutes }));
        })
        .catch(() => {});
    }, 450);
    return () => clearTimeout(t);
  }, [form?.title, editing, durationTouched]);

  const set = (k) => (e) => {
    const v = e?.target ? (e.target.type === 'checkbox' ? e.target.checked : e.target.value) : e;
    setForm((f) => ({ ...f, [k]: v }));
  };

  const assigneeName = useMemo(() => members.find((m) => m.id === form?.assignee)?.name, [members, form?.assignee]);
  const durations = useMemo(
    () => [...new Set([...DURATIONS, Number(form?.durationMinutes) || 60])].sort((a, b) => a - b),
    [form?.durationMinutes]
  );

  if (!form) return (<><Topbar crumb="Tasks" /><ErrorBox error={error} />{!error && <Loader />}</>);

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const body = {
      title: form.title,
      description: form.description,
      assignee: form.assignee,
      dueAt: new Date(form.dueAt).toISOString(),
      durationMinutes: Number(form.durationMinutes),
      priority: form.priority,
      reminderMinutes: form.reminderMinutes === '' || form.reminderMinutes == null ? null : Number(form.reminderMinutes),
      repeat: form.repeat,
      notifyAssignee: form.notifyAssignee,
      subtasks: form.subtasks.map(({ id: sid, title, done }) => ({ ...(sid ? { id: sid } : {}), title, done })),
      // the kind of work the person picked in the form; otherwise the server's detector labels it
      ...(!editing && analysis.chosen ? { workLabel: analysis.chosen } : {}),
    };
    try {
      const { task } = editing ? await patch(`/tasks/${id}`, body) : await post('/tasks', body);
      navigate(`/app/tasks/${task.id}`, { replace: true });
    } catch (err) {
      setError(err);
      setBusy(false);
    }
  }

  async function remove() {
    if (!window.confirm('Delete this task? This can’t be undone.')) return;
    await del(`/tasks/${id}`);
    navigate('/app/tasks', { replace: true });
  }

  function addStep() {
    if (!newStep.trim()) return;
    setForm((f) => ({ ...f, subtasks: [...f.subtasks, { title: newStep.trim(), done: false }] }));
    setNewStep('');
  }

  return (
    <>
      <Topbar crumb={editing ? 'Edit task' : 'Tasks'} />
      <Link to={editing ? `/app/tasks/${id}` : '/app/tasks'} className="btn btn-white" style={{ marginBottom: 24 }}>
        <ArrowLeft size={14} /> {editing ? 'Back to task' : 'Back to tasks'}
      </Link>

      <div className="split">
        <form className="card form" onSubmit={submit} style={{ padding: 32 }}>
          <ErrorBox error={error} />
          <Field label="Task title *">
            <input className="input" required maxLength={120} value={form.title} onChange={set('title')} placeholder="Do the laundry" autoFocus={!editing} />
          </Field>
          {!editing && <TaskFormWorkHint analysis={analysis} />}
          <Field label="Description">
            <textarea className="textarea" rows={2} maxLength={1000} value={form.description} onChange={set('description')}
              placeholder="Wash, dry and fold the family laundry." />
          </Field>
          <div className="form-row">
            <Field label="Assignee *">
              <select className="select" value={form.assignee} onChange={set('assignee')}>
                {members.map((m) => (
                  <option key={m.id} value={m.id}>{m.name}</option>
                ))}
              </select>
            </Field>
            <Field label="Deadline *">
              <input className="input" type="datetime-local" required value={form.dueAt} onChange={set('dueAt')} />
            </Field>
          </div>
          <div className="form-row">
            <Field label="Priority">
              <select className="select" value={form.priority} onChange={set('priority')}>
                <option value="high">● High priority</option>
                <option value="medium">Medium priority</option>
                <option value="low">Low priority</option>
              </select>
            </Field>
            <Field
              label="Takes about"
              hint={
                estimate && !editing ? (
                  <span className="ai-hint">
                    <Sparkles size={12} /> Estimated ~{estimate.minutes} min
                    {durationTouched && Number(form.durationMinutes) !== estimate.minutes && (
                      <button type="button" onClick={() => { setForm((f) => ({ ...f, durationMinutes: estimate.minutes })); setDurationTouched(false); }}>
                        Use it
                      </button>
                    )}
                  </span>
                ) : null
              }
            >
              <select className="select" value={form.durationMinutes}
                onChange={(e) => { setDurationTouched(true); set('durationMinutes')(e); }}>
                {durations.map((d) => (
                  <option key={d} value={d}>{d < 60 ? `${d} minutes` : `${d / 60} hour${d > 60 ? 's' : ''}`}</option>
                ))}
              </select>
            </Field>
          </div>
          <div className="form-row">
            <Field label="Reminder">
              <select className="select" value={form.reminderMinutes ?? ''} onChange={(e) => set('reminderMinutes')(e.target.value === '' ? null : Number(e.target.value))}>
                {REMINDERS.map(([v, l]) => (
                  <option key={l} value={v ?? ''}>{l}</option>
                ))}
              </select>
            </Field>
            <Field label="Repeat">
              <select className="select" value={form.repeat} onChange={set('repeat')}>
                <option value="none">Does not repeat</option>
                <option value="daily">Every day</option>
                <option value="weekly">
                  Every {new Date(form.dueAt || Date.now()).toLocaleDateString('en-US', { weekday: 'long' })}
                </option>
                <option value="monthly">Every month</option>
              </select>
            </Field>
          </div>

          <Field label="Steps (optional)">
            <div className="stack-sm">
              {form.subtasks.map((s, i) => (
                <div key={s.id || i} className="check-item" style={{ justifyContent: 'space-between' }}>
                  <span>{s.title}</span>
                  <button type="button" aria-label={`Remove ${s.title}`}
                    onClick={() => setForm((f) => ({ ...f, subtasks: f.subtasks.filter((_, j) => j !== i) }))}>
                    <X size={14} />
                  </button>
                </div>
              ))}
              <div className="row">
                <input className="input" value={newStep} onChange={(e) => setNewStep(e.target.value)} placeholder="Add a step, e.g. Sort and wash clothes"
                  onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addStep(); } }} />
                <button type="button" className="btn btn-light" onClick={addStep} aria-label="Add step"><Plus size={16} /></button>
              </div>
            </div>
          </Field>

          <label className="checkbox">
            <input type="checkbox" checked={form.notifyAssignee} onChange={set('notifyAssignee')} />
            Notify {firstName(assigneeName || 'them')} about this task
          </label>

          <div className="form-row">
            <button className="btn btn-dark" disabled={busy}>
              {busy ? 'Saving…' : editing ? 'Save changes →' : 'Create task →'}
            </button>
            <button type="button" className="btn btn-light" onClick={() => navigate(-1)}>Cancel</button>
          </div>
          {editing && (
            <button type="button" className="btn btn-danger btn-sm" style={{ alignSelf: 'flex-start' }} onClick={remove}>
              <Trash2 size={14} /> Delete task
            </button>
          )}
        </form>

        <div className="stack">
          <TaskAnalyzerPanel analysis={analysis} />
          <OwnerCard owner={assigneeName} due={form.dueAt} reminderMinutes={form.reminderMinutes} related={form.related} />
        </div>
      </div>
    </>
  );
}
