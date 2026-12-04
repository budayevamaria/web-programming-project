/**
 * HomeSync plans, as in the project presentation:
 *  Free    – basic tasks, family groups, reminders and statistics.
 *  Premium – advanced analytics, AI recommendations and report exports.
 * Premium belongs to the family: one payment unlocks it for every member for `periodDays`.
 * Paying again while Premium is active adds the days on top of the current end date.
 */
const crypto = require('crypto');
const config = require('../config');
const Family = require('../models/Family');
const Payment = require('../models/Payment');
const halyk = require('./halyk');

const DAY = 86400000;
const FAILED = new Set(['FAILED', 'CANCEL', 'CANCEL_OLD', 'REFUND', '3D']);
const PENDING_TIMEOUT = 2 * 60 * 60 * 1000; // an unknown invoice this old was abandoned
const SOFT_FAILED = new Set(['REJECTED', 'ABANDONED']); // failed only because Halyk had no record

const PLANS = [
  {
    id: 'free',
    name: 'Free',
    priceKzt: 0,
    features: ['Basic tasks', 'Family groups', 'Reminders', 'Statistics'],
  },
  {
    id: 'premium',
    name: 'Premium',
    priceKzt: config.premium.priceKzt,
    periodDays: config.premium.periodDays,
    features: ['Advanced analytics', 'AI recommendations', 'Report exports'],
  },
];

function isPremium(family, now = new Date()) {
  return Boolean(family && family.premiumUntil && new Date(family.premiumUntil) > now);
}

function planView(family) {
  const premium = isPremium(family);
  return { tier: premium ? 'premium' : 'free', isPremium: premium, premiumUntil: family?.premiumUntil || null };
}

/** A new pending payment with a unique Halyk invoice id (digits only, 12 long). */
async function createPayment({ family, user }) {
  for (let i = 0; i < 5; i += 1) {
    try {
      // eslint-disable-next-line no-await-in-loop
      return await Payment.create({
        family: family._id,
        paidBy: user._id,
        publicId: crypto.randomUUID(),
        invoiceId: String(Date.now()).slice(-9) + String(crypto.randomInt(0, 1000)).padStart(3, '0'),
        amount: config.premium.priceKzt,
        currency: 'KZT',
        periodDays: config.premium.periodDays,
        env: config.halyk.env,
      });
    } catch (err) {
      if (err.code !== 11000) throw err;
    }
  }
  throw new Error('Could not allocate an invoice id');
}

/** Add the paid days to the family's plan. Runs at most once per payment. */
async function activate(payment) {
  const claimed = await Payment.findOneAndUpdate(
    { _id: payment._id, status: 'paid', activated: false },
    { activated: true },
    { new: true }
  );
  if (!claimed) return;
  try {
    const now = new Date();
    // Atomic: start from whichever is later, now or the current end date.
    const family = await Family.findOneAndUpdate(
      { _id: claimed.family },
      [
        {
          $set: {
            premiumUntil: {
              $add: [{ $max: [{ $ifNull: ['$premiumUntil', now] }, now] }, claimed.periodDays * DAY],
            },
          },
        },
      ],
      { new: true, updatePipeline: true }
    );
    if (!family) return;
    await Payment.updateOne(
      { _id: claimed._id },
      { periodEnd: family.premiumUntil, periodStart: new Date(family.premiumUntil.getTime() - claimed.periodDays * DAY) }
    );
  } catch (err) {
    await Payment.updateOne({ _id: claimed._id }, { activated: false });
    throw err;
  }
}

/**
 * Ask Halyk for the real state of a payment and apply it. Idempotent: safe to call from
 * the postLink, from the result page and from retries at the same time.
 */
async function verifyAndActivate(invoiceId, { returnedFailed = false } = {}) {
  let payment = await Payment.findOne({ invoiceId });
  if (!payment) return null;

  // "Failed" only because Halyk had no record yet: a late payment can still turn it into "paid".
  const recheck = payment.status === 'pending' || (payment.status === 'failed' && SOFT_FAILED.has(payment.halykStatus));
  if (recheck) {
    const from = payment.status;
    let s = await halyk.checkStatus(invoiceId);
    const amountOk = s.amount === undefined || Number(s.amount) === payment.amount;

    // Two-step terminal: the money is only held (AUTH). Confirm it, then read the status again.
    if (s.resultCode === '100' && s.statusName === 'AUTH' && amountOk && s.transactionId) {
      await halyk.charge(s.transactionId);
      s = await halyk.checkStatus(invoiceId);
    }

    if (s.resultCode === '100' && s.statusName === 'CHARGE' && amountOk) {
      // Atomic flip: two parallel checks cannot both mark it paid.
      await Payment.updateOne(
        { _id: payment._id, status: from },
        { status: 'paid', paidAt: new Date(), halykStatus: s.statusName, reference: s.reference }
      );
    } else if (from !== 'pending') {
      // still nothing at Halyk: leave it failed
    } else if (FAILED.has(s.statusName) || s.resultCode === '101') {
      await Payment.updateOne({ _id: payment._id, status: 'pending' }, { status: 'failed', halykStatus: s.statusName });
    } else if (s.resultCode === '102' && returnedFailed) {
      // Halyk sent the person back through the failure link and recorded no payment
      // (a declined card leaves no transaction): no money was taken.
      await Payment.updateOne({ _id: payment._id, status: 'pending' }, { status: 'failed', halykStatus: 'REJECTED' });
    } else if (s.resultCode === '102' && Date.now() - payment.createdAt.getTime() > PENDING_TIMEOUT) {
      // Halyk never saw a payment for this invoice: the customer left before paying.
      await Payment.updateOne({ _id: payment._id, status: 'pending' }, { status: 'failed', halykStatus: 'ABANDONED' });
    } else if (s.statusName) {
      await Payment.updateOne({ _id: payment._id }, { halykStatus: s.statusName });
    }
    payment = await Payment.findById(payment._id);
  }

  if (payment.status === 'paid' && !payment.activated) {
    await activate(payment);
    payment = await Payment.findById(payment._id);
  }
  return payment;
}

/** What family members see about a payment. */
function paymentView(p) {
  return {
    id: p.publicId,
    invoiceId: p.invoiceId,
    status: p.status,
    plan: p.plan,
    amount: p.amount,
    currency: p.currency,
    periodDays: p.periodDays,
    paidBy: p.paidBy && p.paidBy.name ? { id: String(p.paidBy._id), name: p.paidBy.name } : null,
    createdAt: p.createdAt,
    paidAt: p.paidAt,
    periodStart: p.periodStart,
    periodEnd: p.periodEnd,
    reference: p.status === 'paid' ? p.reference : '',
    env: p.env,
  };
}

module.exports = { PLANS, isPremium, planView, createPayment, verifyAndActivate, paymentView };
