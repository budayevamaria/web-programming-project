import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Topbar } from '../components/Layout';
import { Avatar, ErrorBox, Loader, useApi } from '../components/ui';
import { firstName, sameDay, shortDate } from '../lib/format';
import { ExportButton, LockedCard, usePlan } from '../components/Premium';
import { Lock, Printer } from 'lucide-react';

export function EffortBars({ members }) {
  return (
    <div className="stack" style={{ gap: 18 }}>
      {members.map((m) => (
        <div key={m.id} className="bar-row">
          <div className="row-between small">
            <span className="semibold" style={{ whiteSpace: 'pre' }}>{`${firstName(m.name)}  ·  ${m.share}%`}</span>
            <span className="tiny muted">{m.choreEffort} chore pts · {m.mentalEffort} mental pts</span>
          </div>
          <div className="stacked" title={`${m.choreShare}% chores, ${m.mentalShare}% mental load`}>
            <div style={{ width: `${m.choreShare}%`, background: 'var(--olive)' }} />
            <div style={{ width: `${m.mentalShare}%`, background: 'var(--lavender)' }} />
          </div>
        </div>
      ))}
      <p className="tiny muted" style={{ whiteSpace: 'pre-wrap' }}>{'Olive · Visible chores   /   Lavender · Mental load'}</p>
    </div>
  );
}

export function MethodNote({ method }) {
  return (
    <p className="tiny muted" style={{ lineHeight: 1.6 }}>
      {method.chore} {method.responsibility} {method.scope} Effort estimates are for conversation, not performance scoring.
    </p>
  );
}

export default function Analytics() {
  const plan = usePlan();
  const navigate = useNavigate();
  const [days, setDays] = useState(7);
  const { data, error, loading } = useApi(`/analytics?days=${days}`);
  const maxBar = data ? Math.max(1, ...data.trend.days.map((d) => d.completed)) : 1;
  const today = new Date();
  const showTrend = data && data.trend.days.length <= 14 ? data.trend.days : data?.trend.days.slice(-14);

  return (
    <>
      <Topbar crumb="Analytics" />
      <div className="row-between" style={{ marginBottom: 24, flexWrap: 'wrap' }}>
        <h1 className="h2" style={{ fontSize: 28 }}>How is the load shared?</h1>
        <div className="row noprint" style={{ flexWrap: 'wrap' }}>
          <div className="segmented">
            {[7, 30].map((d) => {
              const locked = d > 7 && !plan.isPremium;
              return (
                <button
                  key={d}
                  className={days === d ? 'active' : ''}
                  onClick={() => (locked ? navigate('/app/billing') : setDays(d))}
                  title={locked ? '30-day analytics are part of Premium' : undefined}
                >
                  {locked && <Lock size={12} style={{ marginRight: 6, verticalAlign: -1 }} />}
                  Last {d} days{data && days === d ? ` · ${shortDate(data.period.from)}–${shortDate(data.period.to)}` : ''}
                </button>
              );
            })}
          </div>
          <ExportButton days={days} />
          {plan.isPremium && (
            <button className="btn btn-white" onClick={() => window.print()} title="Print or save as PDF">
              <Printer size={14} /> Print
            </button>
          )}
        </div>
      </div>

      <ErrorBox error={error} />
      {loading && !data && <Loader />}
      {data && (
        <div className="stack-lg">
          <section className="grid-3">
            <div className="stat tone-olive">
              <span className="stat-value">{data.summary.completionRate}%</span>
              <span className="stat-label">Chore completion</span>
            </div>
            <div className="stat tone-sand">
              <span className="stat-value">{data.summary.completed} / {data.summary.total}</span>
              <span className="stat-label">Chores completed</span>
            </div>
            <div className="stat tone-lavender">
              <span className="stat-value">{data.summary.activeResponsibilities}</span>
              <span className="stat-label">Mental-load responsibilities</span>
            </div>
          </section>

          <section className="grid-2">
            {data.premium ? (
              <div className="card stack">
                <div>
                  <h2 className="h3">Who’s carrying the load?</h2>
                  <p className="small muted" style={{ marginTop: 6 }}>Share of estimated household effort</p>
                </div>
                <EffortBars members={data.members} />
              </div>
            ) : (
              <LockedCard
                title="Who’s carrying the load?"
                text="See each person’s share of the household’s effort, with chores and mental load counted together. Advanced analytics are part of Premium."
              />
            )}
            <div className="card stack">
              <div>
                <h2 className="h3">Small steps. Real progress.</h2>
                <p className="small muted" style={{ marginTop: 6 }}>
                  {data.trend.completed} chores completed · Last {days} days
                </p>
              </div>
              <div className="columns" role="img" aria-label="Chores completed per day">
                {showTrend.map((d) => (
                  <div key={d.date} className="col">
                    <span className="v">{d.completed}</span>
                    <div className={`bar ${sameDay(d.date, today) ? 'today' : ''}`} style={{ height: `${(d.completed / maxBar) * 75}%` }} />
                    <span className="l">{d.label}</span>
                  </div>
                ))}
              </div>
              {data.trend.changePct !== null && (
                <p className="small semibold">
                  {data.trend.changePct >= 0 ? '↑' : '↓'} {Math.abs(data.trend.changePct)}% vs. the previous {days} days ({data.trend.previousCompleted} chore{data.trend.previousCompleted === 1 ? '' : 's'})
                </p>
              )}
            </div>
          </section>

          <section className="card stack">
            <h2 className="h3">Two kinds of work. Both matter.</h2>
            <div className="grid-3">
              {data.members.map((m) => (
                <div key={m.id} className="card tone-bg" style={{ boxShadow: 'none', padding: 18 }}>
                  <div className="row">
                    <Avatar name={m.name} color={m.avatarColor} size={36} />
                    <span className="h4">{firstName(m.name)}</span>
                  </div>
                  <p className="small" style={{ marginTop: 12, whiteSpace: 'pre-wrap' }}>
                    {`${m.activeChores} active chore${m.activeChores === 1 ? '' : 's'}   ·   ${m.responsibilities} mental-load responsibilit${m.responsibilities === 1 ? 'y' : 'ies'}`}
                  </p>
                  <p className="tiny muted" style={{ marginTop: 6 }}>{m.completedChores} chores completed in this period</p>
                </div>
              ))}
            </div>
          </section>

          {!data.premium && (
            <LockedCard
              title="Balance score and check-ins"
              text="Premium gives your family a balance score from 0 to 100 and a gentle nudge when one person carries 45% or more of the effort, plus 30-day trends and report exports."
            />
          )}
          {data.premium && (
          <section className={`card ${data.checkIn ? 'tone-mist' : 'tone-olive'} stack`} style={{ boxShadow: 'none' }}>
            <h2 className="h3">{data.checkIn ? 'Maybe it’s time for a check-in.' : 'Nicely balanced.'}</h2>
            <p style={{ lineHeight: 1.5 }}>
              {data.checkIn
                ? data.checkIn.message
                : `Your family’s balance score is ${data.balanceScore}/100. Keep checking in — balance changes week to week.`}
            </p>
            <div className="row" style={{ flexWrap: 'wrap' }}>
              <Link to="/app/mental-load" className="btn btn-white">Review responsibilities →</Link>
              <Link to="/app/ai/recommendations" className="btn btn-white">Get AI suggestions →</Link>
            </div>
          </section>
          )}
          <MethodNote method={data.method} />
        </div>
      )}
    </>
  );
}
