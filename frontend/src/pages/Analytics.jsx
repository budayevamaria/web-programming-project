import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Topbar } from "../components/Layout";
import { Avatar, ErrorBox, Loader, useApi } from "../components/ui";
import Select from "../components/Select";
import { firstName, sameDay, shortDate } from "../lib/format";
import { ExportButton, LockedCard, usePlan } from "../components/Premium";
import { locale, t, tServer } from "../lib/i18n";
import "../styles/analytics.css";

/** Each person's share of the household's effort: chores (green) + mental load (purple). */
export function EffortBars({ members }) {
  return (
    <>
      <div className="analytics-distribution">
        {members.map(m => (
          <div key={m.id} className="analytics-person">
            <div className="analytics-person-label">
              <strong>{firstName(m.name)}</strong>
              <span>· {m.share}%</span>
              <span className="analytics-person-points">
                {t("{choreEffort} chore pts · {mentalEffort} mental pts", {
                  choreEffort: m.choreEffort,
                  mentalEffort: m.mentalEffort,
                })}
              </span>
            </div>
            <div
              className="analytics-balance-track"
              aria-label={`${m.name}: ${m.share}%`}
              title={t("{chores}% chores, {mental}% mental load", {
                chores: m.choreShare,
                mental: m.mentalShare,
              })}
            >
              <div className="analytics-balance-chores" style={{ width: `${m.choreShare}%` }} />
              <div className="analytics-balance-mental" style={{ width: `${m.mentalShare}%` }} />
            </div>
          </div>
        ))}
      </div>
      <div className="analytics-legend">
        <span>
          <i className="analytics-color-green" />
          {t("Visible chores")}
        </span>
        <span>
          <i className="analytics-color-purple" />
          {t("Mental load")}
        </span>
      </div>
    </>
  );
}

export function MethodNote({ method }) {
  return (
    <p className="analytics-note">
      {[
        tServer(method.chore),
        tServer(method.responsibility),
        tServer(method.scope),
        t("Effort estimates are for conversation, not performance scoring."),
      ].join(" ")}
    </p>
  );
}

/** 95 → "1 h 35 min", 40 → "40 min" */
export function duration(minutes) {
  const m = Math.max(0, Math.round(minutes));
  if (m < 60) return t("{m} min", { m });
  const h = Math.floor(m / 60);
  return m % 60 ? t("{h} h {m} min", { h, m: m % 60 }) : t("{h} h", { h });
}

/** Next week's forecast from the ML model: minutes per person, a likely range and the plan. */
export function ForecastPanel() {
  const { data, error, loading } = useApi("/forecast");
  if (error) return null; // the rest of the page still works
  if (loading && !data) return null;
  const scale = Math.max(60, ...data.members.map(m => Math.max(m.high, m.plannedMinutes)));
  const pct = v => `${Math.min(100, (v / scale) * 100)}%`;

  return (
    <section className="analytics-panel analytics-forecast">
      <h2>{t("Next week, as it’s likely to go")}</h2>
      <p className="analytics-subtitle">
        {t("{from}–{to} · about {total} of chores for the family", {
          from: shortDate(data.from),
          to: shortDate(data.to),
          total: duration(data.familyMinutes),
        })}
      </p>

      <div className="analytics-forecast-list">
        {data.members.map(m => {
          const diff = m.vsPlanned;
          return (
            <div className="analytics-forecast-row" key={m.id}>
              <div className="analytics-forecast-who">
                <Avatar name={m.name} color={m.avatarColor} src={m.avatarUrl} size={30} />
                <strong>{firstName(m.name)}</strong>
                <span className="analytics-forecast-hours">≈ {duration(m.minutes)}</span>
                <span className="analytics-forecast-share">{m.share}%</span>
              </div>
              <div
                className="analytics-forecast-track"
                role="img"
                aria-label={t("{name}: about {forecast}, likely {low}–{high}; planned {planned}", {
                  name: firstName(m.name),
                  forecast: duration(m.minutes),
                  low: duration(m.low),
                  high: duration(m.high),
                  planned: duration(m.plannedMinutes),
                })}
              >
                <div
                  className="analytics-forecast-range"
                  style={{ left: pct(m.low), width: `calc(${pct(m.high)} - ${pct(m.low)})` }}
                />
                <div className="analytics-forecast-dot" style={{ left: pct(m.minutes) }} />
                {m.plannedMinutes > 0 && (
                  <div
                    className="analytics-forecast-plan"
                    style={{ left: pct(m.plannedMinutes) }}
                    title={t("Planned")}
                  />
                )}
              </div>
              <p className="analytics-note">
                {t("Planned: {planned} ({n} chores)", {
                  planned: duration(m.plannedMinutes),
                  n: m.plannedTasks,
                })}
                {" · "}
                {m.plannedMinutes === 0 && m.minutes < 15
                  ? t("nothing assigned for next week")
                  : Math.abs(diff) < 15
                  ? t("likely to get it all done")
                  : diff < 0
                    ? t("about {d} may slip", { d: duration(-diff) })
                    : t("about {d} more than planned (overdue and shared chores)", {
                        d: duration(diff),
                      })}
              </p>
            </div>
          );
        })}
      </div>

      <div className="analytics-legend">
        <span>
          <i className="analytics-forecast-key-range" />
          {t("Likely range")}
        </span>
        <span>
          <i className="analytics-forecast-key-dot" />
          {t("Forecast")}
        </span>
        <span>
          <i className="analytics-forecast-key-plan" />
          {t("Planned")}
        </span>
      </div>
      <p className="analytics-note">
        {data.source === "ml"
          ? t(
              "Forecast by HomeSync’s machine learning model from your planned chores and the last 4 weeks. In testing it was off by about {err} per person per week.",
              { err: duration(data.model?.meanErrorMinutes ?? 28) }
            )
          : t(
              "The machine learning service is offline, so this is a simple estimate: the plan, scaled by how much each person usually finishes."
            )}
      </p>
    </section>
  );
}

export default function Analytics() {
  const plan = usePlan();
  const navigate = useNavigate();
  const [days, setDays] = useState(7);
  const { data, error, loading } = useApi(`/analytics?days=${days}`);
  const today = new Date();
  const trend = data ? data.trend.days : [];
  const maxBar = Math.max(1, ...trend.map(d => d.completed));

  function choosePeriod(value) {
    const d = Number(value);
    if (d > 7 && !plan.isPremium) navigate("/app/billing");
    else setDays(d);
  }

  return (
    <>
      <Topbar crumb="Analytics" />

      {/* TITLE + PERIOD SELECTOR */}
      <div className="analytics-toolbar noprint">
        <h1 className="analytics-title">{t("How is the load shared?")}</h1>
        <Select
          variant="round"
          className="analytics-period-select"
          label={t("Analytics period")}
          value={days}
          onChange={choosePeriod}
          renderValue={o =>
            `${o.label}${data && days === o.value ? ` · ${shortDate(data.period.from)}–${shortDate(data.period.to)}` : ""}`
          }
          options={[
            { value: 7, label: t("Last 7 days") },
            {
              value: 30,
              label: t("Last 30 days"),
              hint: plan.isPremium ? undefined : t("Premium · opens Plan & billing"),
            },
          ]}
        />
        <ExportButton days={days} />
        {plan.isPremium && (
          <button
            type="button"
            className="dash-button dash-button-white"
            onClick={() => window.print()}
            title={t("Print or save as PDF")}
          >
            {t("Print")}
          </button>
        )}
      </div>

      <ErrorBox error={error} />
      {loading && !data && <Loader />}

      {data && (
        <>
          {/* STATISTICS */}
          <section className="analytics-stat-grid">
            <article className="analytics-stat analytics-color-green">
              <strong>{data.summary.completionRate}%</strong>
              <span>{t("Chore completion")}</span>
            </article>
            <article className="analytics-stat analytics-color-beige">
              <strong>
                {data.summary.completed} / {data.summary.total}
              </strong>
              <span>{t("Chores completed")}</span>
            </article>
            <article className="analytics-stat analytics-color-lavender">
              <strong>{data.summary.activeResponsibilities}</strong>
              <span>{t("Mental-load responsibilities")}</span>
            </article>
          </section>

          {/* NEXT WEEK (ML forecast) */}
          <ForecastPanel />

          {/* CHARTS */}
          <section className="analytics-charts">
            {data.premium ? (
              <article className="analytics-panel">
                <h2>{t("Who's carrying the load?")}</h2>
                <p className="analytics-subtitle">{t("Share of estimated household effort")}</p>
                <EffortBars members={data.members} />
              </article>
            ) : (
              <LockedCard
                title={t("Who’s carrying the load?")}
                text={t(
                  "See each person’s share of the household’s effort, with chores and mental load counted together. Advanced analytics are part of Premium."
                )}
              />
            )}

            <article className="analytics-panel">
              <h2>{t("Small steps. Real progress.")}</h2>
              <p className="analytics-subtitle">
                {t("{completed} chores completed · Last {days} days", {
                  completed: data.trend.completed,
                  days,
                })}
              </p>
              <div className="analytics-chart-scroll">
                <div
                  className="analytics-bar-chart"
                  style={{ minWidth: trend.length > 7 ? `${trend.length * 30}px` : "100%" }}
                  role="img"
                  aria-label={t("Chores completed per day")}
                >
                  {trend.map(d => (
                    <div
                      className="analytics-bar-column"
                      key={d.date}
                      title={t("{date}: {n} completed", {
                        date: shortDate(d.date),
                        n: d.completed,
                      })}
                    >
                      <div className="analytics-bar-area">
                        <div
                          className="analytics-bar-wrapper"
                          style={{ height: `${(d.completed / maxBar) * 100}%` }}
                        >
                          <span className="analytics-bar-value">{d.completed}</span>
                          <div
                            className={`analytics-bar ${sameDay(d.date, today) ? "analytics-bar-today" : ""}`}
                          />
                        </div>
                      </div>
                      <span className="analytics-bar-label">
                        {trend.length > 7
                          ? new Date(d.date).getDate()
                          : new Date(
                              String(d.date).length === 10 ? `${d.date}T12:00` : d.date
                            ).toLocaleDateString(locale(), {
                              weekday: locale() === "ru-RU" ? "short" : "narrow",
                            })}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
              <p className="analytics-comparison">
                {data.trend.changePct === null
                  ? t("Previous period: {n} completed", { n: data.trend.previousCompleted })
                  : `${data.trend.changePct >= 0 ? "↑" : "↓"} ${t("{pct}% vs. the previous {days} days ({n} chores)", { pct: Math.abs(data.trend.changePct), days, n: data.trend.previousCompleted })}`}
              </p>
            </article>
          </section>

          {/* MEMBER DETAILS */}
          <section className="analytics-members">
            {/* <h2>{t('Two kinds of work. Both matter.')}</h2> */}
            {data.members.map(m => (
              <article className="analytics-member" key={m.id}>
                <div className="analytics-member-name">
                  <Avatar name={m.name} color={m.avatarColor} src={m.avatarUrl} size={34} />
                  <strong>{firstName(m.name)}</strong>
                </div>
                <p>
                  {t("{n} active chores", { n: m.activeChores })} ·{" "}
                  {t("Mental-load responsibilities: {n}", { n: m.responsibilities })}
                </p>
                <p className="analytics-note">
                  {t("Chores completed in this period: {n}", { n: m.completedChores })}
                </p>
              </article>
            ))}
          </section>

          {/* FAMILY CHECK-IN */}
          {/* {data.premium ? (
            <section className={`analytics-checkin ${data.checkIn ? "" : "analytics-checkin-ok"}`}>
              <h2>{data.checkIn ? t("Maybe it’s time for a check-in.") : t("Nicely balanced.")}</h2>
              <p>
                {data.checkIn
                  ? tServer(data.checkIn.message)
                  : t(
                      "Your family’s balance score is {score}/100. Keep checking in — balance changes week to week.",
                      { score: data.balanceScore }
                    )}
              </p>
              <div className="analytics-checkin-actions">
                <Link to="/app/mental-load?owner=all" className="dash-button dash-button-white">
                  {t("Review responsibilities →")}
                </Link>
                <Link to="/app/ai/recommendations" className="dash-button dash-button-white">
                  {t("Get AI suggestions →")}
                </Link>
              </div>
            </section>
          ) : (
            <LockedCard
              title={t("Balance score and check-ins")}
              text={t(
                "Premium gives your family a balance score from 0 to 100 and a gentle nudge when one person carries 45% or more of the effort, plus 30-day trends and report exports."
              )}
            />
          )} */}

          <MethodNote method={data.method} />
        </>
      )}
    </>
  );
}
