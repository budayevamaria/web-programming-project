const mongoose = require('mongoose');

const { ObjectId } = mongoose.Schema.Types;

const { WORK_LABELS } = require('./WorkLabel');

/** Kind of work, labelled by the invisible work detector (or by a person). */
const workSchema = new mongoose.Schema(
  {
    label: { type: String, enum: WORK_LABELS, required: true },
    confidence: { type: Number, min: 0, max: 1, default: null },
    confident: { type: Boolean, default: false }, // false: the model wasn't sure, the app asks
    source: { type: String, enum: ['ml', 'rules', 'family', 'person'], required: true }, // who decided
    at: { type: Date, default: Date.now },
  },
  { _id: false }
);

const subtaskSchema = new mongoose.Schema({
  title: { type: String, required: true, trim: true, maxlength: 120 },
  done: { type: Boolean, default: false },
});

const taskSchema = new mongoose.Schema(
  {
    family: { type: ObjectId, ref: 'Family', required: true, index: true },
    title: { type: String, required: true, trim: true, maxlength: 120 },
    description: { type: String, trim: true, maxlength: 1000, default: '' },
    // null = the whole family ("Everyone")
    assignee: { type: ObjectId, ref: 'User', default: null },
    // who created the task: set once, never changes (the assignee can)
    createdBy: { type: ObjectId, ref: 'User', immutable: true },
    dueAt: { type: Date, required: true },
    durationMinutes: { type: Number, min: 5, max: 720, default: 60 },
    priority: { type: String, enum: ['low', 'medium', 'high'], default: 'medium' },
    reminderMinutes: { type: Number, min: 0, max: 10080, default: null },
    repeat: { type: String, enum: ['none', 'daily', 'weekly', 'monthly'], default: 'none' },
    notifyAssignee: { type: Boolean, default: true },
    status: { type: String, enum: ['todo', 'in_progress', 'done'], default: 'todo' },
    subtasks: { type: [subtaskSchema], default: [] },
    completedAt: { type: Date, default: null },
    completedBy: { type: ObjectId, ref: 'User', default: null },
    work: { type: workSchema, default: null },
    // "Thank you" from family members for a finished chore (one per person)
    thanks: {
      type: [{ _id: false, from: { type: ObjectId, ref: 'User', required: true }, at: { type: Date, default: Date.now } }],
      default: [],
    },
  },
  { timestamps: true }
);

taskSchema.index({ family: 1, dueAt: 1 });
taskSchema.index({ family: 1, status: 1 });

module.exports = mongoose.model('Task', taskSchema);
