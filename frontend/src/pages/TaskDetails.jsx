import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Check, Clock, Heart, Lock, Play, RotateCcw } from 'lucide-react';
import TaskComments from '../components/TaskComments';
import { Topbar } from '../components/Layout';
import OwnerCard from '../components/OwnerCard';
import { ErrorBox, Loader, Progress, useApi, useToast } from '../components/ui';
import { patch, post } from '../lib/api';
import { useAuth } from '../lib/auth';
import { canProgress, firstName, PRIORITY_LABEL, progressLockText, relativeDay, STATUS_LABEL, time, timeRange } from '../lib/format';
import { AskKind, TaskWorkChip, WORK, pct as pctOf } from '../components/WorkDetector';
import { t as tr } from '../lib/i18n';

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
          <span className="semibold">{tr('Kind of work')}</span>
          <TaskWorkChip work={w} />
          <span className="muted tiny">
            {tr(WORK[w.label].label)}
            {w.source === 'ml' || w.source === 'rules' ? ` · ${tr('{pct} sure', { pct: pctOf(w.confidence) })}, ` : ' · '}
            {tr(WORK_SOURCE[w.source])}
          </span>
        </div>
        {sure && !changing && <button type="button" className="btn btn-light btn-sm" onClick={() => setChanging(true)}>{tr('Change')}</button>}
      </div>
      {(!sure || changing) && (
        <AskKind compact text={task.title}
          question={sure ? tr('Which kind of work is it?') : tr('HomeSync isn’t sure about this one. Which kind of work is it?')}
          onPick={async (label) => { await onPick(label); setChanging(false); }} />
      )}
      {mental && sure && (
        <div className="tiny muted">{tr('This is mental load ({kind}).', { kind: tr(WORK[w.label].label).toLowerCase() })}{' '}
          <Link to={`/app/mental-load/new?title=${encodeURIComponent(task.title)}&category=${w.label}`} style={{ textDecoration: 'underline' }}>{tr('Track it as a responsibility')}</Link>{' '}{tr('so the thinking is counted.')}</div>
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
  const { refreshFamily, user } = useAuth();
  const { data, error, loading, setData } = useApi(`/tasks/${id}`);
  const [toast, showToast] = useToast();
  const task = data?.task;

  async function run(fn, message) {
    try {
      const res = await fn();
      setData((d) => ({ task: { ...res.task, relatedResponsibilities: d.task.relatedResponsibilities } }));
      if (res.nextTaskId) showToast(tr('Done! The next one is already on the calendar.'));
      else if (message) showToast(tr(message));
      refreshFamily();
    } catch (err) {
      showToast(err.message);
    }
  }

  if (!task) return (<><Topbar crumb="Task details" /><ErrorBox error={error} />{loading && <Loader />}</>);

  const done = task.status === 'done';
  const mine = canProgress(task, user); // only the assignee moves the task between stages
  const steps = task.subtasks;
  const doneSteps = steps.filter((s) => s.done).length;
  const pct = steps.length ? Math.round((doneSteps / steps.length) * 100) : done ? 100 : 0;
  const onTime = done && new Date(task.completedAt) <= new Date(new Date(task.dueAt).getTime() + task.durationMinutes * 60000);
  const completer = task.completedBy;
  const iFinished = completer?.id === user.id;
  const thanks = task.thanks || [];
  const iThanked = thanks.some((t) => t.id === user.id);
  const createdText = `${task.repeat !== 'none' ? tr('A repeating chore') : tr('A shared chore')} · ${tr('Created by {name}', { name: firstName(task.createdBy?.name || '') })} · ${tr('{day} at {time}', { day: relativeDay(task.createdAt, false), time: time(task.createdAt) })}`;

  return (
    <>
      <Topbar crumb={done ? tr('Task completed') : tr('Task details')} />
      <Link to="/app/tasks" className="btn btn-white" style={{ marginBottom: 24 }}>
        <ArrowLeft size={14} />{' '}{tr('Back to tasks')}</Link>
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
              {done ? tr('Completed by {name}', { name: firstName(task.completedBy?.name || '') }) : STATUS_LABEL[task.status]}
            </div>
            <p className="tiny semibold" style={{ marginTop: 10 }}>
              {done
                ? `${tr('{day} at {time}', { day: relativeDay(task.completedAt, false), time: time(task.completedAt) })} · ${onTime ? tr('Finished before the deadline') : tr('Finished after the deadline')}`
                : `${relativeDay(task.dueAt, false)} · ${timeRange(task.dueAt, task.durationMinutes)} · ${PRIORITY_LABEL[task.priority]}`}
            </p>
          </div>

          {done && <h1 className="h2" style={{ fontSize: 26 }}>{task.title}</h1>}
          {!done && <h2 className="h2">{tr(HEADING[task.status])}</h2>}
          {task.description && <p className="muted" style={{ lineHeight: 1.5 }}>{task.description}</p>}
          <TaskWork task={task} onPick={(label) => run(() => patch(`/tasks/${id}`, { workLabel: label }), 'Thanks, HomeSync learns from this.')} />

          {steps.length > 0 && (
            <>
              <div className="stack-sm">
                <span className="small semibold">{tr('{doneSteps} of {length} complete · {pct}%', { doneSteps, length: steps.length, pct })}</span>
                <Progress value={pct} />
              </div>
              <div className="stack-sm" style={{ gap: 12 }}>
                {steps.map((s) => (
                  <button
                    key={s.id}
                    className={`check-item ${s.done ? 'done' : ''}`}
                    disabled={done || !mine}
                    title={!mine && !done ? progressLockText(task) : undefined}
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
              {!mine && (
                <p className="task-stage-lock"><Lock size={13} /> {progressLockText(task)}.</p>
              )}
              {mine && task.status === 'todo' && (
                <button className="btn btn-mist btn-block" onClick={() => run(() => patch(`/tasks/${id}`, { status: 'in_progress' }), 'Started — good luck!')}>
                  <Play size={14} />{' '}{tr('Start task')}</button>
              )}
              {mine && (
                <button className="btn btn-olive btn-block" onClick={() => run(() => post(`/tasks/${id}/complete`), 'Marked as complete. Small wins add up.')}>
                  <Check size={15} />{' '}{tr('Mark as complete')}</button>
              )}
              <Link to={`/app/tasks/${id}/edit`} className="btn btn-light btn-block">{tr('Edit task')}</Link>
            </div>
          ) : (
            <div className="stack-sm" style={{ gap: 12 }}>
              <div className="task-thanks">
                {thanks.length > 0 && (
                  <p className="task-thanks-list">
                    <Heart size={14} fill="currentColor" />
                    {iFinished ? tr('Thanked by') : tr('Thanks from')}{' '}
                    {thanks.map((t) => (t.id === user.id ? tr('you') : firstName(t.name || tr('someone')))).join(', ')}
                  </p>
                )}
                {completer && !iFinished && !iThanked && (
                  <button type="button" className="btn btn-mist btn-block task-thanks-button"
                    onClick={() => run(() => post(`/tasks/${id}/thanks`), tr('{name} will see your thanks ♡', { name: firstName(completer.name) }))}>
                    <Heart size={15} />{' '}{tr('Say thanks to {firstName}', { firstName: firstName(completer.name) })}
                  </button>
                )}
              </div>
              <Link to="/app/tasks" className="btn btn-dark btn-block">{tr('Back to tasks →')}</Link>
              {mine ? (
                <button className="btn btn-light btn-block" onClick={() => run(() => patch(`/tasks/${id}`, { status: 'todo', subtasks: steps.map((s) => ({ id: s.id, title: s.title, done: false })) }), 'Task reopened')}>
                  <RotateCcw size={14} />{' '}{tr('Reopen task')}</button>
              ) : (
                <p className="task-stage-lock"><Lock size={13} /> {progressLockText(task)}.</p>
              )}
              <p className="tiny muted">{tr('Your family can see this task is complete.')}</p>
            </div>
          )}
        </section>

        <OwnerCard
          title={done ? tr('Small wins add up.') : tr('Everyone knows their part.')}
          tone={done ? 'tone-olive' : 'tone-mist'}
          owner={task.assignee ? task.assignee.name : tr('Everyone')}
          due={task.dueAt}
          reminderMinutes={task.reminderMinutes}
          related={task.relatedResponsibilities}
        />
      </div>
      <TaskComments taskId={id} />
      {toast}
    </>
  );
}
