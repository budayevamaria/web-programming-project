const mongoose = require('mongoose');

const { ObjectId } = mongoose.Schema.Types;

const eventSchema = new mongoose.Schema(
  {
    family: { type: ObjectId, ref: 'Family', required: true, index: true },
    createdBy: { type: ObjectId, ref: 'User' },
    title: { type: String, required: true, trim: true, maxlength: 120 },
    description: { type: String, trim: true, maxlength: 1000, default: '' },
    start: { type: Date, required: true },
    end: { type: Date, required: true },
    location: { type: String, trim: true, maxlength: 120, default: '' },
    participants: [{ type: ObjectId, ref: 'User' }],
    category: { type: String, enum: ['chore', 'family', 'appointment'], default: 'family' },
    reminderMinutes: { type: Number, min: 0, max: 10080, default: null },
    notifyParticipants: { type: Boolean, default: true },
  },
  { timestamps: true }
);

eventSchema.index({ family: 1, start: 1 });

module.exports = mongoose.model('Event', eventSchema);
