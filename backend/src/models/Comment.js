const mongoose = require('mongoose');

const { ObjectId } = mongoose.Schema.Types;

/** A short message on a task ("Out of washing powder, can you buy some?"). */
const commentSchema = new mongoose.Schema(
  {
    family: { type: ObjectId, ref: 'Family', required: true, index: true },
    task: { type: ObjectId, ref: 'Task', required: true, index: true },
    author: { type: ObjectId, ref: 'User', required: true },
    text: { type: String, required: true, trim: true, maxlength: 500 },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Comment', commentSchema);
