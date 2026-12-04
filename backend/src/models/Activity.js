const mongoose = require('mongoose');

const { ObjectId } = mongoose.Schema.Types;

/** One line in the dashboard's "A home in motion" feed. */
const activitySchema = new mongoose.Schema(
  {
    family: { type: ObjectId, ref: 'Family', required: true, index: true },
    actor: { type: ObjectId, ref: 'User' },
    verb: { type: String, required: true }, // "completed", "added", "planned"...
    kind: { type: String, default: '' }, // "Chore completed", "New task"...
    targetTitle: { type: String, default: '' },
  },
  { timestamps: true }
);

activitySchema.index({ family: 1, createdAt: -1 });

/** Fire-and-forget: a failed feed entry must never break the request that caused it. */
activitySchema.statics.log = function log(family, actor, verb, kind, targetTitle) {
  return this.create({ family, actor, verb, kind, targetTitle }).catch((err) => {
    console.error('[activity] could not log:', err.message);
  });
};

module.exports = mongoose.model('Activity', activitySchema);
