import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Lock, Plus, Sparkles, UserCheck, X } from 'lucide-react';
import { Topbar } from '../components/Layout';
import OwnerCard from '../components/OwnerCard';
import DatePicker from '../components/DatePicker';
import TimePicker from '../components/TimePicker';
import { TaskAnalyzerPanel, TaskFormWorkHint, useTitleAnalysis } from '../components/WorkDetector';
import { Avatar, ErrorBox, EveryoneIcon, Loader, memberOptions, Switch } from '../components/ui';
import Select, { Dot } from '../components/Select';
import { useAuth } from '../lib/auth';
import { del, get, patch, post } from '../lib/api';
import { EVERYONE_COLOR, firstName, REMINDERS, toLocalInput } from '../lib/format';
import { t as tr, locale } from '../lib/i18n';
import '../styles/tasks.css';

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
            assignee: task.assignee ? task.assignee.id : '', // '' = everyone
            dueAt: toLocalInput(task.dueAt),
            durationMinutes: task.durationMinutes,
            priority: task.priority,
            reminderMinutes: task.reminderMinutes,
            repeat: task.repeat,
            notifyAssignee: task.notifyAssignee,
            subtasks: task.subtasks,
            status: task.status,
            related: task.relatedResponsibilities,
            originalAssignee: task.assignee?.id || null,
            createdBy: task.createdBy, // shown, never sent: the creator cannot change
            createdAt: task.createdAt,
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

  const assigneeName = useMemo(
    () => (form && !form.assignee ? tr('Everyone') : members.find((m) => m.id === form?.assignee)?.name),
    [members, form]
  );
  const durations = useMemo(
    () => [...new Set([...DURATIONS, Number(form?.durationMinutes) || 60])].sort((a, b) => a - b),
    [form?.durationMinutes]
  );

  if (!form) return (<><Topbar crumb="Tasks" /><ErrorBox error={error} />{!error && <Loader />}</>);

  const dueDate = form.dueAt.slice(0, 10);
  const dueTime = form.dueAt.slice(11, 16);

  async function submit(e) {
    e.preventDefault();
    if (!dueDate) return setError(new Error(tr('Pick a deadline.')));
    setBusy(true);
    setError(null);
    const body = {
      title: form.title,
      description: form.description,
      assignee: form.assignee || null,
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
    return undefined;
  }

  async function remove() {
    if (!window.confirm(tr('Delete this task? This can’t be undone.'))) return;
    try {
      await del(`/tasks/${id}`);
      navigate('/app/tasks', { replace: true });
    } catch (err) {
      setError(err);
    }
  }

  function addStep() {
    if (!newStep.trim()) return;
    setForm((f) => ({ ...f, subtasks: [...f.subtasks, { title: newStep.trim(), done: false }] }));
    setNewStep('');
  }

  // The follow-up always belongs to whoever created the task
  const creator = editing ? form.createdBy : { id: user.id, name: user.name };
  const creatorIsMe = creator?.id === user.id;
  const showFollowUp = !!form.assignee && !!creator && form.assignee !== creator.id;

  return (
    <>
      <Topbar crumb={editing ? tr('Edit task') : tr('Tasks')} />

      <div className="create-task-toolbar">
        <Link to={editing ? `/app/tasks/${id}` : '/app/tasks'} className="dash-button dash-button-white">
          ← {editing ? tr('Back to task') : tr('Back to tasks')}
        </Link>
        <h1>{editing ? tr('Edit task') : tr('Create task')}</h1>
      </div>

      <div className="create-task-grid">
        {/* TASK FORM */}
        <form className="create-task-form" onSubmit={submit}>
          <ErrorBox error={error} />

          <div className="task-field">
            <label htmlFor="task-title">{tr('Task title *')}</label>
            <input id="task-title" type="text" placeholder={tr('Enter task title')} maxLength={120} required autoFocus={!editing}
              value={form.title} onChange={set('title')} />
          </div>
          {!editing && <TaskFormWorkHint analysis={analysis} />}

          <div className="task-field">
            <label htmlFor="task-description">{tr('Description')}</label>
            <textarea id="task-description" rows={3} maxLength={1000} placeholder={tr('Add details about this task')}
              value={form.description} onChange={set('description')} />
          </div>

          {editing && form.createdBy && (
            <div className="task-field">
              <span className="task-field-label" id="task-creator-label">{tr('Created by')}</span>
              <div className="task-creator" aria-labelledby="task-creator-label">
                <Avatar name={form.createdBy.name} color={form.createdBy.avatarColor} src={form.createdBy.avatarUrl} size={28} />
                <strong>{form.createdBy.name}{creatorIsMe ? ' (you)' : ''}</strong>
                <span className="task-creator-lock" title={tr('The creator of a task can’t be changed')}>
                  <Lock size={13} />{' '}{tr('can’t be changed')}</span>
              </div>
            </div>
          )}

          <div className="task-form-row">
            <div className="task-field">
              <label htmlFor="task-assignee">{tr('Assignee *')}</label>
              <Select id="task-assignee" value={form.assignee} onChange={set('assignee')}
                options={[
                  ...memberOptions(members),
                  { value: '', label: tr('Everyone in the family'), hint: tr('Shared by the whole family'), icon: <EveryoneIcon /> },
                ]} />
              <span className="task-assignee-colour">
                <i style={{ background: form.assignee ? members.find((m) => m.id === form.assignee)?.avatarColor : EVERYONE_COLOR }} />
                {form.assignee ? tr('The task will show in this person’s avatar colour.') : tr('Tasks for everyone have their own yellow colour.')}
              </span>
              {showFollowUp && (
                <span className="ai-hint">
                  <UserCheck size={12} />{' '}{creatorIsMe
                    ? tr('Counts as your mental load: following up with {name}', { name: firstName(assigneeName || tr('them')) })
                    : tr('Counts as {creator}’s mental load: following up with {name}', { creator: firstName(creator.name), name: firstName(assigneeName || tr('them')) })}
                </span>
              )}
            </div>

            <div className="task-field">
              <label htmlFor="task-deadline">{tr('Deadline *')}</label>
              <div className="task-deadline-row">
                <DatePicker id="task-deadline" value={dueDate} required dateFormat="d MMM yyyy"
                  onChange={(date) => setForm((f) => ({ ...f, dueAt: date ? `${date}T${f.dueAt.slice(11, 16) || '09:00'}` : '' }))} />
                <TimePicker id="task-deadline-time" label={tr('Deadline time')} value={dueTime} disabled={!dueDate}
                  onChange={(v) => setForm((f) => ({ ...f, dueAt: `${f.dueAt.slice(0, 10)}T${v}` }))} />
              </div>
            </div>
          </div>

          <div className="task-form-row">
            <div className="task-field">
              <label htmlFor="task-priority">{tr('Priority')}</label>
              <Select id="task-priority" value={form.priority} onChange={set('priority')}
                options={[
                  { value: 'high', label: tr('High priority'), icon: <Dot color="#262626" /> },
                  { value: 'medium', label: tr('Medium priority'), icon: <Dot color="#c6d99b" /> },
                  { value: 'low', label: tr('Low priority'), icon: <Dot color="#dfe1ed" /> },
                ]} />
            </div>

            <div className="task-field">
              <label htmlFor="task-duration">{tr('Takes about')}</label>
              <Select id="task-duration" value={form.durationMinutes}
                onChange={(v) => { setDurationTouched(true); set('durationMinutes')(v); }}
                options={durations.map((d) => ({ value: d, label: d < 60 ? tr('{n} minutes', { n: d }) : tr('{n} hours', { n: d / 60 }) }))} />
              {estimate && !editing && (
                <span className="ai-hint">
                  <Sparkles size={12} />{' '}{tr('Estimated ~{n} min', { n: estimate.minutes })}{durationTouched && Number(form.durationMinutes) !== estimate.minutes && (
                    <button type="button" onClick={() => { setForm((f) => ({ ...f, durationMinutes: estimate.minutes })); setDurationTouched(false); }}>{tr('Use it')}</button>
                  )}
                </span>
              )}
            </div>
          </div>

          <div className="task-form-row">
            <div className="task-field">
              <label htmlFor="task-reminder">{tr('Reminder')}</label>
              <Select id="task-reminder" value={form.reminderMinutes ?? ''} onChange={set('reminderMinutes')}
                options={REMINDERS.map(([v, l]) => ({ value: v, label: l }))} />
            </div>

            <div className="task-field">
              <label htmlFor="task-repeat">{tr('Repeat')}</label>
              <Select id="task-repeat" value={form.repeat} onChange={set('repeat')}
                options={[
                  { value: 'none', label: tr('Does not repeat') },
                  { value: 'daily', label: tr('Every day') },
                  { value: 'weekly', label: tr('Every {day}', { day: new Date(form.dueAt || Date.now()).toLocaleDateString(locale(), { weekday: 'long' }) }) },
                  { value: 'monthly', label: tr('Every month') },
                ]} />
            </div>
          </div>

          <div className="task-field">
            <label htmlFor="task-step">{tr('Steps (optional)')}</label>
            {form.subtasks.map((s, i) => (
              <div key={s.id || i} className="task-step">
                <span>{s.title}</span>
                <button type="button" aria-label={`Remove ${s.title}`}
                  onClick={() => setForm((f) => ({ ...f, subtasks: f.subtasks.filter((_, j) => j !== i) }))}>
                  <X size={14} />
                </button>
              </div>
            ))}
            <div className="task-deadline-row">
              <input id="task-step" value={newStep} onChange={(e) => setNewStep(e.target.value)}
                placeholder={tr('Add a step, e.g. Sort and wash clothes')}
                onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addStep(); } }} />
              <button type="button" className="dash-button dash-button-light task-step-add" onClick={addStep} aria-label={tr('Add step')}>
                <Plus size={16} />
              </button>
            </div>
          </div>

          <Switch checked={form.notifyAssignee} onChange={(v) => setForm((f) => ({ ...f, notifyAssignee: v }))}>{form.assignee ? tr('Notify {name} about this task', { name: firstName(assigneeName || tr('them')) }) : tr('Notify everyone about this task')}</Switch>

          <div className="task-form-actions">
            <button type="submit" className="dash-button" disabled={busy}>
              {busy ? tr('Saving…') : editing ? tr('Save changes →') : tr('Create task →')}
            </button>
            <button type="button" className="dash-button dash-button-light" onClick={() => navigate(-1)}>{tr('Cancel')}</button>
          </div>

          {editing && (
            <button type="button" className="task-delete-link" onClick={remove}>{tr('Delete task')}</button>
          )}
        </form>

        {/* ML analysis + LIVE PREVIEW */}
        <div className="task-side">
          <TaskAnalyzerPanel analysis={analysis} />
          <OwnerCard owner={assigneeName} due={form.dueAt} reminderMinutes={form.reminderMinutes} related={form.related} />
        </div>
      </div>
    </>
  );
}
