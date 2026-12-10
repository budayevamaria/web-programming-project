import { useEffect, useRef, useState } from "react";
import { Link, NavLink, useNavigate } from "react-router-dom";
import { ArrowUp, Heart, Plus, RefreshCw, Sparkles } from "lucide-react";
import { Topbar, PageHead } from "../components/Layout";
import { Empty, ErrorBox, Loader, useApi } from "../components/ui";
import { useAuth } from "../lib/auth";
import { post } from "../lib/api";
import { firstName, longDate, MENTAL, MENTAL_KEYS } from "../lib/format";
import { EffortBars, MethodNote } from "./Analytics";
import { t as tr } from "../lib/i18n";

const TABS = [
  ["/app/ai", "AI Assistant", true],
  ["/app/ai/analysis", "Task Analysis"],
  ["/app/ai/workload", "Workload & Fairness"],
  ["/app/ai/recommendations", "AI Recommendations"],
];

function AiShell({ crumb, action, children }) {
  const { user } = useAuth();
  return (
    <>
      <Topbar crumb={crumb} />
      <PageHead
        title={
          <span className="row" style={{ gap: 12 }}>
            {tr("Hello, {firstName}!", { firstName: firstName(user.name) })}{" "}
            <Heart size={30} strokeWidth={2.2} />
          </span>
        }
        sub={`${longDate(new Date())} · ${tr("Let’s lighten today’s load.")}`}
        action={action}
      />
      <nav className="ai-tabs" aria-label={tr("AI workspace")}>
        {TABS.map(([to, label, end]) => (
          <NavLink key={to} to={to} end={end}>
            {to === "/app/ai" && <Sparkles size={14} />}
            {tr(label)}
          </NavLink>
        ))}
      </nav>
      {children}
    </>
  );
}

// ---------------------------------------------------------------- Assistant
const AGENT_LABELS = {
  analyze_household_tasks: "Task analysis",
  calculate_weekly_workload: "Workload calculation",
  analyze_workload_fairness: "Fairness analysis",
  recommend_fair_distribution: "Recommendations",
};

/** **bold** inside a line, as React text (no HTML injection). */
function inline(text) {
  return text
    .split(/(\*\*[^*]+\*\*)/g)
    .map((part, i) =>
      /^\*\*[^*]+\*\*$/.test(part) ? <strong key={i}>{part.slice(2, -2)}</strong> : part
    );
}

/** The agents answer in light Markdown: headings, bullet and numbered lists, bold. */
export function FormattedText({ text }) {
  const blocks = [];
  let list = null;
  const flush = () => {
    if (list) blocks.push(list);
    list = null;
  };
  text.split("\n").forEach((raw, i) => {
    const line = raw.trimEnd();
    const bullet = line.match(/^\s*[-*•]\s+(.*)/);
    const numbered = line.match(/^\s*(\d+)[.)]\s+(.*)/);
    const heading = line.match(/^#{1,4}\s+(.*)/);
    if (heading) {
      flush();
      blocks.push(
        <div key={i} className="md-h">
          {inline(heading[1].replace(/\*\*/g, ""))}
        </div>
      );
    } else if (bullet || (numbered && !/^[A-Z][A-Z\s&/-]+:?$/.test(numbered[2]))) {
      const type = bullet ? "ul" : "ol";
      if (!list || list.type !== type) {
        flush();
        list = { type, key: i, items: [] };
      }
      list.items.push(<li key={i}>{inline(bullet ? bullet[1] : numbered[2])}</li>);
    } else if (numbered) {
      flush(); // "1. SUMMARY" style section titles
      blocks.push(
        <div key={i} className="md-h">
          {inline(numbered[2])}
        </div>
      );
    } else if (line.trim()) {
      flush();
      blocks.push(<p key={i}>{inline(line)}</p>);
    } else {
      flush();
    }
  });
  flush();
  return (
    <div className="md">
      {blocks.map(b =>
        b.type === "ul" ? (
          <ul key={b.key}>{b.items}</ul>
        ) : b.type === "ol" ? (
          <ol key={b.key}>{b.items}</ol>
        ) : (
          b
        )
      )}
    </div>
  );
}

const STARTERS = [
  "What work are we not seeing?",
  "How is our workload shared?",
  "What could we try this week?",
];
let savedChat = null; // keeps the conversation while moving between AI tabs

export function AiAssistant() {
  const { user, family } = useAuth();
  const intro = {
    role: "assistant",
    content: tr(
      "Hi {name}, what’s on your mind?\nI can help you see the work behind the work — and find a way to share it that feels fair to everyone.",
      { name: firstName(user.name) }
    ),
  };
  const [messages, setMessages] = useState(savedChat || [intro]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [slow, setSlow] = useState(false);
  const ctx = useApi("/analysis");
  const endRef = useRef(null);

  useEffect(() => {
    savedChat = messages.length > 1 ? messages : null;
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [messages]);

  useEffect(() => {
    if (!busy) return undefined;
    const t = setTimeout(() => setSlow(true), 2500);
    return () => {
      clearTimeout(t);
      setSlow(false);
    };
  }, [busy]);

  async function send(text) {
    const content = text.trim();
    if (!content || busy) return;
    const next = [...messages, { role: "user", content }];
    setMessages(next);
    setInput("");
    setBusy(true);
    setError(null);
    try {
      const history = next.slice(1).map(({ role, content: c }) => ({ role, content: c }));
      const { reply, agents } = await post("/ai/chat", { messages: history });
      setMessages(m => [...m, { role: "assistant", content: reply, agents }]);
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }

  return (
    <AiShell
      crumb="AI Assistant"
      action={
        <button
          className="btn btn-dark"
          style={{ minWidth: 200 }}
          onClick={() => {
            savedChat = null;
            setMessages([intro]);
          }}
        >
          <Plus size={16} /> {tr("New conversation")}
        </button>
      }
    >
      <div className="split">
        <section className="card stack" style={{ padding: 28 }}>
          <div>
            <div className="row h4" style={{ gap: 8 }}>
              <Sparkles size={16} /> {tr("HomeSync AI")}
            </div>
            <div className="eyebrow" style={{ marginTop: 6 }}>
              {tr("Your household")}
              {"  ·  "}
              {messages.length > 1 ? tr("Conversation") : tr("New conversation")}
            </div>
          </div>
          <div className="chat" aria-live="polite">
            {messages.map((m, i) => (
              <div key={i} className={`bubble ${m.role === "user" ? "me" : "ai"}`}>
                <div className="who">{m.role === "user" ? tr("You") : tr("HomeSync AI")}</div>
                {m.role === "user" ? m.content : <FormattedText text={m.content} />}
                {m.agents?.length > 0 && (
                  <div
                    className="agent-trail"
                    title={tr("HomeSync Manager asked these specialist agents")}
                  >
                    <Sparkles size={12} /> {m.agents.map(a => tr(AGENT_LABELS[a]) || a).join(" · ")}
                  </div>
                )}
              </div>
            ))}
            {busy && (
              <div className="bubble ai">
                <span className="typing">
                  <i />
                  <i />
                  <i />
                </span>
                {slow && (
                  <div className="tiny muted" style={{ marginTop: 8 }}>
                    {tr(
                      "HomeSync agents are looking at your household’s chores and responsibilities… this can take up to a minute."
                    )}
                  </div>
                )}
              </div>
            )}
            <ErrorBox error={error} />
            <div ref={endRef} />
          </div>
          <form
            className="composer"
            onSubmit={e => {
              e.preventDefault();
              send(input);
            }}
          >
            <input
              value={input}
              onChange={e => setInput(e.target.value)}
              placeholder={tr("Ask about tasks, planning or sharing the load…")}
              aria-label={tr("Message")}
              maxLength={2000}
            />
            <button
              className="btn btn-dark btn-sm"
              disabled={busy || !input.trim()}
              aria-label={tr("Send")}
            >
              <ArrowUp size={16} />
            </button>
          </form>
          <p className="tiny muted">
            {tr("AI suggestions are a starting point. Your family decides what changes.")}
          </p>
        </section>

        <aside className="stack">
          {/* <div className="card tone-mist stack" style={{ boxShadow: 'none' }}>
            <h2 className="h3">{tr('Your home, in context')}</h2>
            <div>
              <div className="semibold">{family?.name}</div>
              <div className="small muted">{family?.members.map((m) => firstName(m.name)).join(' · ')}</div>
            </div>
            <div className="grid-2" style={{ gap: 10 }}>
              <div className="stat tone-white" style={{ padding: 14 }}>
                <span className="stat-value" style={{ fontSize: 26 }}>{ctx.data?.activeChores ?? '–'}</span>
                <span className="tiny">{tr('active chores')}</span>
              </div>
              <div className="stat tone-white" style={{ padding: 14 }}>
                <span className="stat-value" style={{ fontSize: 26 }}>{ctx.data?.responsibilities ?? '–'}</span>
                <span className="tiny">{tr('mental-load responsibilities')}</span>
              </div>
            </div>
          </div> */}
          <div className="card stack-sm">
            <h2 className="h4" style={{ marginBottom: 6 }}>
              {tr("Start with a question")}
            </h2>
            {STARTERS.map(s => (
              <button key={s} className="suggestion" onClick={() => send(tr(s))} disabled={busy}>
                {tr(s)}
              </button>
            ))}
            <p className="tiny muted" style={{ marginTop: 6 }}>
              {tr("Suggestions use your household’s recorded tasks and responsibilities.")}
            </p>
          </div>
        </aside>
      </div>
    </AiShell>
  );
}

// ---------------------------------------------------------------- Task analysis
export function TaskAnalysis() {
  const { data, error, loading } = useApi("/analysis");
  return (
    <AiShell
      crumb="Task analysis"
      action={
        <Link to="/app/ai" className="btn btn-dark" style={{ minWidth: 200 }}>
          <Plus size={16} /> {tr("New conversation")}
        </Link>
      }
    >
      <ErrorBox error={error} />
      {loading && !data && <Loader />}
      {data && (
        <div className="stack-lg">
          <section className="grid-3">
            <div className="stat tone-olive">
              <span className="stat-value">{data.activeChores}</span>
              <span className="stat-label">{tr("Active physical chores")}</span>
            </div>
            <div className="stat tone-lavender">
              <span className="stat-value">{data.responsibilities}</span>
              <span className="stat-label">{tr("Mental-load responsibilities")}</span>
            </div>
            <div className="stat tone-mist">
              <span className="stat-value">{data.kinds}</span>
              <span className="stat-label">{tr("Kinds of invisible work")}</span>
            </div>
          </section>

          <section className="card stack">
            {/* <div>
              <h2 className="h3">{tr("The task is only part of the story.")}</h2>
              <p className="small muted" style={{ marginTop: 6 }}>
                {tr(
                  "A sample of your recorded chores and responsibilities. Doing and thinking can belong to different people."
                )}
              </p>
            </div> */}
            {data.rows.length === 0 ? (
              <Empty>
                {tr("Add some mental-load responsibilities to see the work behind your chores.")}
              </Empty>
            ) : (
              <div className="task-table" style={{ gap: 10 }}>
                <div className="task-head" style={{ gridTemplateColumns: "1.2fr 1.4fr 1.4fr" }}>
                  <span>{tr("Household task")}</span>
                  <span>{tr("Physical work")}</span>
                  <span>{tr("Mental load")}</span>
                </div>
                {data.rows.map(r => (
                  <Link
                    key={r.id}
                    to={`/app/mental-load/${r.id}/edit`}
                    className="task-row"
                    style={{
                      gridTemplateColumns: "1.2fr 1.4fr 1.4fr",
                      boxShadow: "none",
                      background: "var(--bg)",
                    }}
                  >
                    <span className="t">{r.area}</span>
                    <span className="small">
                      {r.physical ? (
                        `${r.physical.title} · ${r.physical.separate ? tr("Separate task") : r.physical.assignee}`
                      ) : (
                        <span className="muted">{tr("No linked chore")}</span>
                      )}
                    </span>
                    <span className="small">
                      <span
                        className="tiny semibold"
                        style={{ display: "block", color: "var(--muted)" }}
                      >
                        {MENTAL[r.category].label.toUpperCase()}
                      </span>
                      {r.mental.owner}
                    </span>
                  </Link>
                ))}
              </div>
            )}
            <p className="tiny muted">
              {tr(
                "Physical chores and mental-load responsibilities are counted separately, so the thinking never disappears inside the doing."
              )}
            </p>
          </section>

          <section className="stack">
            {/* <h2 className="h2">{tr("Make the invisible work visible.")}</h2> */}
            <div className="grid-4">
              {MENTAL_KEYS.map(k => (
                <div key={k} className={`cat-tile tone-${MENTAL[k].tone}`}>
                  <span className="n">{data.mentalByCategory[k]}</span>
                  <span className="h4">{MENTAL[k].label}</span>
                  <span className="tiny muted">{MENTAL[k].blurb}</span>
                </div>
              ))}
            </div>
            <p className="tiny muted">
              {tr("Counts reflect recorded assignments, not how hard anyone is working.")}
            </p>
          </section>
        </div>
      )}
    </AiShell>
  );
}

// ---------------------------------------------------------------- Workload & fairness
export function Workload() {
  const { data, error, loading } = useApi("/analytics?days=7");
  const navigate = useNavigate();
  const totalChores = data?.members.reduce((a, m) => a + m.activeChores, 0) || 0;
  const totalResp = data?.summary.activeResponsibilities || 0;
  const top = data?.members[0];

  return (
    <AiShell
      crumb="Workload & fairness"
      action={
        <Link to="/app/ai" className="btn btn-dark" style={{ minWidth: 200 }}>
          <Plus size={16} /> {tr("New conversation")}
        </Link>
      }
    >
      <ErrorBox error={error} />
      {loading && !data && <Loader />}
      {data && (
        <div className="stack-lg">
          <section className="grid-3">
            {data.members.slice(0, 3).map((m, i) => (
              <div key={m.id} className={`stat tone-${["lavender", "olive", "mist"][i]}`}>
                <span className="stat-value">{m.share}%</span>
                <span className="stat-label">
                  {tr("{firstName} · estimated effort", { firstName: firstName(m.name) })}
                </span>
              </div>
            ))}
          </section>

          <section className="grid-2">
            <div className="card stack">
              <div>
                <h2 className="h3">{tr("Physical work")}</h2>
                <p className="small muted" style={{ marginTop: 6 }}>
                  {tr("Share of {totalChores} active chores", { totalChores })}
                </p>
              </div>
              {data.members.map(m => (
                <div key={m.id} className="bar-row">
                  <span
                    className="small semibold"
                    style={{ whiteSpace: "pre" }}
                  >{`${firstName(m.name)}  ·  ${tr("{n} chores", { n: m.activeChores })}`}</span>
                  <div className="stacked">
                    <div
                      style={{
                        width: `${totalChores ? (m.activeChores / totalChores) * 100 : 0}%`,
                        background: "var(--olive)",
                      }}
                    />
                  </div>
                </div>
              ))}
              <p className="tiny muted">{tr("Chore counts do not measure time or intensity.")}</p>
            </div>
            <div className="card stack">
              <div>
                <h2 className="h3">{tr("Mental load")}</h2>
                <p className="small muted" style={{ marginTop: 6 }}>
                  {tr("Share of {totalResp} recorded responsibilities", { totalResp })}
                </p>
              </div>
              {data.members.map(m => (
                <div key={m.id} className="bar-row">
                  <span
                    className="small semibold"
                    style={{ whiteSpace: "pre" }}
                  >{`${firstName(m.name)}  ·  ${tr("{n} responsibilities", { n: m.responsibilities })}`}</span>
                  <div className="stacked">
                    <div
                      style={{
                        width: `${totalResp ? (m.responsibilities / totalResp) * 100 : 0}%`,
                        background: "var(--lavender)",
                      }}
                    />
                  </div>
                </div>
              ))}
              <p className="tiny muted">
                {tr("Mental load includes planning, remembering, organizing and coordinating.")}
              </p>
            </div>
          </section>

          <section className="card stack">
            <h2 className="h3">{tr("Estimated effort, both kinds together")}</h2>
            <EffortBars members={data.members} />
          </section>

          {top && data.members.length > 1 && (
            <section className="card tone-sand stack" style={{ boxShadow: "none" }}>
              {/* <h2 className="h3">{tr("Fair doesn’t have to mean equal.")}</h2> */}
              <p style={{ lineHeight: 1.5 }}>
                {tr(
                  "{firstName} carries {share}% of estimated household effort and owns {responsibilities} of {totalResp} mental-load responsibilities. If that matches everyone’s time and energy this week, great. If not, it’s worth a conversation.",
                  {
                    firstName: firstName(top.name),
                    share: top.share,
                    responsibilities: top.responsibilities,
                    totalResp,
                  }
                )}
              </p>
              <button
                className="btn btn-white"
                style={{ alignSelf: "flex-start" }}
                onClick={() => navigate("/app/ai/recommendations")}
              >
                <Sparkles size={14} /> {tr("See suggestions")}
              </button>
            </section>
          )}

          <div className="stack-sm">
            <span className="small semibold">{tr("About these numbers")}</span>
            <MethodNote method={data.method} />
          </div>
        </div>
      )}
    </AiShell>
  );
}

// ---------------------------------------------------------------- Recommendations
const REC_LABEL = { mental: "Mental load", physical: "Physical work", routine: "Shared routine" };
const REC_TONE = { mental: "tone-lavender", physical: "tone-olive", routine: "tone-mist" };

function actionHref(a = {}) {
  const p = new URLSearchParams();
  if (a.kind === "invite") return "/app/family/invite";
  if (a.kind === "responsibility") {
    if (a.title) p.set("title", a.title);
    if (a.category) p.set("category", a.category);
    if (a.ownerId) p.set("owner", a.ownerId);
    if (a.repeat) p.set("repeat", a.repeat);
    return `/app/mental-load/new?${p}`;
  }
  if (a.assigneeId) p.set("assignee", a.assigneeId);
  if (a.title) p.set("title", a.title);
  return `/app/tasks/new?${p}`;
}

export function Recommendations() {
  const { data, error, loading, reload } = useApi("/ai/recommendations");
  return (
    <AiShell
      crumb="AI recommendations"
      action={
        <button
          className="btn btn-dark"
          style={{ minWidth: 200 }}
          onClick={reload}
          disabled={loading}
        >
          <RefreshCw size={15} /> {tr("New suggestions")}
        </button>
      }
    >
      <ErrorBox error={error} />
      {loading && <Loader label={tr("Thinking about your household…")} />}
      {data && !loading && (
        <div className="stack-lg">
          <section className="card stack-sm" style={{ padding: 28 }}>
            {/* <h2 className="h2" style={{ fontSize: 26 }}>
              {tr("A lighter load starts with a conversation.")}
            </h2> */}
            <p className="muted" style={{ lineHeight: 1.5 }}>
              {data.context
                ? `${tr("{name} carries {share}% of estimated effort.", { name: firstName(data.context.name), share: data.context.share })} ${tr("These suggestions focus on small changes your family can try together.")}`
                : tr("These suggestions focus on small changes your family can try together.")}
            </p>
            <p className="eyebrow" style={{ marginTop: 6 }}>
              {tr("Based on your recorded chores and responsibilities")}
            </p>
          </section>

          {data.recommendations.map((r, i) => (
            <article key={i} className="rec">
              <span className="num">{String(i + 1).padStart(2, "0")}</span>
              <div className="stack-sm">
                <span
                  className={`pill ${REC_TONE[r.type]}`}
                  style={{
                    alignSelf: "flex-start",
                    fontSize: 10,
                    fontWeight: 600,
                    padding: "5px 10px",
                  }}
                >
                  {tr(REC_LABEL[r.type]).toUpperCase()}
                </span>
                <h3 className="h3" style={{ fontSize: 19 }}>
                  {r.title}
                </h3>
                <p className="small" style={{ lineHeight: 1.5 }}>
                  {r.body}
                </p>
                <p className="tiny muted">{tr("Why: {why}", { why: r.why })}</p>
              </div>
              <div className="stack-sm" style={{ alignItems: "flex-end" }}>
                <Link to={actionHref(r.action)} className="btn btn-dark btn-sm">
                  <Plus size={14} />{" "}
                  {r.action?.kind === "invite"
                    ? tr("Invite member")
                    : r.action?.kind === "responsibility"
                      ? tr("Create responsibility")
                      : tr("Create task")}
                </Link>
                <span className="tiny muted">{tr("Suggestion only")}</span>
              </div>
            </article>
          ))}

          {/* <section className="card tone-mist stack-sm" style={{ boxShadow: "none" }}>
            <h2 className="h4">{tr("Your family stays in control.")}</h2>
            <p className="small">
              {tr(
                "Nothing is reassigned automatically. Agree on any change together, then update it in HomeSync."
              )}
            </p>
            {data.source === "rules" && (
              <p className="tiny muted">
                {tr(
                  "Generated from your household data. Add an OpenAI API key on the server for AI-written suggestions."
                )}
              </p>
            )}
          </section> */}
        </div>
      )}
    </AiShell>
  );
}
