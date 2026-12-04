import { Link } from 'react-router-dom';
import { Heart, Plus } from 'lucide-react';
import { Topbar, PageHead } from '../components/Layout';
import { Empty, ErrorBox, Loader, Progress, useApi } from '../components/ui';
import { useAuth } from '../lib/auth';
import {
  addDays, firstName, longDate, MENTAL, MENTAL_KEYS, PRIORITY_LABEL, STATUS_LABEL, time, timeAgo, timeRange,
} from '../lib/format';

const FOCUS_TONES = ['tone-dark', 'tone-olive', 'tone-lavender'];
const SLOT_TONES = ['tone-olive', 'tone-mist', 'tone-sand', 'tone-lavender'];

function activityText(a) {
  const who = a.isYou ? 'You' : firstName(a.actor?.name || 'Someone');
  if (a.verb === 'joined') return `${who} joined ${a.targetTitle}`;
  if (a.verb === 'created') return `${who} created ${a.targetTitle}`;
  return `${who} ${a.verb} ${a.targetTitle}`;
}

export default function Dashboard() {
  const { user } = useAuth();
  const { data, error, loading } = useApi('/dashboard');
  const today = new Date();

  return (
    <>
      <Topbar crumb="Dashboard" />
      <PageHead
        title={
          <span className="row" style={{ gap: 12 }}>
            Hello, {firstName(user.name)}! <Heart size={30} strokeWidth={2.2} />
          </span>
        }
        sub={`${longDate(today)} · Let’s lighten today’s load.`}
        action={
          <Link to="/app/tasks/new" className="btn btn-dark" style={{ minWidth: 184 }}>
            <Plus size={16} /> Create task
          </Link>
        }
      />
      <ErrorBox error={error} />
      {loading && !data && <Loader />}
      {data && (
        <div className="stack-lg">
          <section className="grid-4" aria-label="At a glance">
            {[
              ['tone-sand', data.stats.totalChores, 'Total chores', '/app/tasks'],
              ['tone-olive', data.stats.completed, 'Completed', '/app/tasks'],
              ['tone-mist', data.stats.upcomingEvents, 'Upcoming events', '/app/calendar'],
              ['tone-lavender', data.stats.members, 'Family members', '/app/family'],
            ].map(([tone, v, label, to]) => (
              <Link key={label} to={to} className={`stat ${tone}`}>
                <span className="stat-value">{v}</span>
                <span className="stat-label">{label}</span>
              </Link>
            ))}
          </section>

          <section className="split-wide">
            <div className="stack" style={{ gap: 14 }}>
              <h2 className="h2">Your focus for today</h2>
              {data.focus.length === 0 && <Empty>Nothing due today. A calm day — or a good moment to plan ahead.</Empty>}
              {data.focus.map((t, i) => (
                <Link key={t.id} to={`/app/tasks/${t.id}`} className={`preview ${FOCUS_TONES[i % 3]}`}>
                  <span className="title">{t.title}</span>
                  <span className="meta">
                    {`${timeRange(t.dueAt, t.durationMinutes)}   ·   ${firstName(t.assignee?.name || '')}   ·   ${
                      i === 0 && t.priority === 'high' ? PRIORITY_LABEL.high : STATUS_LABEL[t.status]
                    }`}
                  </span>
                </Link>
              ))}
              <Link to="/app/tasks" className="btn btn-white btn-block">View all tasks →</Link>
            </div>

            <div className="card stack" style={{ gap: 18 }}>
              <h2 className="h2">Today’s schedule</h2>
              <p className="tiny muted semibold" style={{ whiteSpace: 'pre' }}>
                {[0, 1, 2, 3]
                  .map((d) => addDays(today, d).toLocaleDateString('en-US', { weekday: 'short', day: 'numeric' }).toUpperCase())
                  .map((s) => s.split(' ').reverse().join(' '))
                  .join('     ')}
              </p>
              {data.schedule.length === 0 && <Empty>Nothing scheduled today.</Empty>}
              {data.schedule.map((s, i) => (
                <Link
                  key={s.type + s.id}
                  to={s.type === 'task' ? `/app/tasks/${s.id}` : '/app/calendar?view=day'}
                  className={`slot ${SLOT_TONES[i % SLOT_TONES.length]}`}
                >
                  <span className="time">{time(s.time)}</span>
                  <span className="name">{s.title}</span>
                </Link>
              ))}
              <Link to="/app/calendar" className="btn btn-light btn-block">Open calendar →</Link>
            </div>
          </section>

          <section className="grid-2">
            <div className="card stack" style={{ gap: 18 }}>
              <h2 className="h3">A home in motion</h2>
              {data.activity.length === 0 && <p className="muted small">Activity from your family will show up here.</p>}
              {data.activity.map((a) => (
                <div key={a.id} className="stack-sm" style={{ gap: 6 }}>
                  <span className="semibold">{activityText(a)}</span>
                  <span className="tiny muted">{timeAgo(a.createdAt)} · {a.kind}</span>
                </div>
              ))}
            </div>

            <div className="card stack">
              <h2 className="h3">The invisible work, visible.</h2>
              {(() => {
                const max = Math.max(1, ...MENTAL_KEYS.map((k) => data.mentalByCategory[k]));
                return MENTAL_KEYS.map((k) => (
                  <div key={k} className="bar-row">
                    <div className="row-between small">
                      <span style={{ fontWeight: 500 }}>{MENTAL[k].label}</span>
                      <span className="semibold" style={{ width: 40 }}>{data.mentalByCategory[k]}</span>
                    </div>
                    <Progress value={(data.mentalByCategory[k] / max) * 75} color={MENTAL[k].color} />
                  </div>
                ));
              })()}
              <Link to="/app/mental-load" className="btn btn-mist btn-block">Share the mental load →</Link>
            </div>
          </section>
        </div>
      )}
    </>
  );
}
