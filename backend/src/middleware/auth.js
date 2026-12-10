const jwt = require('jsonwebtoken');
const config = require('../config');
const User = require('../models/User');
const { HttpError } = require('./errors');

function signToken(user, expiresIn = config.jwtExpiresIn) {
  return jwt.sign({ sub: user._id.toString() }, config.jwtSecret, { expiresIn });
}

async function requireAuth(req, _res, next) {
  try {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : null;
    if (!token) throw new HttpError(401, 'Not authenticated');
    let payload;
    try {
      payload = jwt.verify(token, config.jwtSecret);
    } catch {
      throw new HttpError(401, 'Your session has expired. Please log in again.');
    }
    const user = await User.findById(payload.sub);
    if (!user) throw new HttpError(401, 'User no longer exists');
    // A password change or reset signs out every session that started before it
    if (user.passwordChangedAt && payload.iat * 1000 < user.passwordChangedAt.getTime() - 1000) {
      throw new HttpError(401, 'Your password was changed. Please log in again.');
    }
    req.user = user;
    next();
  } catch (err) {
    next(err);
  }
}

function requireFamily(req, _res, next) {
  if (!req.user.family) return next(new HttpError(403, 'Create or join a family first'));
  req.familyId = req.user.family;
  return next();
}

function requireAdmin(req, _res, next) {
  if (req.user.familyRole !== 'admin') return next(new HttpError(403, 'Only a family admin can do this'));
  return next();
}

module.exports = { signToken, requireAuth, requireFamily, requireAdmin };
