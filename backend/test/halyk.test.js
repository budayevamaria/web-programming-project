// End-to-end test of the Halyk ePay flow against the built-in simulator. No database needed.
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('http');

process.env.HALYK_ENV = 'mock';
process.env.HALYK_MOCK_PORT = '4199';
process.env.PUBLIC_API_URL = 'http://localhost:4198';
process.env.APP_URL = 'http://localhost:5173';
process.env.HALYK_POSTLINK_SECRET = 'sekret';

const { startFakeHalyk } = require('../src/mock/fakeHalyk');
const { buildPaymentObject, checkStatus } = require('../src/services/halyk');
const { isPremium, planView, PLANS } = require('../src/services/billing');

const received = [];
let fake;
let shop;

test.before(async () => {
  fake = await startFakeHalyk(4199);
  shop = http.createServer((req, res) => {
    let d = '';
    req.on('data', (c) => (d += c));
    req.on('end', () => {
      received.push({ url: req.url, body: JSON.parse(d || '{}') });
      res.end('OK');
    });
  });
  await new Promise((ok) => shop.listen(4198, ok));
});
test.after(() => {
  fake.close();
  shop.close();
});

const payment = (id) => ({ invoiceId: id, publicId: `pub-${id}`, amount: 2990, currency: 'KZT', email: 'a@b.kz', accountId: 'fam1' });

function confirm(obj, action) {
  const raw = Buffer.from(JSON.stringify({ ...obj, token: obj.auth.access_token })).toString('base64');
  return fetch('http://localhost:4199/pay/confirm', {
    method: 'POST',
    redirect: 'manual',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ o: raw, action }),
  });
}

test('plans match the presentation', () => {
  assert.deepEqual(PLANS[0].features, ['Basic tasks', 'Family groups', 'Reminders', 'Statistics']);
  assert.deepEqual(PLANS[1].features, ['Advanced analytics', 'AI recommendations', 'Report exports']);
});

test('premium is active only while premiumUntil is in the future', () => {
  assert.equal(isPremium(null), false);
  assert.equal(isPremium({ premiumUntil: null }), false);
  assert.equal(isPremium({ premiumUntil: new Date(Date.now() - 1000) }), false);
  assert.equal(isPremium({ premiumUntil: new Date(Date.now() + 1000) }), true);
  assert.equal(planView({ premiumUntil: new Date(Date.now() + 1000) }).tier, 'premium');
});

test('payment object has everything the widget needs', async () => {
  const o = await buildPaymentObject(payment('123456789001'));
  assert.equal(o.invoiceId, '123456789001');
  assert.equal(o.amount, 2990);
  assert.ok(o.auth.access_token);
  assert.match(o.postLink, /\/api\/halyk\/postlink\?s=sekret$/);
  assert.equal(o.backLink, 'http://localhost:5173/app/billing/result?payment=pub-123456789001');
});

test('successful payment: redirect back, postLink sent, status is CHARGE', async () => {
  const o = await buildPaymentObject(payment('123456789002'));
  const r = await confirm(o, 'pay');
  assert.equal(r.status, 302);
  assert.equal(r.headers.get('location'), o.backLink);
  await new Promise((ok) => setTimeout(ok, 100));
  assert.ok(received.some((x) => x.body.invoiceId === '123456789002' && x.url.includes('s=sekret')));
  const s = await checkStatus('123456789002');
  assert.equal(s.resultCode, '100');
  assert.equal(s.statusName, 'CHARGE');
  assert.equal(s.amount, 2990);
});

test('declined payment: failure link and not CHARGE', async () => {
  const o = await buildPaymentObject(payment('123456789003'));
  const r = await confirm(o, 'decline');
  assert.equal(r.headers.get('location'), o.failureBackLink);
  const s = await checkStatus('123456789003');
  assert.notEqual(s.statusName, 'CHARGE');
});

test('unpaid or unknown invoice is never reported as paid', async () => {
  const s = await checkStatus('999999999999');
  assert.equal(s.resultCode, '102');
  assert.notEqual(s.statusName, 'CHARGE');
});

test('a token for one amount cannot be used to pay another', async () => {
  const o = await buildPaymentObject(payment('123456789004'));
  const raw = Buffer.from(JSON.stringify({ ...o, amount: 1, token: o.auth.access_token })).toString('base64');
  const r = await fetch(`http://localhost:4199/pay?o=${encodeURIComponent(raw)}`);
  assert.equal(r.status, 400);
});
