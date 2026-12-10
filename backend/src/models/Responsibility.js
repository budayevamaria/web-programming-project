const mongoose = require('mongoose');

const { ObjectId } = mongoose.Schema.Types;

const responsibilitySchema = new mongoose.Schema(
  {
    family: { type: ObjectId, ref: 'Family', required: true, index: true },
    title: { type: String, required: true, trim: true, maxlength: 120 },
    category: {
      type: String,
      enum: ['planning', 'remembering', 'organizing', 'coordinating'],
      required: true,
    },
    owner: { type: ObjectId, ref: 'User', required: true },
    createdBy: { type: ObjectId, ref: 'User' },
    deadline: { type: Date, default: null },
    repeat: { type: String, enum: ['none', 'daily', 'weekly', 'monthly'], default: 'none' },
    reminderMinutes: { type: Number, min: 0, max: 10080, default: null },
    includes: { type: String, trim: true, maxlength: 1000, default: '' },
    relatedTask: { type: ObjectId, ref: 'Task', default: null },
    // 'delegation': added automatically when someone assigns a chore to another person
    source: { type: String, enum: ['person', 'delegation'], default: 'person' },
    status: { type: String, enum: ['active', 'done'], default: 'active' },
    completedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

responsibilitySchema.index({ family: 1, status: 1 });
responsibilitySchema.index({ relatedTask: 1 });

module.exports = mongoose.model('Responsibility', responsibilitySchema);
