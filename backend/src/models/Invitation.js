const mongoose = require('mongoose');

const { ObjectId } = mongoose.Schema.Types;
const SEVEN_DAYS = 7 * 24 * 60 * 60 * 1000;

const invitationSchema = new mongoose.Schema(
  {
    family: { type: ObjectId, ref: 'Family', required: true, index: true },
    email: { type: String, required: true, lowercase: true, trim: true, index: true },
    name: { type: String, trim: true, maxlength: 60, default: '' },
    role: { type: String, enum: ['admin', 'member'], default: 'member' },
    note: { type: String, trim: true, maxlength: 500, default: '' },
    invitedBy: { type: ObjectId, ref: 'User' },
    status: { type: String, enum: ['pending', 'accepted', 'cancelled'], default: 'pending' },
    expiresAt: { type: Date, default: () => new Date(Date.now() + SEVEN_DAYS) },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Invitation', invitationSchema);
