const mongoose = require('mongoose');

const { ObjectId } = mongoose.Schema.Types;

/** One Halyk ePay payment for a family's Premium plan. */
const paymentSchema = new mongoose.Schema(
  {
    family: { type: ObjectId, ref: 'Family', required: true, index: true },
    paidBy: { type: ObjectId, ref: 'User', required: true },
    publicId: { type: String, required: true, unique: true }, // unguessable id used in return links
    invoiceId: { type: String, required: true, unique: true }, // digits only, 6-15 chars (Halyk rule)
    plan: { type: String, enum: ['premium'], default: 'premium' },
    amount: { type: Number, required: true },
    currency: { type: String, default: 'KZT' },
    periodDays: { type: Number, required: true },
    status: { type: String, enum: ['pending', 'paid', 'failed'], default: 'pending', index: true },
    halykStatus: { type: String, default: '' }, // CHARGE, FAILED, ...
    reference: { type: String, default: '' }, // bank reference (RRN)
    env: { type: String, enum: ['mock', 'test', 'prod'], required: true },
    paidAt: { type: Date, default: null },
    // Set once the paid days have been added to the family's plan (guards against doing it twice)
    activated: { type: Boolean, default: false },
    periodStart: { type: Date, default: null },
    periodEnd: { type: Date, default: null },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Payment', paymentSchema);
