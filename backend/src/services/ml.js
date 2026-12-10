/**
 * Client for the Python ML service (scikit-learn).
 * Every call has a short timeout and a keyword-based fallback, so the app keeps
 * working when the ML service is down.
 */
const config = require('../config');

const TIMEOUT_MS = 2500;

async function post(path, body) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(`${config.mlServiceUrl}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(`ML service ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

// ---- Fallbacks --------------------------------------------------------------------

const MINUTE_HINTS = [
  [/(deep clean|spring clean|move|renovat|paint)/i, 180],
  [/(grocer|shopping|errand|drive|pick up|drop off)/i, 60],
  [/(laundry|wash clothes|iron)/i, 60],
  [/(cook|dinner|lunch|meal prep|bake)/i, 60],
  [/(vacuum|mop|clean|tidy|bathroom|kitchen)/i, 45],
  [/(dishes|dishwasher|trash|recycl|bins|water plants|feed|walk the dog)/i, 15],
  [/(bed|sheets)/i, 20],
];

const CATEGORY_HINTS = [
  ['remembering', /(remember|remind|birthday|deadline|form|renew|expire|bill|pay|medicine|vaccin)/i],
  ['coordinating', /(coordinat|weekend|activit|carpool|together|family|party|visit|guests|sync)/i],
  ['organizing', /(organi[sz]e|appointment|book|schedule|arrange|prepare|pack|sort)/i],
  ['planning', /(plan|menu|meal|budget|holiday|vacation|trip|list|week)/i],
];

function fallbackEstimate(title) {
  const hit = MINUTE_HINTS.find(([re]) => re.test(title));
  return { minutes: hit ? hit[1] : 30, source: 'fallback' };
}

function fallbackClassify(title) {
  const hit = CATEGORY_HINTS.find(([, re]) => re.test(title));
  return { category: hit ? hit[0] : 'planning', confidence: hit ? 0.5 : 0.25, source: 'fallback' };
}

// ---- Public API -------------------------------------------------------------------

async function estimateMinutes(title, description = '') {
  try {
    const out = await post('/estimate', { title, description });
    return { minutes: out.minutes, source: 'ml' };
  } catch {
    return fallbackEstimate(`${title} ${description}`);
  }
}

async function classifyResponsibility(title, description = '') {
  try {
    const out = await post('/classify', { title, description });
    return { category: out.category, confidence: out.confidence, source: 'ml' };
  } catch {
    return fallbackClassify(`${title} ${description}`);
  }
}

/** Next week's minutes per member (ml/workload_model.py). Throws when the ML service is down: see services/workload.js. */
async function predictWorkload(members) {
  return post('/workload/predict', { members });
}

module.exports = { estimateMinutes, classifyResponsibility, predictWorkload, fallbackEstimate, fallbackClassify };
