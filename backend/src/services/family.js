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

module.exports = { familyMembers, assertMembers };
