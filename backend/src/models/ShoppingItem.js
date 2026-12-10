const mongoose = require('mongoose');

const { ObjectId } = mongoose.Schema.Types;

/** One line of the family's shared shopping list. */
const shoppingItemSchema = new mongoose.Schema(
  {
    family: { type: ObjectId, ref: 'Family', required: true, index: true },
    title: { type: String, required: true, trim: true, maxlength: 80 },
    note: { type: String, trim: true, maxlength: 40, default: '' }, // "2 l", "the green one"
    addedBy: { type: ObjectId, ref: 'User' },
    done: { type: Boolean, default: false },
    doneBy: { type: ObjectId, ref: 'User', default: null },
    doneAt: { type: Date, default: null }, // the day it was bought
    // what it cost, in tenge; counts against the family's grocery budget
    price: { type: Number, min: 0, max: 100000000, default: null },
    // "Clear bought" hides an item from the list but keeps it in the budget
    archived: { type: Boolean, default: false },
  },
  { timestamps: true }
);

shoppingItemSchema.index({ family: 1, done: 1, createdAt: -1 });
shoppingItemSchema.index({ family: 1, done: 1, doneAt: -1 });

module.exports = mongoose.model('ShoppingItem', shoppingItemSchema);
