/**
 * Halyk ePay integration (payment widget flow).
 *  1. The server asks Halyk for a token bound to one invoice and amount.
 *  2. The browser loads Halyk's widget script and calls halyk.pay(paymentObject);
 *     the customer pays on Halyk's own page (we never see card details).
 *  3. Halyk sends the customer back (backLink) and notifies the server (postLink).
 *  4. The server asks Halyk's status API for the real result before unlocking anything.
 *     Neither the redirect nor the postLink body is trusted.
 */
const config = require('../config');

const h = config.halyk;
const STATUS_SCOPE = 'webapi usermanagement email_send verification statement statistics payment';
const TIMEOUT = 15000;

const postLinkUrl = () => `${config.publicApiUrl}/api/halyk/postlink?s=${encodeURIComponent(h.postlinkSecret)}`;

const isConfigured = () => Boolean(h.clientSecret && h.terminal);

async function requestToken(fields) {
  if (!isConfigured()) throw new Error('Halyk credentials are missing (HALYK_CLIENT_SECRET, HALYK_TERMINAL)');
  const res = await fetch(h.oauthUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'client_credentials',
      client_id: h.clientId,
      client_secret: h.clientSecret,
      terminal: h.terminal,
      ...fields,
    }),
    signal: AbortSignal.timeout(TIMEOUT),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.access_token) {
    // Never log the response body: it can contain a token.
    throw new Error(`Halyk token request failed (HTTP ${res.status}${data.error ? `, ${data.error}` : ''})`);
  }
  return data; // { access_token, expires_in, refresh_token, scope, token_type }
}

/**
 * Everything the Halyk widget needs to open the payment page.
 * @param {{invoiceId, publicId, amount, currency, email, accountId, description}} payment
 */
async function buildPaymentObject(payment) {
  const auth = await requestToken({
    scope: 'payment',
    invoiceID: payment.invoiceId,
    amount: String(payment.amount),
    currency: payment.currency,
    postLink: postLinkUrl(),
    failurePostLink: postLinkUrl(),
  });
  const back = `${config.appUrl}/app/billing/result?payment=${payment.publicId}`;
  return {
    invoiceId: payment.invoiceId,
    backLink: back,
    failureBackLink: `${back}&failed=1`,
    postLink: postLinkUrl(),
    failurePostLink: postLinkUrl(),
    language: 'ENG',
    description: payment.description || 'HomeSync Premium',
    accountId: payment.accountId,
    terminal: h.terminal,
    amount: payment.amount,
    currency: payment.currency,
    email: payment.email,
    auth, // passed whole to the widget
  };
}

/** The source of truth for a payment's state. */
async function checkStatus(invoiceId) {
  const auth = await requestToken({ scope: STATUS_SCOPE });
  const res = await fetch(`${h.apiUrl}/check-status/payment/transaction/${encodeURIComponent(invoiceId)}`, {
    headers: { Authorization: `Bearer ${auth.access_token}` },
    signal: AbortSignal.timeout(TIMEOUT),
  });
  const data = await res.json().catch(() => ({}));
  // resultCode 100 = request ok; the payment state is transaction.statusName (CHARGE = paid)
  return {
    resultCode: String(data.resultCode ?? ''),
    statusName: data.transaction?.statusName || '', // AUTH = money held, CHARGE = money taken
    transactionId: data.transaction?.id || '',
    amount: data.transaction?.amount,
    reference: data.transaction?.reference || '',
  };
}

/**
 * Two-step terminals (Halyk's test terminal is one) only hold the money (status AUTH).
 * The shop then confirms it with a charge, and the status becomes CHARGE.
 */
async function charge(transactionId) {
  const auth = await requestToken({ scope: STATUS_SCOPE });
  const res = await fetch(`${h.apiUrl}/operation/${encodeURIComponent(transactionId)}/charge`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${auth.access_token}` },
    signal: AbortSignal.timeout(TIMEOUT),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(`Halyk charge failed (HTTP ${res.status}${data.message ? `, ${data.message}` : ''})`);
  }
}

module.exports = { buildPaymentObject, checkStatus, charge, postLinkUrl, isConfigured };
