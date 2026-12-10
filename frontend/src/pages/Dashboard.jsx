import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { CalendarRange, Flame, Heart } from "lucide-react";
import { Topbar } from "../components/Layout";
import { ErrorBox, Loader, useApi, useToast } from "../components/ui";
import { GettingStarted, Tour, useOnboardingPrefs } from "../components/Onboarding";
import WeekSummary from "../components/WeekSummary";
import { patch } from "../lib/api";
import { useAuth } from "../lib/auth";
import {
  addDays,
  assigneeLabel,
  firstName,
  longDate,
  MENTAL,
  MENTAL_COLOR,
  MENTAL_KEYS,
  PRIORITY_LABEL,
  STATUS_LABEL,
  time,
  taskColor,
  timeAgo,
  timeRange,
} from "../lib/format";
import { t as tr, locale } from "../lib/i18n";

const SLOT_COLORS = ["green", "lavender", "beige", "purple"];

function activityText(a) {
  const who = a.isYou ? tr("You") : firstName(a.actor?.name || tr("Someone"));
  const target = a.targetTitle;
  if (a.kind === "Starter chores")
    return tr("{who} added starter chores: {target}", { who, target: tr(target) });
  if (a.verb === "thanked") {
    // the server writes "Nika for “Do the laundry”"
    const m = /^(.+) for “(.*)”$/.exec(target || "");
    if (m) return tr("{who} thanked {name} for “{title}”", { who, name: m[1], title: m[2] });
  }
  if (a.verb === "removed") {
    const m = /^(.+) from the family$/.exec(target || "");
    if (m) return tr("{who} removed {name} from the family", { who, name: m[1] });
  }
  const known = [
    "joined",
    "created",
    "thanked",
    "added",
    "completed",
    "planned",
    "took on",
    "wrapped up",
    "removed",
  ];
  // "You" gets its own sentences: in Russian the verb agrees with it ("Вы добавили")
  if (known.includes(a.verb))
    return a.isYou
      ? tr(`You ${a.verb} {target}`, { target })
      : tr(`{who} ${a.verb} {target}`, { who, target });
  return `${who} ${a.verb} ${target}`;
}

export default function Dashboard() {
  const { user, updateUser } = useAuth();
  const { data, error, loading } = useApi("/dashboard");
  const today = new Date();
  const location = useLocation();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [toast, showToast] = useToast();
  const saveOnboarding = useOnboardingPrefs();

  // First steps
  const { data: gs, setData: setGs } = useApi("/getting-started");
  const [touring, setTouring] = useState(false);
  const showChecklist = gs && !gs.complete && !gs.dismissed;
  useEffect(() => {
    // a brand-new family gets the tour once, by itself
    if (gs && !gs.tour && !gs.dismissed && gs.steps.filter(s => s.done).length <= 2) {
      const t = setTimeout(() => setTouring(true), 700);
      return () => clearTimeout(t);
    }
    return undefined;
  }, [gs]);
  function finishTour() {
    setTouring(false);
    setGs(g => ({ ...g, tour: true }));
    saveOnboarding({ tour: true });
  }
  function closeChecklist() {
    setGs(g => ({ ...g, dismissed: true }));
    saveOnboarding({ dismissed: true });
    showToast(tr("Hidden. Everything is still in the menu on the left."));
  }

  // Came from the starter chores step
  useEffect(() => {
    if (location.state?.starter) {
      showToast(tr("Starter chores added for everyone. Change or delete them any time."));
      navigate(location.pathname, { replace: true, state: null });
    }
  }, [location.state, location.pathname, navigate, showToast]);

  // Weekly summary: by itself on Sunday and Monday (until closed), or when asked for
  const { data: week } = useApi("/week-summary");
  const askedForWeek = params.get("week") === "1";
  const [weekClosed, setWeekClosed] = useState(false);
  const showWeek = week && !weekClosed && (askedForWeek || (week.showNow && !week.seen));
  async function closeWeek() {
    setWeekClosed(true);
    if (askedForWeek) {
      const next = new URLSearchParams(params);
      next.delete("week");
      setParams(next, { replace: true });
    }
    if (week.showNow) {
      try {
        const { user: u } = await patch("/auth/me/prefs", { summary: { seen: week.week } });
        updateUser(u);
      } catch {
        /* it shows again next time */
      }
    }
  }
  const openWeek = () => {
    setWeekClosed(false);
    setParams(new URLSearchParams({ week: "1" }), { replace: true });
  };

  return (
    <>
      <Topbar crumb="Dashboard" />

      {/* GREETING */}
      <section className="dash-heading">
        <div>
          <h1>{tr("Hello, {firstName}! ♡", { firstName: firstName(user.name) })}</h1>
          <p>{tr("{longDate} · Let's lighten today's load.", { longDate: longDate(today) })}</p>
          {data?.me && (
            <div className="dash-progress-chips">
              {data.me.streak > 0 && (
                <span
                  className="dash-chip dash-chip-streak"
                  title={tr("Days in a row with at least one finished chore")}
                >
                  <Flame size={14} /> {tr("{n}-day streak", { n: data.me.streak })}
                </span>
              )}
              {data.me.thanksThisWeek > 0 && (
                <span className="dash-chip dash-chip-thanks">
                  <Heart size={13} fill="currentColor" />{" "}
                  {tr("{n} thank-yous this week", { n: data.me.thanksThisWeek })}
                </span>
              )}
              {!showWeek && (
                <button type="button" className="dash-chip dash-chip-week" onClick={openWeek}>
                  <CalendarRange size={14} /> {tr("Your week so far")}
                </button>
              )}
            </div>
          )}
        </div>
        <Link to="/app/tasks/new" className="dash-button">
          {tr("+ Create task")}
        </Link>
      </section>

      <ErrorBox error={error} />
      {loading && !data && <Loader />}

      {showChecklist && (
        <GettingStarted data={gs} onTour={() => setTouring(true)} onClose={closeChecklist} />
      )}
      {showWeek && <WeekSummary data={week} onClose={closeWeek} />}
      {touring && <Tour onFinish={finishTour} />}

      {data && (
        <>
          {/* STATISTICS */}
          <section className="dash-stat-grid" aria-label={tr("At a glance")}>
            {[
              ["beige", data.stats.totalChores, "Total chores", "/app/tasks?view=all"],
              ["green", data.stats.completed, "Completed", "/app/tasks?view=all&status=done"],
              ["lavender", data.stats.upcomingEvents, "Upcoming events", "/app/calendar"],
              ["purple", data.stats.members, "Family members", "/app/family"],
            ].map(([color, value, label, to]) => (
              <Link key={label} to={to} className={`dash-stat dash-color-${color}`}>
                <strong>{value}</strong>
                <span>{tr(label)}</span>
              </Link>
            ))}
          </section>

          {/* TASKS AND SCHEDULE */}
          <section className="dash-overview-grid">
            <div className="dash-focus">
              <h2>{tr("Your focus for today")}</h2>
              {data.focus.length === 0 && (
                <p className="dash-empty">
                  {tr("Nothing due today. A calm day — or a good moment to plan ahead.")}
                </p>
              )}
              {data.focus.map((t, i) => (
                <Link
                  key={t.id}
                  to={`/app/tasks/${t.id}`}
                  className="dash-task"
                  style={{ background: taskColor(t) }}
                >
                  <h3>{t.title}</h3>
                  <div className="dash-task-details">
                    <span>{timeRange(t.dueAt, t.durationMinutes)}</span>
                    <span>·</span>
                    <span>{assigneeLabel(t)}</span>
                    <span>·</span>
                    <span>
                      {i === 0 && t.priority === "high"
                        ? PRIORITY_LABEL.high
                        : STATUS_LABEL[t.status]}
                    </span>
                  </div>
                </Link>
              ))}
              <Link to="/app/tasks?view=all" className="dash-button dash-button-white">
                {tr("View all tasks →")}
              </Link>
            </div>

            <article className="dash-panel dash-schedule">
              <h2>{tr("Today's schedule")}</h2>
              <div className="dash-days">
                {[0, 1, 2, 3].map(d => (
                  <span key={d} className={d === 0 ? "current" : ""}>
                    {addDays(today, d).toLocaleDateString(locale(), {
                      weekday: "short",
                      day: "numeric",
                    })}
                  </span>
                ))}
              </div>
              {data.schedule.length === 0 && (
                <p className="dash-empty">{tr("Nothing scheduled today.")}</p>
              )}
              {data.schedule.map((s, i) => (
                <Link
                  key={s.type + s.id}
                  to={s.type === "task" ? `/app/tasks/${s.id}` : "/app/calendar?view=day"}
                  className={
                    s.type === "task"
                      ? "dash-event"
                      : `dash-event dash-color-${SLOT_COLORS[i % SLOT_COLORS.length]}`
                  }
                  style={s.type === "task" ? { background: taskColor(s) } : undefined}
                >
                  <span>{time(s.time)}</span>
                  <strong>
                    {s.type === "task" && "✓ "}
                    {s.title}
                  </strong>
                </Link>
              ))}
              <Link to="/app/calendar" className="dash-button dash-button-light">
                {tr("Open calendar →")}
              </Link>
            </article>
          </section>

          {/* ACTIVITY AND MENTAL LOAD */}
          {/* <section className="dash-bottom-grid">
            <article className="dash-panel dash-activity">
              <h2>{tr('A home in motion')}</h2>
              {data.activity.length === 0 && <p className="dash-empty">{tr('Activity from your family will show up here.')}</p>}
              {data.activity.map((a) => (
                <div className="dash-activity-item" key={a.id}>
                  <strong>{activityText(a)}</strong>
                  <span>{timeAgo(a.createdAt)} · {tr(a.kind)}</span>
                </div>
              ))}
            </article>

            <article className="dash-panel dash-mental">
              <h2>{tr('The invisible work, visible.')}</h2>
              {(() => {
                const total = MENTAL_KEYS.reduce((sum, k) => sum + data.mentalByCategory[k], 0);
                return MENTAL_KEYS.map((k) => {
                  const value = data.mentalByCategory[k];
                  return (
                    <div className="dash-progress" key={k}>
                      <div className="dash-progress-label">
                        <span>{MENTAL[k].label}</span>
                        <strong>{value}</strong>
                      </div>
                      <div className="dash-progress-track" role="progressbar" aria-label={MENTAL[k].label}
                        aria-valuenow={value} aria-valuemin={0} aria-valuemax={total}>
                        <div className={`dash-progress-fill dash-color-${MENTAL_COLOR[k]}`}
                          style={{ width: `${total ? (value / total) * 100 : 0}%` }} />
                      </div>
                    </div>
                  );
                });
              })()}
              <Link to="/app/mental-load?owner=all" className="dash-button dash-button-purple">{tr('Share the mental load →')}</Link>
            </article>
          </section> */}
        </>
      )}
      {toast}
    </>
  );
}
