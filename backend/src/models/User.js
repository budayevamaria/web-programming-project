const mongoose = require('mongoose');

const AVATAR_COLORS = ['#E0E3ED', '#C9DA99', '#B9B5DF', '#F3D6B8', '#BFDCE5', '#F2C4CE'];

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 60 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true, select: false },
    avatarColor: {
      type: String,
      default: () => AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)],
    },
    family: { type: mongoose.Schema.Types.ObjectId, ref: 'Family', default: null, index: true },
    familyRole: { type: String, enum: ['admin', 'member'], default: 'member' },
  },
  { timestamps: true }
);

/** Safe public shape sent to the client (never includes the password hash). */
userSchema.methods.toPublic = function toPublic() {
  return {
    id: this._id.toString(),
    name: this.name,
    email: this.email,
    avatarColor: this.avatarColor,
    family: this.family ? String(this.family._id || this.family) : null,
    familyRole: this.familyRole,
    createdAt: this.createdAt,
  };
};

module.exports = mongoose.model('User', userSchema);
