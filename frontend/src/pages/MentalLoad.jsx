import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Topbar } from "../components/Layout";
import { ErrorBox, Loader, memberOptions, useApi, useToast } from "../components/ui";
import Select from "../components/Select";
import { del, patch } from "../lib/api";
import { useAuth } from "../lib/auth";
import {
  firstName,
  MENTAL,
  MENTAL_COLOR,
  MENTAL_KEYS,
  relativeDay,
  REPEAT_LABEL,
} from "../lib/format";
import { t, locale, tServer } from "../lib/i18n";
import "../styles/mental.css";

// Drop-down filters (backend: services/responsibilityFilter.js); they live in the address bar with the category
const FILTERS = ["owner", "source", "due", "status"];
const SOURCES = [
  ["person", "Added by people"],
  ["delegation", "Follow-ups on assigned chores"],
];
const DUE = [
  ["overdue", "Overdue"],
  ["next7", "Next 7 days"],
  ["repeating", "Repeating"],
  ["ongoing", "Ongoing"],
];
const STATUSES = [
  ["done", "Done"],
  ["all", "Active and done"],
];

function when(r) {
  if (r.repeat !== "none" && r.deadline) {
    const day = new Date(r.deadline).toLocaleDateString(locale(), { weekday: "long" });
    return r.repeat === "weekly" ? t("Every {day}", { day }) : REPEAT_LABEL[r.repeat];
  }
  if (r.repeat !== "none") return REPEAT_LABEL[r.repeat];
  if (r.deadline) {
    const rel = relativeDay(r.deadline, false);
    const date = new Date(r.deadline).toLocaleDateString(locale(), {
      weekday: "short",
      month: "short",
      day: "numeric",
    });
    return [t("Today"), t("Tomorrow")].includes(rel) ? `${rel}, ${date.split(", ")[1]}` : date;
  }
  return t("Ongoing");
}

function relatedText(r) {
  if (r.source === "delegation" && r.relatedTask) {
    const creator = r.relatedTask.createdBy?.name;
    const by = creator ? `${t("Created by {name}", { name: firstName(creator) })} · ` : "";
    return `${by}${t("Assigned to {name}", { name: firstName(r.relatedTask.assignee?.name || t("someone")) })} · ${t("added automatically")}`;
  }
  if (r.relatedTask) {
    const separate = r.relatedTask.assignee && r.relatedTask.assignee.id !== r.owner?.id;
    const creator = r.relatedTask.createdBy?.name;
    const by = creator ? ` · ${t("created by {name}", { name: firstName(creator) })}` : "";
    return `${t("Related chore: {title}", { title: r.relatedTask.title })}${by} · ${separate ? t("Separate assignment") : t("Same owner")}`;
  }
  return t("No linked chore");
}

export default function MentalLoad() {
  const [params, setParams] = useSearchParams();
  const { user, family } = useAuth();
  const members = family?.members || [];
  const category = params.get("category") || "";
  const filters = Object.fromEntries(FILTERS.map(k => [k, params.get(k) || ""]));
  // Everyone starts with their own responsibilities; "owner=all" shows the whole family's
  const ownerChoice = filters.owner || user?.id || "";
  filters.owner = ownerChoice === "all" ? "" : ownerChoice;
  const owner = filters.owner;
  const mine = owner === user?.id;
  const [q, setQ] = useState(params.get("q") || "");
  const [debounced, setDebounced] = useState(q);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(q), 250);
    return () => clearTimeout(timer);
  }, [q]);
  const filtering = Boolean(category || debounced || (params.get("owner") && params.get("owner") !== user?.id) || FILTERS.some(k => k !== "owner" && filters[k]));
  const qs = new URLSearchParams({
    ...(category && { category }),
    ...Object.fromEntries(Object.entries(filters).filter(([, v]) => v)),
    ...(debounced && { q: debounced }),
  });
  const { data, error, loading, reload } = useApi(`/responsibilities?${qs}`);
  const [toast, showToast] = useToast();
  const [showBalance, setShowBalance] = useState(false);
  const ownerName = owner && members.find(m => m.id === owner)?.name;

  const clearFilters = () => {
    setQ("");
    setParams(new URLSearchParams(), { replace: true });
  };

  const setParam = (k, v) => {
    const p = new URLSearchParams(params);
    if (v) p.set(k, v);
    else p.delete(k);
    setParams(p, { replace: true });
  };

  async function complete(r) {
    try {
      await patch(`/responsibilities/${r.id}`, { status: "done" });
      showToast(
        r.repeat !== "none"
          ? t("Done for now — rolled forward to next time.")
          : t("Wrapped up. Thank you for carrying it.")
      );
      reload();
    } catch (err) {
      showToast(err.message);
    }
  }

  async function remove(r) {
    if (!window.confirm(t("Delete “{title}”?", { title: r.title }))) return;
    try {
      await del(`/responsibilities/${r.id}`);
      reload();
    } catch (err) {
      showToast(err.message);
    }
  }

  const counts = data?.counts;
  const list = data?.responsibilities || [];
  // Your own (default) view is empty, but the family has responsibilities: offer everyone's
  const nothingOfMine = mine && !filtering && counts?.total > 0;

  return (
    <>
      <Topbar crumb="Mental load" />

      <div className="mental-toolbar">
        <Link to="/app/mental-load/new" className="dash-button">
          {t("+ Add responsibility")}
        </Link>
      </div>

      {/* INTRODUCTION */}
      {/* <section className="mental-intro">
        <h2>{t('It\'s more than getting things done.')}</h2>
        <p>{t('Planning meals isn\'t the same as cooking dinner. Remembering appointments isn\'t the same as driving there. Make the thinking visible, then decide who owns it.')}</p>
      </section> */}

      {/* CATEGORY STATISTICS (click to filter) */}
      <section className="mental-stat-grid">
        {MENTAL_KEYS.map(k => (
          <button
            key={k}
            type="button"
            aria-pressed={category === k}
            className={`mental-stat mental-color-${MENTAL_COLOR[k]} ${category === k ? "selected" : ""}`}
            onClick={() => setParam("category", category === k ? "" : k)}
          >
            <strong>{counts ? counts.byCategory[k] : "–"}</strong>
            <h3>{MENTAL[k].label}</h3>
            <span>{MENTAL[k].blurb}</span>
          </button>
        ))}
      </section>

      {/* RESPONSIBILITIES HEADER */}
      <div className="mental-section-heading">
        <h2>
          {mine
            ? t("Your responsibilities")
            : ownerName
              ? t("{name}’s responsibilities", { name: firstName(ownerName) })
              : t("Shared responsibilities")}
        </h2>
        <button
          type="button"
          className="dash-button dash-button-white"
          onClick={() => setShowBalance(!showBalance)}
        >
          {showBalance ? t("Hide balance") : t("View balance →")}
        </button>
      </div>

      {/* FAMILY BALANCE */}
      {showBalance && counts && (
        <section className="dash-panel mental-balance">
          <h2>{t("Responsibility distribution")}</h2>
          {members.map(m => {
            const count = counts.byOwner[m.id] || 0;
            const percentage = counts.total ? Math.round((count / counts.total) * 100) : 0;
            return (
              <div key={m.id} className="mental-balance-row">
                <div className="mental-balance-label">
                  <strong>{m.name}</strong>
                  <span>
                    {t("{count} responsibilities · {percentage}%", { count, percentage })}
                  </span>
                </div>
                <div className="mental-balance-track">
                  <div className="mental-balance-fill" style={{ width: `${percentage}%` }} />
                </div>
              </div>
            );
          })}
          <p className="mental-muted">
            {t("Distribution by number of responsibilities.")}{" "}
            <Link to="/app/analytics">{t("See the full effort balance →")}</Link>
          </p>
        </section>
      )}

      {/* ACTIVE FILTERS */}
      {category && (
        <div className="mental-filter">
          <span>{t("Showing: {label}", { label: MENTAL[category].label })}</span>
          <button type="button" onClick={() => setParam("category", "")}>
            {t("Clear filter ×")}
          </button>
        </div>
      )}
      {/* SEARCH AND FILTERS */}
      <section className="mental-filter-panel">
        <div className="mental-search">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
            <circle cx="10" cy="10" r="6" />
            <path d="M15 15L21 21" />
          </svg>
          <input type="search" aria-label={t("Search responsibilities")} placeholder={t("Search responsibilities or people")}
            value={q} onChange={e => setQ(e.target.value)} />
        </div>
        <div className="mental-dropdowns">
          <Select variant="round" size="sm" className={params.get("owner") && params.get("owner") !== user?.id ? "mental-dropdown-on" : ""} label={t("Person")}
            value={ownerChoice} onChange={v => setParam("owner", v === user?.id ? "" : v)}
            options={[{ value: "all", label: t("Anyone") }, ...memberOptions(members)]} />
          <Select variant="round" size="sm" className={filters.source ? "mental-dropdown-on" : ""} label={t("Type")}
            value={filters.source} onChange={v => setParam("source", v)}
            options={[{ value: "", label: t("Any type") }, ...SOURCES.map(([value, label]) => ({ value, label: t(label) }))]} />
          <Select variant="round" size="sm" className={filters.due ? "mental-dropdown-on" : ""} label={t("When")}
            value={filters.due} onChange={v => setParam("due", v)}
            options={[{ value: "", label: t("Any time") }, ...DUE.map(([value, label]) => ({ value, label: t(label) }))]} />
          <Select variant="round" size="sm" className={filters.status ? "mental-dropdown-on" : ""} label={t("Status")}
            value={filters.status} onChange={v => setParam("status", v)}
            options={[{ value: "", label: t("Active") }, ...STATUSES.map(([value, label]) => ({ value, label: t(label) }))]} />
          {filtering && (
            <button type="button" className="mental-clear" onClick={clearFilters}>{t("Clear filters")}</button>
          )}
        </div>
      </section>

      <ErrorBox error={error} />
      {loading && !data && <Loader />}

      {/* RESPONSIBILITIES LIST */}
      <section className="mental-list">
        {list.map(r => (
          <article key={r.id} className="mental-card">
            <div className="mental-card-header">
              <div className="mental-card-main">
                <span className="mental-category">{MENTAL[r.category].label}</span>
                <Link to={`/app/mental-load/${r.id}/edit`} className="mental-card-title">
                  {r.source === "delegation" ? tServer(r.title) : r.title}
                </Link>
                <div className="mental-card-details">
                  <span>
                    {t("Owner:")} {firstName(r.owner?.name || "—")}
                  </span>
                  <span>·</span>
                  <span>{when(r)}</span>
                </div>
              </div>

              <div className="mental-card-actions">
                {r.status !== "done" && (
                  <button
                    type="button"
                    className="mental-done-button"
                    onClick={() => complete(r)}
                    title={t("Mark as done")}
                  >
                    {t("✓ Done")}
                  </button>
                )}
                <Link
                  to={`/app/mental-load/${r.id}/edit`}
                  className="mental-icon-button"
                  aria-label={t("Edit responsibility")}
                  title={t("Edit responsibility")}
                >
                  <svg
                    width="18"
                    height="18"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.7"
                  >
                    <path d="M12 20H21" />
                    <path d="M16 3L21 8L8 21H3V16Z" />
                  </svg>
                </Link>
                <button
                  type="button"
                  className="mental-icon-button mental-delete"
                  aria-label={t("Delete responsibility")}
                  title={t("Delete responsibility")}
                  onClick={() => remove(r)}
                >
                  <svg
                    width="18"
                    height="18"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.7"
                  >
                    <path d="M3 6H21M9 6V3H15V6" />
                    <path d="M5 6L6 21H18L19 6M10 10V17M14 10V17" />
                  </svg>
                </button>
              </div>
            </div>

            <div className={`mental-related mental-color-${MENTAL_COLOR[r.category]}`}>
              {r.relatedTask ? (
                <Link to={`/app/tasks/${r.relatedTask.id}`}>{relatedText(r)}</Link>
              ) : (
                relatedText(r)
              )}
            </div>
          </article>
        ))}

        {data && list.length === 0 && nothingOfMine && (
          <div className="dash-panel mental-empty">
            <h2>{t("Nothing on your list right now")}</h2>
            <p>{t("You don’t own any responsibilities yet. See what the rest of the family is carrying, or take one on.")}</p>
            <button type="button" className="dash-button" onClick={() => setParam("owner", "all")}>{t("See everyone’s")}</button>
          </div>
        )}
        {data && list.length === 0 && !nothingOfMine && (
          <div className="dash-panel mental-empty">
            <h2>{filtering ? t("No responsibilities found") : t("No responsibilities here yet")}</h2>
            <p>
              {filtering
                ? t("Try changing the search or the filters.")
                : t("Add the planning, remembering or coordinating someone is quietly doing — or change the filter.")}
            </p>
            {filtering ? (
              <button type="button" className="dash-button" onClick={clearFilters}>{t("Clear filters")}</button>
            ) : (
              <Link to="/app/mental-load/new" className="dash-button">
                {t("+ Add responsibility")}
              </Link>
            )}
          </div>
        )}
      </section>

      {counts && list.length > 0 && (
        <p className="mental-muted">
          {t("Showing {shown} of {total} responsibilities", {
            shown: list.length,
            total: counts.total,
          })}
          {members.some(m => counts.byOwner[m.id]) &&
            ` · ${members
              .filter(m => counts.byOwner[m.id])
              .map(m => `${firstName(m.name)} ${counts.byOwner[m.id]}`)
              .join(" / ")}`}
        </p>
      )}
      {toast}
    </>
  );
}
