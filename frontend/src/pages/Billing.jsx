import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Check, CreditCard, Gem, Printer } from "lucide-react";
import { Topbar } from "../components/Layout";
import { ErrorBox, Loader, useApi } from "../components/ui";
import { kzt, PremiumBadge } from "../components/Premium";
import { useAuth } from "../lib/auth";
import { get, post } from "../lib/api";
import { firstName, longDate } from "../lib/format";
import { t, dayFirstLocale } from "../lib/i18n";

const fmt = d =>
  new Date(d).toLocaleDateString(dayFirstLocale(), {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
const daysLeft = d => Math.max(0, Math.ceil((new Date(d) - Date.now()) / 86400000));

/** Loads Halyk's payment widget script once. */
function loadScript(src) {
  return new Promise((resolve, reject) => {
    if (window.halyk && document.querySelector(`script[src="${src}"]`)) return resolve();
    const s = document.createElement("script");
    s.src = src;
    s.onload = () => (window.halyk ? resolve() : reject(new Error(t("Halyk ePay did not load."))));
    s.onerror = () =>
      reject(
        new Error(
          t("Could not load the Halyk ePay payment window. Check your connection and try again.")
        )
      );
    document.head.appendChild(s);
  });
}

function TestModeNote({ env }) {
  if (!env || env === "prod") return null;
  return (
    <div className="test-note" role="note">
      <b>
        {t("Test mode")}
        {env === "mock"
          ? t(" · built-in Halyk ePay simulator")
          : t(" · Halyk ePay test environment")}
        .
      </b>{" "}
      {t("No real money is charged.")}
      {env === "test" && t(" Use a Halyk test card on the payment page.")}
    </div>
  );
}

function StatusBadge({ status }) {
  const label = { paid: "Paid", failed: "Not completed", pending: "Processing" }[status];
  return <span className={`pay-status ${status}`}>{t(label)}</span>;
}

export default function Billing() {
  const { user, family, refreshFamily } = useAuth();
  const { data, error, loading } = useApi("/billing");
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [payError, setPayError] = useState(null);

  useEffect(() => {
    if (data) refreshFamily();
    // keep the plan shown in the sidebar in sync
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data]);

  const premium = data?.plans.find(p => p.id === "premium");
  const free = data?.plans.find(p => p.id === "free");
  const plan = data?.plan;

  // Create the payment on the server, then open Halyk ePay with the one-time token.
  async function pay() {
    setPayError(null);
    setBusy(true);
    try {
      const { widgetUrl, paymentObject } = await post("/billing/checkout");
      await loadScript(widgetUrl);
      window.halyk.pay(paymentObject); // goes to Halyk's secure payment page
    } catch (err) {
      setPayError(err);
      setBusy(false);
    }
  }

  return (
    <>
      <Topbar crumb="Plan & billing" />
      <div className="row-between" style={{ marginBottom: 24, flexWrap: "wrap" }}>
        <div>
          <h1 className="h2" style={{ fontSize: 28 }}>
            {t("Plan & billing")}
          </h1>
          {/* <p className="small muted" style={{ marginTop: 6 }}>{t('One plan covers everyone in {family}. Start free, upgrade when you want deeper insight.', { family: family?.name || t('your family') })}</p> */}
        </div>
      </div>

      <ErrorBox error={error} />
      {loading && !data && <Loader />}
      {data && (
        <div className="stack-lg">
          <TestModeNote env={data.provider.env} />

          <section className={`card plan-status ${plan.isPremium ? "tone-olive" : "tone-sand"}`}>
            <div className="stack-sm">
              <span className="eyebrow">{t("Current plan")}</span>
              <div className="row" style={{ gap: 10 }}>
                <span className="h2" style={{ fontSize: 26 }}>
                  {plan.isPremium ? t("Premium") : t("Free")}
                </span>
                {plan.isPremium && <PremiumBadge />}
              </div>
              <p className="small">
                {plan.isPremium
                  ? t("Active until {date} · days left: {n}. Every family member has Premium.", {
                      date: fmt(plan.premiumUntil),
                      n: daysLeft(plan.premiumUntil),
                    })
                  : t(
                      "Basic tasks, family groups, reminders and statistics are free for every family."
                    )}
              </p>
            </div>
          </section>

          <section className="grid-2">
            <article className="plan-card tone-white">
              <div className="stack-sm">
                <span className="h3">{t(free.name)}</span>
                <span className="plan-price">{kzt(0)}</span>
                <span className="small muted">{t("For every family, forever")}</span>
              </div>
              <ul className="check-list">
                {free.features.map(f => (
                  <li key={f}>
                    <Check size={15} /> {t(f)}
                  </li>
                ))}
              </ul>
              {!plan.isPremium && (
                <span className="pill tiny semibold" style={{ alignSelf: "flex-start" }}>
                  {t("Your current plan")}
                </span>
              )}
            </article>

            <article className="plan-card tone-olive">
              <div className="stack-sm">
                <span className="h3 row" style={{ gap: 8 }}>
                  <Gem size={18} /> {t(premium.name)}
                </span>
                <span className="plan-price">
                  {kzt(premium.priceKzt)}{" "}
                  <small>{t("/ {periodDays} days", { periodDays: premium.periodDays })}</small>
                </span>
                <span className="small">{t("Everything in Free, plus:")}</span>
              </div>
              <ul className="check-list">
                {premium.features.map(f => (
                  <li key={f}>
                    <Check size={15} /> {t(f)}
                  </li>
                ))}
              </ul>
              <p className="tiny" style={{ lineHeight: 1.5 }}>
                {t(
                  "Advanced analytics: 30-day trends, each person’s share of effort and your balance score. AI: the assistant and personal recommendations. Reports: download everything as a spreadsheet."
                )}
              </p>
              {data.canManage ? (
                !open && (
                  <button
                    className="btn btn-dark"
                    style={{ alignSelf: "flex-start" }}
                    onClick={() => setOpen(true)}
                  >
                    {plan.isPremium
                      ? t("Extend by {n} days", { n: premium.periodDays })
                      : t("Upgrade to Premium")}
                  </button>
                )
              ) : (
                <p className="small semibold">
                  {t("Only a family admin can change the plan. Ask an admin to upgrade.")}
                </p>
              )}
            </article>
          </section>

          {open && data.canManage && (
            <section className="card checkout-panel">
              <div className="stack">
                <h2 className="h3">{t("Order summary")}</h2>
                <div className="sum">
                  <div>
                    <span>
                      {t("HomeSync Premium · {periodDays} days", {
                        periodDays: premium.periodDays,
                      })}
                    </span>
                    <span>{kzt(premium.priceKzt)}</span>
                  </div>
                  <div>
                    <span>{t("For")}</span>
                    <span>{family?.name}</span>
                  </div>
                  {plan.isPremium && (
                    <div>
                      <span>{t("New end date")}</span>
                      <span>
                        {fmt(
                          new Date(
                            new Date(plan.premiumUntil).getTime() + premium.periodDays * 86400000
                          )
                        )}
                      </span>
                    </div>
                  )}
                  <div>
                    <span>{t("Total")}</span>
                    <span>{kzt(premium.priceKzt)}</span>
                  </div>
                </div>
              </div>
              <div className="stack">
                <h2 className="h3">{t("Pay with Halyk ePay")}</h2>
                <p className="small" style={{ lineHeight: 1.5 }}>
                  {t(
                    "You’ll enter your card on Halyk ePay’s secure page and come straight back here. HomeSync never sees your card details. The receipt is sent to"
                  )}{" "}
                  <b>{user.email}</b>.
                </p>
                {!data.provider.configured && (
                  <div className="alert">
                    {t(
                      "Payments aren’t set up on this server yet (missing Halyk ePay credentials)."
                    )}
                  </div>
                )}
                <ErrorBox error={payError} />
                <div className="row" style={{ flexWrap: "wrap" }}>
                  <button
                    className="btn btn-dark"
                    onClick={pay}
                    disabled={busy || !data.provider.configured}
                  >
                    <CreditCard size={16} />{" "}
                    {busy
                      ? t("Opening Halyk ePay…")
                      : t("Pay {amount}", { amount: kzt(premium.priceKzt) })}
                  </button>
                  <button
                    className="btn btn-light"
                    onClick={() => {
                      setOpen(false);
                      setPayError(null);
                    }}
                    disabled={busy}
                  >
                    {t("Cancel")}
                  </button>
                </div>
              </div>
            </section>
          )}

          <section className="card stack">
            <h2 className="h3">{t("Payment history")}</h2>
            {data.payments.length === 0 ? (
              <p className="small muted">{t("No payments yet.")}</p>
            ) : (
              <div className="pay-table">
                <div className="pay-row head">
                  <span>{t("Date")}</span>
                  <span>{t("Description")}</span>
                  <span>{t("Paid by")}</span>
                  <span>{t("Amount")}</span>
                  <span>{t("Status")}</span>
                </div>
                {data.payments.map(p => (
                  <Link key={p.id} to={`/app/billing/result?payment=${p.id}`} className="pay-row">
                    <span>{fmt(p.paidAt || p.createdAt)}</span>
                    <span>
                      {t("Premium · {n} days", { n: p.periodDays })}
                      {p.periodEnd ? ` · ${t("until {date}", { date: fmt(p.periodEnd) })}` : ""}
                    </span>
                    <span>{p.paidBy ? firstName(p.paidBy.name) : "—"}</span>
                    <span>
                      {kzt(p.amount)}
                      {p.env !== "prod" ? ` ${t("(test)")}` : ""}
                    </span>
                    <span>
                      <StatusBadge status={p.status} />
                    </span>
                  </Link>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </>
  );
}

/** Halyk ePay sends people back here. The server checks the real status with Halyk. */
export function BillingResult() {
  const [params] = useSearchParams();
  const id = params.get("payment");
  const failed = params.get("failed") === "1";
  const { refreshFamily } = useAuth();
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!id) {
      setError(new Error(t("This link is missing a payment number.")));
      return undefined;
    }
    let stop = false;
    (async () => {
      for (let i = 0; i < 10 && !stop; i += 1) {
        try {
          // eslint-disable-next-line no-await-in-loop
          const r = await get(`/billing/payments/${id}${failed ? "?failed=1" : ""}`);
          if (stop) return;
          setResult(r);
          if (r.payment.status !== "pending") {
            if (r.payment.status === "paid") refreshFamily();
            return;
          }
        } catch (err) {
          if (!stop) setError(err);
          return;
        }
        // eslint-disable-next-line no-await-in-loop
        await new Promise(ok => setTimeout(ok, 3000));
      }
    })();
    return () => {
      stop = true;
    };
  }, [id, failed, refreshFamily]);

  const p = result?.payment;
  return (
    <>
      <Topbar crumb="Plan & billing / Payment" />
      <div className="result-wrap">
        {error && (
          <section className="card stack">
            <h1 className="h2">{t("We couldn’t find this payment")}</h1>
            <ErrorBox error={error} />
            <Link to="/app/billing" className="btn btn-dark" style={{ alignSelf: "flex-start" }}>
              {t("Back to Plan & billing")}
            </Link>
          </section>
        )}
        {!error && !p && <Loader label={t("Checking your payment with Halyk ePay…")} />}

        {p?.status === "paid" && (
          <section className="card tone-olive stack receipt" aria-live="polite">
            <PremiumBadge />
            <h1 className="h2" style={{ fontSize: 28 }}>
              {t("Payment received. Welcome to Premium!")}
            </h1>
            <p style={{ lineHeight: 1.5 }}>
              {t(
                "Your whole family now has advanced analytics, AI recommendations and report exports"
              )}
              {result.plan.premiumUntil
                ? ` ${t("until {date}", { date: fmt(result.plan.premiumUntil) })}`
                : ""}
              .
            </p>
            <dl className="receipt-list">
              <dt>{t("Order")}</dt>
              <dd>#{p.invoiceId}</dd>
              <dt>{t("Plan")}</dt>
              <dd>{t("HomeSync Premium · {periodDays} days", { periodDays: p.periodDays })}</dd>
              <dt>{t("Amount")}</dt>
              <dd>
                {kzt(p.amount)}
                {p.env !== "prod" ? t(" (test, not charged)") : ""}
              </dd>
              <dt>{t("Paid")}</dt>
              <dd>
                {p.paidAt ? longDate(p.paidAt) : "—"}
                {p.paidBy ? ` · ${p.paidBy.name}` : ""}
              </dd>
              {p.periodStart && (
                <>
                  <dt>{t("Covers")}</dt>
                  <dd>
                    {fmt(p.periodStart)} – {fmt(p.periodEnd)}
                  </dd>
                </>
              )}
              {p.reference && (
                <>
                  <dt>{t("Bank reference")}</dt>
                  <dd>{p.reference}</dd>
                </>
              )}
              <dt>{t("Paid with")}</dt>
              <dd>{t("Halyk ePay")}</dd>
            </dl>
            <div className="row noprint" style={{ flexWrap: "wrap" }}>
              <Link to="/app/analytics" className="btn btn-dark">
                {t("Open advanced analytics →")}
              </Link>
              <Link to="/app/ai/recommendations" className="btn btn-white">
                {t("Get AI recommendations")}
              </Link>
              <button className="btn btn-white" onClick={() => window.print()}>
                <Printer size={15} /> {t("Print receipt")}
              </button>
            </div>
          </section>
        )}

        {p?.status === "failed" && (
          <section className="card stack" aria-live="polite">
            <h1 className="h2" style={{ fontSize: 28 }}>
              {t("The payment didn’t go through")}
            </h1>
            <p className="muted" style={{ lineHeight: 1.5 }}>
              {t("No money was taken. You can try again whenever you’re ready.")}
            </p>
            <p className="tiny muted">{t("Order #{invoiceId}", { invoiceId: p.invoiceId })}</p>
            <Link to="/app/billing" className="btn btn-dark" style={{ alignSelf: "flex-start" }}>
              {t("Try again")}
            </Link>
          </section>
        )}

        {p?.status === "pending" && (
          <section className="card stack" aria-live="polite">
            <h1 className="h2" style={{ fontSize: 28 }}>
              {t("Still processing")}
            </h1>
            <p className="muted" style={{ lineHeight: 1.5 }}>
              {t(
                "Halyk ePay hasn’t confirmed this payment yet. This page keeps checking, and it’s safe to come back later: Premium switches on automatically once the bank confirms."
              )}
            </p>
            <p className="tiny muted">{t("Order #{invoiceId}", { invoiceId: p.invoiceId })}</p>
            <Link to="/app/billing" className="btn btn-white" style={{ alignSelf: "flex-start" }}>
              {t("Back to Plan & billing")}
            </Link>
          </section>
        )}
      </div>
    </>
  );
}
