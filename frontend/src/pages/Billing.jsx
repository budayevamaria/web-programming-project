import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Check, CreditCard, Gem, Printer } from 'lucide-react';
import { Topbar } from '../components/Layout';
import { ErrorBox, Loader, useApi } from '../components/ui';
import { kzt, PremiumBadge } from '../components/Premium';
import { useAuth } from '../lib/auth';
import { get, post } from '../lib/api';
import { firstName, longDate } from '../lib/format';

const fmt = (d) => new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
const daysLeft = (d) => Math.max(0, Math.ceil((new Date(d) - Date.now()) / 86400000));

/** Loads Halyk's payment widget script once. */
function loadScript(src) {
  return new Promise((resolve, reject) => {
    if (window.halyk && document.querySelector(`script[src="${src}"]`)) return resolve();
    const s = document.createElement('script');
    s.src = src;
    s.onload = () => (window.halyk ? resolve() : reject(new Error('Halyk ePay did not load.')));
    s.onerror = () => reject(new Error('Could not load the Halyk ePay payment window. Check your connection and try again.'));
    document.head.appendChild(s);
  });
}

function TestModeNote({ env }) {
  if (!env || env === 'prod') return null;
  return (
    <div className="test-note" role="note">
      <b>Test mode{env === 'mock' ? ' · built-in Halyk ePay simulator' : ' · Halyk ePay test environment'}.</b> No real money is charged.
      {env === 'test' && ' Use a Halyk test card on the payment page.'}
    </div>
  );
}

function StatusBadge({ status }) {
  const label = { paid: 'Paid', failed: 'Not completed', pending: 'Processing' }[status];
  return <span className={`pay-status ${status}`}>{label}</span>;
}

export default function Billing() {
  const { user, family, refreshFamily } = useAuth();
  const { data, error, loading } = useApi('/billing');
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [payError, setPayError] = useState(null);

  useEffect(() => {
    if (data) refreshFamily();
    // keep the plan shown in the sidebar in sync
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data]);

  const premium = data?.plans.find((p) => p.id === 'premium');
  const free = data?.plans.find((p) => p.id === 'free');
  const plan = data?.plan;

  // Create the payment on the server, then open Halyk ePay with the one-time token.
  async function pay() {
    setPayError(null);
    setBusy(true);
    try {
      const { widgetUrl, paymentObject } = await post('/billing/checkout');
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
      <div className="row-between" style={{ marginBottom: 24, flexWrap: 'wrap' }}>
        <div>
          <h1 className="h2" style={{ fontSize: 28 }}>Plan & billing</h1>
          <p className="small muted" style={{ marginTop: 6 }}>One plan covers everyone in {family?.name || 'your family'}. Start free, upgrade when you want deeper insight.</p>
        </div>
      </div>

      <ErrorBox error={error} />
      {loading && !data && <Loader />}
      {data && (
        <div className="stack-lg">
          <TestModeNote env={data.provider.env} />

          <section className={`card plan-status ${plan.isPremium ? 'tone-olive' : 'tone-sand'}`}>
            <div className="stack-sm">
              <span className="eyebrow">Current plan</span>
              <div className="row" style={{ gap: 10 }}>
                <span className="h2" style={{ fontSize: 26 }}>{plan.isPremium ? 'Premium' : 'Free'}</span>
                {plan.isPremium && <PremiumBadge />}
              </div>
              <p className="small">
                {plan.isPremium
                  ? `Active until ${fmt(plan.premiumUntil)} · ${daysLeft(plan.premiumUntil)} day${daysLeft(plan.premiumUntil) === 1 ? '' : 's'} left. Every family member has Premium.`
                  : 'Basic tasks, family groups, reminders and statistics are free for every family.'}
              </p>
            </div>
          </section>

          <section className="grid-2">
            <article className="plan-card tone-white">
              <div className="stack-sm">
                <span className="h3">{free.name}</span>
                <span className="plan-price">{kzt(0)}</span>
                <span className="small muted">For every family, forever</span>
              </div>
              <ul className="check-list">
                {free.features.map((f) => <li key={f}><Check size={15} /> {f}</li>)}
              </ul>
              {!plan.isPremium && <span className="pill tiny semibold" style={{ alignSelf: 'flex-start' }}>Your current plan</span>}
            </article>

            <article className="plan-card tone-olive">
              <div className="stack-sm">
                <span className="h3 row" style={{ gap: 8 }}><Gem size={18} /> {premium.name}</span>
                <span className="plan-price">{kzt(premium.priceKzt)} <small>/ {premium.periodDays} days</small></span>
                <span className="small">Everything in Free, plus:</span>
              </div>
              <ul className="check-list">
                {premium.features.map((f) => <li key={f}><Check size={15} /> {f}</li>)}
              </ul>
              <p className="tiny" style={{ lineHeight: 1.5 }}>
                Advanced analytics: 30-day trends, each person’s share of effort and your balance score. AI: the assistant and personal recommendations. Reports: download everything as a spreadsheet.
              </p>
              {data.canManage ? (
                !open && (
                  <button className="btn btn-dark" style={{ alignSelf: 'flex-start' }} onClick={() => setOpen(true)}>
                    {plan.isPremium ? `Extend by ${premium.periodDays} days` : 'Upgrade to Premium'}
                  </button>
                )
              ) : (
                <p className="small semibold">Only a family admin can change the plan. Ask an admin to upgrade.</p>
              )}
            </article>
          </section>

          {open && data.canManage && (
            <section className="card checkout-panel">
              <div className="stack">
                <h2 className="h3">Order summary</h2>
                <div className="sum">
                  <div><span>HomeSync Premium · {premium.periodDays} days</span><span>{kzt(premium.priceKzt)}</span></div>
                  <div><span>For</span><span>{family?.name}</span></div>
                  {plan.isPremium && <div><span>New end date</span><span>{fmt(new Date(new Date(plan.premiumUntil).getTime() + premium.periodDays * 86400000))}</span></div>}
                  <div><span>Total</span><span>{kzt(premium.priceKzt)}</span></div>
                </div>
              </div>
              <div className="stack">
                <h2 className="h3">Pay with Halyk ePay</h2>
                <p className="small" style={{ lineHeight: 1.5 }}>
                  You’ll enter your card on Halyk ePay’s secure page and come straight back here. HomeSync never sees your card details.
                  The receipt is sent to <b>{user.email}</b>.
                </p>
                {!data.provider.configured && <div className="alert">Payments aren’t set up on this server yet (missing Halyk ePay credentials).</div>}
                <ErrorBox error={payError} />
                <div className="row" style={{ flexWrap: 'wrap' }}>
                  <button className="btn btn-dark" onClick={pay} disabled={busy || !data.provider.configured}>
                    <CreditCard size={16} /> {busy ? 'Opening Halyk ePay…' : `Pay ${kzt(premium.priceKzt)}`}
                  </button>
                  <button className="btn btn-light" onClick={() => { setOpen(false); setPayError(null); }} disabled={busy}>
                    Cancel
                  </button>
                </div>
              </div>
            </section>
          )}

          <section className="card stack">
            <h2 className="h3">Payment history</h2>
            {data.payments.length === 0 ? (
              <p className="small muted">No payments yet.</p>
            ) : (
              <div className="pay-table">
                <div className="pay-row head"><span>Date</span><span>Description</span><span>Paid by</span><span>Amount</span><span>Status</span></div>
                {data.payments.map((p) => (
                  <Link key={p.id} to={`/app/billing/result?payment=${p.id}`} className="pay-row">
                    <span>{fmt(p.paidAt || p.createdAt)}</span>
                    <span>Premium · {p.periodDays} days{p.periodEnd ? ` · until ${fmt(p.periodEnd)}` : ''}</span>
                    <span>{p.paidBy ? firstName(p.paidBy.name) : '—'}</span>
                    <span>{kzt(p.amount)}{p.env !== 'prod' ? ' (test)' : ''}</span>
                    <span><StatusBadge status={p.status} /></span>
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
  const id = params.get('payment');
  const failed = params.get('failed') === '1';
  const { refreshFamily } = useAuth();
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!id) {
      setError(new Error('This link is missing a payment number.'));
      return undefined;
    }
    let stop = false;
    (async () => {
      for (let i = 0; i < 10 && !stop; i += 1) {
        try {
          // eslint-disable-next-line no-await-in-loop
          const r = await get(`/billing/payments/${id}${failed ? '?failed=1' : ''}`);
          if (stop) return;
          setResult(r);
          if (r.payment.status !== 'pending') {
            if (r.payment.status === 'paid') refreshFamily();
            return;
          }
        } catch (err) {
          if (!stop) setError(err);
          return;
        }
        // eslint-disable-next-line no-await-in-loop
        await new Promise((ok) => setTimeout(ok, 3000));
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
            <h1 className="h2">We couldn’t find this payment</h1>
            <ErrorBox error={error} />
            <Link to="/app/billing" className="btn btn-dark" style={{ alignSelf: 'flex-start' }}>Back to Plan & billing</Link>
          </section>
        )}
        {!error && !p && <Loader label="Checking your payment with Halyk ePay…" />}

        {p?.status === 'paid' && (
          <section className="card tone-olive stack receipt" aria-live="polite">
            <PremiumBadge />
            <h1 className="h2" style={{ fontSize: 28 }}>Payment received. Welcome to Premium!</h1>
            <p style={{ lineHeight: 1.5 }}>
              Your whole family now has advanced analytics, AI recommendations and report exports
              {result.plan.premiumUntil ? ` until ${fmt(result.plan.premiumUntil)}` : ''}.
            </p>
            <dl className="receipt-list">
              <dt>Order</dt><dd>#{p.invoiceId}</dd>
              <dt>Plan</dt><dd>HomeSync Premium · {p.periodDays} days</dd>
              <dt>Amount</dt><dd>{kzt(p.amount)}{p.env !== 'prod' ? ' (test, not charged)' : ''}</dd>
              <dt>Paid</dt><dd>{p.paidAt ? longDate(p.paidAt) : '—'}{p.paidBy ? ` · ${p.paidBy.name}` : ''}</dd>
              {p.periodStart && <><dt>Covers</dt><dd>{fmt(p.periodStart)} – {fmt(p.periodEnd)}</dd></>}
              {p.reference && <><dt>Bank reference</dt><dd>{p.reference}</dd></>}
              <dt>Paid with</dt><dd>Halyk ePay</dd>
            </dl>
            <div className="row noprint" style={{ flexWrap: 'wrap' }}>
              <Link to="/app/analytics" className="btn btn-dark">Open advanced analytics →</Link>
              <Link to="/app/ai/recommendations" className="btn btn-white">Get AI recommendations</Link>
              <button className="btn btn-white" onClick={() => window.print()}><Printer size={15} /> Print receipt</button>
            </div>
          </section>
        )}

        {p?.status === 'failed' && (
          <section className="card stack" aria-live="polite">
            <h1 className="h2" style={{ fontSize: 28 }}>The payment didn’t go through</h1>
            <p className="muted" style={{ lineHeight: 1.5 }}>No money was taken. You can try again whenever you’re ready.</p>
            <p className="tiny muted">Order #{p.invoiceId}</p>
            <Link to="/app/billing" className="btn btn-dark" style={{ alignSelf: 'flex-start' }}>Try again</Link>
          </section>
        )}

        {p?.status === 'pending' && (
          <section className="card stack" aria-live="polite">
            <h1 className="h2" style={{ fontSize: 28 }}>Still processing</h1>
            <p className="muted" style={{ lineHeight: 1.5 }}>
              Halyk ePay hasn’t confirmed this payment yet. This page keeps checking, and it’s safe to come back later:
              Premium switches on automatically once the bank confirms.
            </p>
            <p className="tiny muted">Order #{p.invoiceId}</p>
            <Link to="/app/billing" className="btn btn-white" style={{ alignSelf: 'flex-start' }}>Back to Plan & billing</Link>
          </section>
        )}
      </div>
    </>
  );
}
