const mongoose = require('mongoose');

const { ObjectId } = mongoose.Schema.Types;

const WORK_LABELS = ['physical', 'planning', 'remembering', 'organizing', 'coordinating'];

/**
 * A kind of work confirmed by a person ("Plan the party" is planning).
 * Used two ways: the family's own answers apply to their tasks immediately, and all
 * answers together become extra training data for the invisible work detector.
 */
const workLabelSchema = new mongoose.Schema(
  {
    family: { type: ObjectId, ref: 'Family', required: true, index: true },
    user: { type: ObjectId, ref: 'User', required: true },
    text: { type: String, required: true, trim: true, maxlength: 200 },
    key: { type: String, required: true }, // normalized text, for matching
    label: { type: String, enum: WORK_LABELS, required: true },
    predicted: { type: String, enum: [...WORK_LABELS, null], default: null }, // what the model said
    confidence: { type: Number, min: 0, max: 1, default: null },
    source: { type: String, enum: ['detector', 'task-form', 'responsibility-form'], default: 'detector' },
  },
  { timestamps: true }
);

workLabelSchema.index({ user: 1, key: 1 }, { unique: true }); // answering again updates the answer
workLabelSchema.index({ family: 1, key: 1, updatedAt: -1 });

/** Same idea as the Python side: lower case, plain apostrophes, no punctuation. */
function workKey(text) {
  return String(text)
    .toLowerCase()
    .replace(/[’`]/g, "'")
    .replace(/\b(don't|dont|do not)\b/g, 'dont')
    .replace(/organis/g, 'organiz')
    .replace(/[^\p{L}\p{N}' ]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

module.exports = mongoose.model('WorkLabel', workLabelSchema);
module.exports.WORK_LABELS = WORK_LABELS;
module.exports.workKey = workKey;
