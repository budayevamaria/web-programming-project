const User = require('../models/User');

/** Members of a family as plain public objects. */
async function familyMembers(familyId) {
  const users = await User.find({ family: familyId }).sort({ createdAt: 1 });
  return users.map((u) => u.toPublic());
}

/** Throws unless every given user id belongs to the family. */
async function assertMembers(familyId, ids) {
  const unique = [...new Set(ids.filter(Boolean).map(String))];
  if (!unique.length) return;
  const count = await User.countDocuments({ _id: { $in: unique }, family: familyId });
  if (count !== unique.length) {
    const err = new Error('Everyone you assign must be a member of your family');
    err.status = 400;
    throw err;
  }
}

/**
 * Each person's tasks wear their avatar colour, so two people in one family should not share one.
 * Returns a palette colour nobody else in the family uses, or null when all are taken.
 */
async function freeAvatarColor(familyId, exceptUserId, preferred) {
  const others = await User.find({ family: familyId, _id: { $ne: exceptUserId } }, 'avatarColor').lean();
  const used = new Set(others.map((o) => String(o.avatarColor).toUpperCase()));
  if (preferred && !used.has(preferred.toUpperCase())) return preferred;
  return User.AVATAR_COLORS.find((c) => !used.has(c)) || null;
}

/** The family member (other than this user) who already has this avatar colour, if any. */
async function colorOwner(familyId, exceptUserId, color) {
  if (!familyId) return null;
  const others = await User.find({ family: familyId, _id: { $ne: exceptUserId } }, 'name avatarColor').lean();
  return others.find((o) => String(o.avatarColor).toUpperCase() === color.toUpperCase()) || null;
}

module.exports = { familyMembers, assertMembers, freeAvatarColor, colorOwner };
