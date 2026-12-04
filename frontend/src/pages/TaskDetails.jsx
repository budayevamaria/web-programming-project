import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Check, Clock, Play, RotateCcw } from 'lucide-react';
import { Topbar } from '../components/Layout';
import OwnerCard from '../components/OwnerCard';
import { ErrorBox, Loader, Progress, useApi, useToast } from '../components/ui';
import { patch, post } from '../lib/api';
import { useAuth } from '../lib/auth';
import { firstName, PRIORITY_LABEL, relativeDay, STATUS_LABEL, time, timeRange } from '../lib/format';
import { AskKind, TaskWorkChip, WORK, pct as pctOf } from '../components/WorkDetector';

const WORK_SOURCE = { ml: 'by the task analyzer', rules: 'a rough keyword guess', family: 'your family’s answer', person: 'set by hand' };

/** The task's kind of work: what the analyzer said, and a way to correct it. */
function TaskWork({ task, onPick }) {
  const [changing, setChanging] = useState(false);
  const w = task.work;
  if (!w) return null;
  const sure = w.confident || w.source === 'person' || w.source === 'family';
  const mental = w.label !== 'physical';
  return (
    <div className="task-work">
      <div className="row" style={{ gap: 10, flexWrap: 'wrap', justifyContent: 'space-between' }}>
        <div className="row small" style={{ gap: 8, flexWrap: 'wrap' }}>
          <span className="semibold">Kind of work</span>
          <TaskWorkChip work={w} />
          <span className="muted tiny">
            {WORK[w.label].label}
            {w.source === 'ml' || w.source === 'rules' ? ` · ${pctOf(w.confidence)} sure, ` : ' · '}
            {WORK_SOURCE[w.source]}
          </span>
        </div>
        {sure && !changing && <button type="button" className="btn btn-light btn-sm" onClick={() => setChanging(true)}>Change</button>}
      </div>
      {(!sure || changing) && (
        <AskKind compact text={task.title}
          question={sure ? 'Which kind of work is it?' : 'HomeSync isn’t sure about this one. Which kind of work is it?'}
          onPick={async (label) => { await onPick(label); setChanging(false); }} />
      )}
      {mental && sure && (
        <div className="tiny muted">
          This is mental load ({WORK[w.label].label.toLowerCase()}).{' '}
          <Link to={`/app/mental-load/new?title=${encodeURIComponent(task.title)}&category=${w.label}`} style={{ textDecoration: 'underline' }}>
            Track it as a responsibility
          </Link>{' '}so the thinking is counted.
        </div>
      )}
    </div>
  );
}

const HEADING = {
  todo: 'Ready when you are.',
  in_progress: 'Nicely underway.',
  done: 'All done. Thank you.',
};

export default function TaskDetails() {
  const { id } = useParams();
  const { refreshFamily } = useAuth();
  const { data, error, loading, setData } = useApi(`/tasks/${id}`);
  const [toast, showToast] = useToast();
  const task = data?.task;

  async function run(fn, message) {
    try {
      const res = await fn();
      setData((d) => ({ task: { ...res.task, relatedResponsibilities: d.task.relatedResponsibilities } }));
      if (res.nextTaskId) showToast('Done! The next one is already on the calendar.');
      else if (message) showToast(message);
      refreshFamily();
    } catch (err) {
      showToast(err.message);
    }
  }

  if (!task) return (<><Topbar crumb="Task details" /><ErrorBox error={error} />{loading && <Loader />}</>);

  const done = task.status === 'done';
  const steps = task.subtasks;
  const doneSteps = steps.filter((s) => s.done).length;
  const pct = steps.length ? Math.round((doneSteps / steps.length) * 100) : done ? 100 : 0;
  const onTime = done && new Date(task.completedAt) <= new Date(new Date(task.dueAt).getTime() + task.durationMinutes * 60000);
  const createdText = `${task.repeat !== 'none' ? 'A repeating chore' : 'A shared chore'} · Created by ${firstName(task.createdBy?.name || '')} · ${relativeDay(task.createdAt, false)} at ${time(task.createdAt)}`;

  return (
    <>
      <Topbar crumb={done ? 'Task completed' : 'Task details'} />
      <Link to="/app/tasks" className="btn btn-white" style={{ marginBottom: 24 }}>
        <ArrowLeft size={14} /> Back to tasks
      </Link>
      {!done && (
        <div className="page-head">
          <div>
            <h1 className="h1">{task.title}</h1>
            <p className="sub small">{createdText}</p>
          </div>
        </div>
      )}

      <div className="split">
        <section className="card stack" style={{ padding: 32, gap: 18 }}>
          <div className={`card ${done ? 'tone-olive' : task.status === 'in_progress' ? 'tone-mist' : 'tone-sand'}`} style={{ boxShadow: 'none', padding: 20 }}>
            <div className="row h4" style={{ gap: 8 }}>
              {done ? <Check size={16} /> : <Clock size={15} />}
              {done ? `Completed by ${firstName(task.completedBy?.name || '')}` : STATUS_LABEL[task.status]}
            </div>
            <p className="tiny semibold" style={{ marginTop: 10 }}>
              {done
                ? `${relativeDay(task.completedAt, false)} at ${time(task.completedAt)} · ${onTime ? 'Finished before the deadline' : 'Finished after the deadline'}`
                : `${relativeDay(task.dueAt, false)} · ${timeRange(task.dueAt, task.durationMinutes)} · ${PRIORITY_LABEL[task.priority]}`}
            </p>
          </div>

          {done && <h1 className="h2" style={{ fontSize: 26 }}>{task.title}</h1>}
          {!done && <h2 className="h2">{HEADING[task.status]}</h2>}
          {task.description && <p className="muted" style={{ lineHeight: 1.5 }}>{task.description}</p>}
          <TaskWork task={task} onPick={(label) => run(() => patch(`/tasks/${id}`, { workLabel: label }), 'Thanks, HomeSync learns from this.')} />

          {steps.length > 0 && (
            <>
              <div className="stack-sm">
                <span className="small semibold">{doneSteps} of {steps.length} complete · {pct}%</span>
                <Progress value={pct} />
              </div>
              <div className="stack-sm" style={{ gap: 12 }}>
                {steps.map((s) => (
                  <button
                    key={s.id}
                    className={`check-item ${s.done ? 'done' : ''}`}
                    disabled={done}
                    onClick={() => run(() => patch(`/tasks/${id}/subtasks/${s.id}`, { done: !s.done }))}
                    aria-pressed={s.done}
                  >
                    <span className="box">{s.done && <Check size={10} strokeWidth={3} />}</span>
                    {s.title}
                  </button>
                ))}
              </div>
            </>
          )}

          {!done ? (
            <div className="stack-sm" style={{ gap: 12 }}>
              {task.status === 'todo' && (
                <button className="btn btn-mist btn-block" onClick={() => run(() => patch(`/tasks/${id}`, { status: 'in_progress' }), 'Started — good luck!')}>
                  <Play size={14} /> Start task
                </button>
              )}
              <button className="btn btn-olive btn-block" onClick={() => run(() => post(`/tasks/${id}/complete`), 'Marked as complete. Small wins add up.')}>
                <Check size={15} /> Mark as complete
              </button>
              <Link to={`/app/tasks/${id}/edit`} className="btn btn-light btn-block">Edit task</Link>
            </div>
          ) : (
            <div className="stack-sm" style={{ gap: 12 }}>
              <Link to="/app/tasks" className="btn btn-dark btn-block">Back to tasks →</Link>
              <button className="btn btn-light btn-block" onClick={() => run(() => patch(`/tasks/${id}`, { status: 'todo', subtasks: steps.map((s) => ({ id: s.id, title: s.title, done: false })) }), 'Task reopened')}>
                <RotateCcw size={14} /> Reopen task
              </button>
              <p className="tiny muted">Your family can see this task is complete.</p>
            </div>
          )}
        </section>

        <OwnerCard
          title={done ? 'Small wins add up.' : 'Everyone knows their part.'}
          tone={done ? 'tone-olive' : 'tone-mist'}
          owner={task.assignee?.name}
          due={task.dueAt}
          reminderMinutes={task.reminderMinutes}
          related={task.relatedResponsibilities}
        />
      </div>
      {toast}
    </>
  );
}
