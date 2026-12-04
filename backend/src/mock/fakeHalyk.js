/**
 * A small fake of Halyk ePay for local development (HALYK_ENV=mock):
 * token endpoint, widget script, a payment page with Pay / Decline buttons,
 * the postLink notification and the status API. No real money, no credentials, works offline.
 * It imitates the real flow, not the real bank.
 */
const http = require('http');
const crypto = require('crypto');

/**
 * @param {number} port
 * @param {{twoStep?: boolean}} opts twoStep: hold the money (AUTH) until the shop charges it,
 *   like Halyk's real test terminal. Default: HALYK_MOCK_TWO_STEP=1, otherwise one-step (CHARGE).
 */
function startFakeHalyk(port = 4100, { twoStep = process.env.HALYK_MOCK_TWO_STEP === '1' } = {}) {
  const tokens = new Map(); // access_token -> { invoiceId, amount } | {}
  const txs = new Map(); // invoiceId -> { statusName, amount, reference }
  const base = `http://localhost:${port}`;

  const send = (res, code, body, type = 'application/json') => {
    res.writeHead(code, { 'Content-Type': type });
    res.end(typeof body === 'string' ? body : JSON.stringify(body));
  };
  const readBody = (req) =>
    new Promise((ok) => {
      let d = '';
      req.on('data', (c) => (d += c));
      req.on('end', () => ok(d));
    });
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const decode = (raw) => JSON.parse(Buffer.from(raw, 'base64').toString());

  const widgetJs = `window.halyk={pay:function(o){
    var d={invoiceId:o.invoiceId,amount:o.amount,currency:o.currency,description:o.description,backLink:o.backLink,failureBackLink:o.failureBackLink,postLink:o.postLink,failurePostLink:o.failurePostLink,token:o.auth&&o.auth.access_token};
    location.href='${base}/pay?o='+encodeURIComponent(btoa(unescape(encodeURIComponent(JSON.stringify(d)))));}};`;

  const payPage = (o, raw) => `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Halyk ePay (test simulator)</title>
<style>body{font:16px/1.5 system-ui,sans-serif;background:#f4f4f1;margin:0;display:grid;place-items:center;min-height:100vh}
.c{background:#fff;border-radius:20px;padding:28px;width:min(400px,92vw);display:flex;flex-direction:column;gap:12px}
.t{background:#fff4d6;border-radius:12px;padding:10px 14px;font-size:14px}
input{padding:11px 14px;border:1px solid #ddd;border-radius:12px;font:inherit}button{font:inherit;border:0;border-radius:999px;padding:12px;cursor:pointer}
.ok{background:#1b7f4b;color:#fff}.no{background:#eee}</style>
<form class="c" method="post" action="/pay/confirm"><h2 style="margin:0">Halyk ePay</h2>
<div class="t"><b>Test simulator.</b> This is HomeSync's built-in stand-in for Halyk ePay. No real card or money.</div>
<div>${esc(o.description || 'Payment')}<br><b style="font-size:24px">${esc(o.amount)} ${esc(o.currency)}</b><br><small>Order ${esc(o.invoiceId)}</small></div>
<input value="4111 1111 1111 1111" aria-label="Test card number" readonly><input value="12/30   123" aria-label="Test expiry and CVC" readonly>
<input type="hidden" name="o" value="${esc(raw)}">
<button class="ok" name="action" value="pay" id="pay">Pay ${esc(o.amount)} ${esc(o.currency)}</button>
<button class="no" name="action" value="decline" id="decline">Decline (simulate a failed payment)</button></form>`;

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, base);
    try {
      if (req.method === 'POST' && url.pathname === '/oauth2/token') {
        const f = new URLSearchParams(await readBody(req));
        if (f.get('grant_type') !== 'client_credentials' || !f.get('client_secret')) return send(res, 400, { error: 'invalid_request' });
        const access_token = crypto.randomBytes(16).toString('hex');
        tokens.set(access_token, f.get('scope') === 'payment' ? { invoiceId: f.get('invoiceID'), amount: Number(f.get('amount')) } : {});
        return send(res, 200, { access_token, expires_in: 7200, refresh_token: '', scope: f.get('scope'), token_type: 'Bearer' });
      }
      if (req.method === 'GET' && url.pathname === '/payform/payment-api.js') return send(res, 200, widgetJs, 'application/javascript');
      if (req.method === 'GET' && url.pathname === '/pay') {
        const raw = url.searchParams.get('o') || '';
        const o = decode(raw);
        const t = tokens.get(o.token);
        if (!t || t.invoiceId !== o.invoiceId || t.amount !== Number(o.amount)) return send(res, 400, 'Invalid or expired payment token', 'text/plain');
        return send(res, 200, payPage(o, raw), 'text/html; charset=utf-8');
      }
      if (req.method === 'POST' && url.pathname === '/pay/confirm') {
        const f = new URLSearchParams(await readBody(req));
        const raw = f.get('o') || '';
        const o = decode(raw);
        const t = tokens.get(o.token);
        if (!t || t.invoiceId !== o.invoiceId) return send(res, 400, 'Invalid payment token', 'text/plain');
        const ok = f.get('action') === 'pay';
        txs.set(o.invoiceId, {
          statusName: ok ? (twoStep ? 'AUTH' : 'CHARGE') : 'FAILED',
          id: crypto.randomUUID(),
          amount: Number(o.amount),
          reference: ok ? String(Math.floor(1e11 + Math.random() * 9e11)) : '',
        });
        // Like the real system: notify the shop's server, then send the customer back.
        const hook = ok ? o.postLink : o.failurePostLink || o.postLink;
        fetch(hook, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ code: ok ? 'ok' : 'error', invoiceId: o.invoiceId, amount: Number(o.amount), currency: o.currency, reference: txs.get(o.invoiceId).reference }),
        }).catch(() => {});
        res.writeHead(302, { Location: ok ? o.backLink : o.failureBackLink });
        return res.end();
      }
      // Two-step terminals: the shop confirms a held (AUTH) payment, which becomes CHARGE
      const c = url.pathname.match(/^\/api\/operation\/([\w-]+)\/charge$/);
      if (req.method === 'POST' && c) {
        const token = (req.headers.authorization || '').replace('Bearer ', '');
        if (!tokens.has(token)) return send(res, 401, { error: 'unauthorized' });
        const tx = [...txs.values()].find((x) => x.id === c[1]);
        if (!tx || tx.statusName !== 'AUTH') return send(res, 400, { code: 1, message: 'cannot charge' });
        tx.statusName = 'CHARGE';
        return send(res, 200, '');
      }
      const m = url.pathname.match(/^\/api\/check-status\/payment\/transaction\/(\d+)$/);
      if (req.method === 'GET' && m) {
        const token = (req.headers.authorization || '').replace('Bearer ', '');
        if (!tokens.has(token)) return send(res, 401, { error: 'unauthorized' });
        const tx = txs.get(m[1]);
        if (!tx) return send(res, 404, { resultCode: '102', resultMessage: 'invoice not found', transaction: null });
        if (tx.statusName === 'FAILED') return send(res, 200, { resultCode: '101', resultMessage: 'reject', transaction: { statusName: 'FAILED', amount: tx.amount } });
        return send(res, 200, { resultCode: '100', resultMessage: 'SUCCESS', transaction: { invoiceID: m[1], ...tx } });
      }
      return send(res, 404, { error: 'not found' });
    } catch (e) {
      return send(res, 400, { error: e.message });
    }
  });

  return new Promise((ok, fail) => {
    server.once('error', fail);
    server.listen(port, () => {
      console.log(`Halyk ePay test simulator on ${base}`);
      ok(server);
    });
  });
}

module.exports = { startFakeHalyk };
