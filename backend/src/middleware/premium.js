const Family = require('../models/Family');
const { isPremium } = require('../services/billing');
const { HttpError } = require('./errors');

/**
 * Premium-only features (presentation: advanced analytics, AI recommendations, report exports).
 * Run after requireAuth + requireFamily. Responds 402 with code "premium_required" otherwise.
 */
async function loadPlan(req) {
  if (req.family === undefined) req.family = await Family.findById(req.familyId).lean();
  req.isPremium = isPremium(req.family);
  return req.isPremium;
}

function requirePremium(req, _res, next) {
  loadPlan(req)
    .then((premium) => {
      if (premium) return next();
      const err = new HttpError(402, 'This is a HomeSync Premium feature. A family admin can upgrade on the Plan & billing page.');
      err.code = 'premium_required';
      return next(err);
    })
    .catch(next);
}

/** Like requirePremium, but only records req.isPremium so a route can return a lighter version. */
function withPlan(req, _res, next) {
  loadPlan(req).then(() => next(), next);
}

module.exports = { requirePremium, withPlan };
