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
    // Profile photo (small JPEG/PNG/WebP made by the browser). Served by GET /api/users/:id/avatar.
    avatarData: { type: Buffer, select: false },
    avatarMime: { type: String, select: false },
    avatarVersion: { type: Number, default: 0 },
    // Optional personal details, visible to the rest of the family
    phone: { type: String, trim: true, maxlength: 30, default: '' },
    birthday: { type: String, default: '' }, // 'YYYY-MM-DD'; a plain string so time zones can't shift the day
    bio: { type: String, trim: true, maxlength: 160, default: '' },
    family: { type: mongoose.Schema.Types.ObjectId, ref: 'Family', default: null, index: true },
    familyRole: { type: String, enum: ['admin', 'member'], default: 'member' },
    // Who they are at home ("Mom", "Teen", "Grandma"...), given by a family admin. Not a permission.
    householdRole: { type: String, trim: true, maxlength: 30, default: '' },
    // Notifications this person has read ("task:<id>:<due time>"), newest last, capped
    readNotifications: { type: [String], default: [], select: false },
    // Filters and views the person picked last, so every device opens the way they left it
    prefs: {
      tasks: { view: { type: String, default: '' }, status: { type: String, default: '' } },
      calendar: { view: { type: String, default: '' } },
      // First steps: the "Get started" checklist was closed / the welcome tour was seen
      onboarding: { dismissed: { type: Boolean, default: false }, tour: { type: Boolean, default: false } },
      // Last weekly summary the person closed ("2026-W50")
      summary: { seen: { type: String, default: '' } },
      // Colour theme: '' (not chosen yet) | 'light' | 'dark' | 'system'
      theme: { type: String, default: '' },
      // Interface language: '' (not chosen yet) | 'en' | 'ru'
      lang: { type: String, default: '' },
    },
    // "Forgot password": only a hash of the emailed token is kept, for 30 minutes
    resetTokenHash: { type: String, select: false },
    resetTokenExpires: { type: Date, select: false },
    // Sessions (tokens) issued before this moment stop working
    passwordChangedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

/** URL of a user's profile photo, or null. The version makes browsers fetch a new photo after a change. */
function avatarUrl(u) {
  return u && u.avatarVersion ? `/api/users/${String(u._id || u.id)}/avatar?v=${u.avatarVersion}` : null;
}

/** Safe public shape sent to the client (never includes the password hash). */
userSchema.methods.toPublic = function toPublic() {
  return {
    id: this._id.toString(),
    name: this.name,
    email: this.email,
    avatarColor: this.avatarColor,
    avatarUrl: avatarUrl(this),
    phone: this.phone || '',
    birthday: this.birthday || '',
    bio: this.bio || '',
    family: this.family ? String(this.family._id || this.family) : null,
    familyRole: this.familyRole,
    householdRole: this.householdRole || '',
    prefs: {
      tasks: { view: this.prefs?.tasks?.view || '', status: this.prefs?.tasks?.status || '' },
      calendar: { view: this.prefs?.calendar?.view || '' },
      onboarding: { dismissed: !!this.prefs?.onboarding?.dismissed, tour: !!this.prefs?.onboarding?.tour },
      summary: { seen: this.prefs?.summary?.seen || '' },
      theme: this.prefs?.theme || '',
      lang: this.prefs?.lang || '',
    },
    createdAt: this.createdAt,
  };
};

module.exports = mongoose.model('User', userSchema);
module.exports.avatarUrl = avatarUrl;
module.exports.AVATAR_COLORS = AVATAR_COLORS;
