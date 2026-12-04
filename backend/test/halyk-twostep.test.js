// Two-step terminals (like Halyk's test terminal): a paid order is only held (AUTH)
// until the shop charges it. No database needed.
const test = require('node:test');
const assert = require('node:assert/strict');

process.env.HALYK_ENV = 'mock';
process.env.HALYK_MOCK_PORT = '4197';
process.env.PUBLIC_API_URL = 'http://localhost:4196';
process.env.HALYK_POSTLINK_SECRET = 'sekret';

const { startFakeHalyk } = require('../src/mock/fakeHalyk');
const { buildPaymentObject, checkStatus, charge } = require('../src/services/halyk');

let fake;
test.before(async () => {
  fake = await startFakeHalyk(4197, { twoStep: true });
});
test.after(() => fake.close());

test('held payment (AUTH) becomes CHARGE after the shop charges it', async () => {
  const o = await buildPaymentObject({ invoiceId: '223456789001', publicId: 'p1', amount: 2990, currency: 'KZT', email: 'a@b.kz' });
  const raw = Buffer.from(JSON.stringify({ ...o, token: o.auth.access_token })).toString('base64');
  await fetch('http://localhost:4197/pay/confirm', {
    method: 'POST',
    redirect: 'manual',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ o: raw, action: 'pay' }),
  });

  const held = await checkStatus('223456789001');
  assert.equal(held.statusName, 'AUTH');
  assert.ok(held.transactionId);

  await charge(held.transactionId);
  const charged = await checkStatus('223456789001');
  assert.equal(charged.statusName, 'CHARGE');
  assert.equal(charged.amount, 2990);

  await assert.rejects(() => charge(held.transactionId), /charge failed/); // cannot charge twice
});
