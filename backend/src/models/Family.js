const mongoose = require('mongoose');

const SKIP_WORDS = new Set(['THE', 'FAMILY', 'HOUSEHOLD', 'HOME']);
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';

/** "The Miller family" -> "MILLER26" (a word from the name + two digits). */
function makeInviteCode(name = '') {
  const words = String(name)
    .toUpperCase()
    .replace(/[^A-Z\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w && !SKIP_WORDS.has(w));
  let word = (words[0] || '').slice(0, 8);
  if (!word) {
    word = Array.from({ length: 5 }, () => LETTERS[Math.floor(Math.random() * LETTERS.length)]).join('');
  }
  const digits = String(Math.floor(Math.random() * 90) + 10);
  return word + digits;
}

const familySchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    inviteCode: { type: String, required: true, unique: true, uppercase: true, trim: true },
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    members: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
    // HomeSync Premium is active while this date is in the future (set by Halyk ePay payments)
    premiumUntil: { type: Date, default: null },
    // Money set aside for groceries; bought items with a price are taken off it
    shoppingBudget: {
      amount: { type: Number, min: 0, max: 1000000000, default: null },
      period: { type: String, enum: ['week', 'month'], default: 'month' },
    },
  },
  { timestamps: true }
);

/** An invite code that no other family uses yet. */
familySchema.statics.uniqueInviteCode = async function uniqueInviteCode(name) {
  for (let i = 0; i < 20; i += 1) {
    const code = makeInviteCode(i < 10 ? name : '');
    // eslint-disable-next-line no-await-in-loop
    if (!(await this.exists({ inviteCode: code }))) return code;
  }
  return makeInviteCode('') + Date.now().toString().slice(-3);
};

module.exports = mongoose.model('Family', familySchema);
module.exports.makeInviteCode = makeInviteCode;
