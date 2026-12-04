const express = require('express');
const rateLimit = require('express-rate-limit');
const config = require('../config');
const Family = require('../models/Family');
const Payment = require('../models/Payment');
const { requireAuth, requireFamily, requireAdmin } = require('../middleware/auth');
const { ah, HttpError } = require('../middleware/errors');
const halyk = require('../services/halyk');
const { PLANS, planView, createPayment, verifyAndActivate, paymentView } = require('../services/billing');

const router = express.Router();
router.use(requireAuth, requireFamily);

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const limit = (n) =>
  rateLimit({ windowMs: 15 * 60 * 1000, limit: n, standardHeaders: true, legacyHeaders: false, keyGenerator: (req) => String(req.user._id) });

// Plan, prices and the family's payment history
router.get(
  '/',
  ah(async (req, res) => {
    const [family, payments] = await Promise.all([
      Family.findById(req.familyId).lean(),
      Payment.find({ family: req.familyId, status: { $ne: 'pending' } })
        .populate('paidBy', 'name')
        .sort({ createdAt: -1 })
        .limit(24),
    ]);
    res.json({
      plan: planView(family),
      plans: PLANS,
      canManage: req.user.familyRole === 'admin',
      provider: { name: 'Halyk ePay', env: config.halyk.env, configured: halyk.isConfigured() },
      payments: payments.map(paymentView),
    });
  })
);

// Step 1: create the payment and a one-time Halyk token. The page then calls halyk.pay(paymentObject).
router.post(
  '/checkout',
  requireAdmin,
  limit(20),
  ah(async (req, res) => {
    if (!halyk.isConfigured()) throw new HttpError(503, 'Payments aren’t set up on this server yet (missing Halyk ePay credentials).');
    const family = await Family.findById(req.familyId);
    const payment = await createPayment({ family, user: req.user });
    try {
      const paymentObject = await halyk.buildPaymentObject({
        invoiceId: payment.invoiceId,
        publicId: payment.publicId,
        amount: payment.amount,
        currency: payment.currency,
        email: req.user.email,
        accountId: String(family._id),
        description: `HomeSync Premium · ${family.name} · ${payment.periodDays} days`,
      });
      res.status(201).json({ payment: paymentView(payment), widgetUrl: config.halyk.widgetUrl, paymentObject });
    } catch (err) {
      await Payment.updateOne({ _id: payment._id }, { status: 'failed', halykStatus: 'NOT_STARTED' });
      console.error('[billing] checkout failed:', err.message);
      throw new HttpError(502, 'Halyk ePay isn’t answering right now. Please try again in a minute.');
    }
  })
);

// Step 2: after Halyk sends the person back, confirm with Halyk (idempotent) and return the result.
router.get(
  '/payments/:id',
  limit(300),
  ah(async (req, res) => {
    if (!UUID.test(req.params.id)) throw new HttpError(404, 'Payment not found');
    let payment = await Payment.findOne({ publicId: req.params.id, family: req.familyId });
    if (!payment) throw new HttpError(404, 'Payment not found');
    try {
      payment = (await verifyAndActivate(payment.invoiceId, { returnedFailed: req.query.failed === '1' })) || payment;
    } catch (err) {
      console.error('[billing] status check failed:', err.message);
    }
    await payment.populate('paidBy', 'name');
    const family = await Family.findById(req.familyId).lean();
    res.json({ payment: paymentView(payment), plan: planView(family) });
  })
);

module.exports = router;
