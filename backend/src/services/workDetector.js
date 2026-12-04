/**
 * Invisible work detector: which kind of work a household task is.
 *  physical | planning | remembering | organizing | coordinating, with a probability for each.
 *
 * 1. The family's own answers win ("you told us this is planning").
 * 2. Otherwise the scikit-learn model in the ML service decides (ml/work_model.py).
 * 3. If the ML service is down, keyword rules give a rough answer and are never "confident",
 *    so the app asks the person.
 * People's answers are saved (WorkLabel) and sent to the ML service to retrain the model.
 */
const config = require('../config');
const WorkLabel = require('../models/WorkLabel');
const Task = require('../models/Task');

const { WORK_LABELS, workKey } = WorkLabel;
const MENTAL = WORK_LABELS.slice(1);

async function ml(method, path, body, { timeoutMs = 2500, headers = {} } = {}) {
  const res = await fetch(`${config.mlServiceUrl}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...headers },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) throw new Error(`ML service ${res.status}`);
  return res.json();
}

// ---- Keyword fallback ---------------------------------------------------------------

const RULES = {
  remembering: /\b(remember\w*|remind\w*|don'?t forget|keep(ing)? track|keep an eye|notic\w*|make sure|check (that|if|whether)|due|deadlines?|expir\w*)\b/i,
  planning: /\b(plan|plans|planned|planning|decid\w*|choose|choosing|pick|research\w*|compar\w*|figure out|work out|think (about|ahead)|budget\w*|lists?|menus?)\b/i,
  organizing: /\b(book|booking|schedul\w*|order|ordering|arrang\w*|appointments?|fill (in|out)|sign (\w+ )?up|regist\w*|enrol\w*|apply|renew\w*|pay|paying|hire|paperwork|documents?|forms?|bills?|insurance)\b/i,
  coordinating: /\b(coordinat\w*|agree\w*|discuss\w*|ask \w+ to|talk (to|with)|check in|carpool\w*|rota|together|everyone|family meeting|group chat|split|divide|delegat\w*|negotiat\w*)\b/i,
  physical: /\b(cook\w*|clean\w*|wash\w*|wipe|mop|vacuum\w*|hoover\w*|sweep|dust|tidy|laundry|iron\w*|fold\w*|dishes|bins?|trash|rubbish|drive|pick up|drop off|feed|walk|water|mow|fix|repair|paint|carry|bath\w*|shop\w*|groceries|make the beds?)\b/i,
};

function fallbackPredict(text) {
  const hits = WORK_LABELS.filter((l) => RULES[l].test(text));
  const raw = Object.fromEntries(WORK_LABELS.map((l) => [l, hits.includes(l) ? 3 : 0.5]));
  const total = Object.values(raw).reduce((a, b) => a + b, 0);
  const probabilities = Object.fromEntries(WORK_LABELS.map((l) => [l, Math.round((raw[l] / total) * 1000) / 1000]));
  // Mental-load words ("remember to water the plants") beat the physical verb they mention
  const label = hits.find((l) => l !== 'physical') || hits[0] || 'physical';
  const ordered = [...WORK_LABELS].sort((a, b) => probabilities[b] - probabilities[a]);
  return {
    label,
    confidence: probabilities[label],
    probabilities,
    confident: false,
    runnerUp: ordered.find((l) => l !== label),
    kind: label === 'physical' ? 'physical' : 'mental',
    mentalProbability: Math.round((1 - probabilities.physical) * 1000) / 1000,
  };
}

// ---- Detection ----------------------------------------------------------------------

/**
 * @param {string[]} texts
 * @param {import('mongoose').Types.ObjectId} familyId the family's own answers are applied
 * @returns {{results: object[], model: object}}
 */
async function detect(texts, familyId) {
  let results;
  let model;
  try {
    const out = await ml('POST', '/work/predict', { texts });
    results = out.results.map((r) => ({ ...r, source: 'ml' }));
    model = { source: 'ml', ...out.model };
  } catch {
    results = texts.map((t) => ({ ...fallbackPredict(t), source: 'rules' }));
    model = { source: 'rules' };
  }

  if (familyId) {
    const keys = texts.map(workKey);
    const taught = await WorkLabel.find({ family: familyId, key: { $in: keys } })
      .sort({ updatedAt: -1 })
      .populate('user', 'name')
      .lean();
    const byKey = new Map();
    for (const t of taught) if (!byKey.has(t.key)) byKey.set(t.key, t);
    results = results.map((r, i) => {
      const t = byKey.get(keys[i]);
      if (!t) return r;
      return {
        ...r,
        label: t.label,
        kind: t.label === 'physical' ? 'physical' : 'mental',
        confident: true,
        taught: { label: t.label, by: t.user ? t.user.name.split(' ')[0] : null, id: String(t._id) },
      };
    });
  }
  return { results: results.map((r, i) => ({ text: texts[i], ...r })), model };
}

// ---- Learning from people -----------------------------------------------------------

const RETRAIN_DELAY_MS = 5000;
const status = { lastRetrainAt: null, lastRetrainOk: null, lastError: null, feedbackExamples: null, pending: false };
let timer = null;
let running = null;

/**
 * One training example per text: the answer most families gave (newest wins a tie).
 * votes = how many families gave it; the ML service needs 2+ to change a built-in example.
 */
async function trainingExamples() {
  const rows = await WorkLabel.aggregate([
    { $sort: { updatedAt: -1 } },
    { $group: { _id: { key: '$key', label: '$label' }, families: { $addToSet: '$family' }, text: { $first: '$text' }, last: { $first: '$updatedAt' } } },
    { $addFields: { votes: { $size: '$families' } } },
    { $sort: { votes: -1, last: -1 } },
    { $group: { _id: '$_id.key', label: { $first: '$_id.label' }, text: { $first: '$text' }, votes: { $first: '$votes' } } },
    { $limit: 20000 },
  ]);
  return rows.map((r) => ({ text: r.text, label: r.label, votes: r.votes }));
}

async function retrainNow() {
  if (running) {
    status.pending = true;
    return running;
  }
  running = (async () => {
    try {
      const examples = await trainingExamples();
      const info = await ml('POST', '/work/retrain', { examples }, { timeoutMs: 120000, headers: { 'X-ML-Token': config.mlToken } });
      Object.assign(status, { lastRetrainAt: new Date(), lastRetrainOk: true, lastError: null, feedbackExamples: info.feedbackExamples });
      return info;
    } catch (err) {
      Object.assign(status, { lastRetrainAt: new Date(), lastRetrainOk: false, lastError: err.message });
      console.warn('[work detector] retrain failed:', err.message);
      return null;
    } finally {
      running = null;
      if (status.pending) {
        status.pending = false;
        scheduleRetrain();
      }
    }
  })();
  return running;
}

/** Retrain a few seconds after the last answer, so a burst of answers trains once. */
function scheduleRetrain(delay = RETRAIN_DELAY_MS) {
  clearTimeout(timer);
  timer = setTimeout(retrainNow, delay);
  timer.unref?.();
}

/**
 * On start, send the ML service the current answers (it may have restarted from its seed data,
 * or still hold answers that were deleted meanwhile). The ML service may start later: retry.
 */
async function syncOnStart(attempts = 6) {
  for (let i = 0; i < attempts; i += 1) {
    // eslint-disable-next-line no-await-in-loop
    if (await retrainNow()) return;
    // eslint-disable-next-line no-await-in-loop
    await new Promise((r) => setTimeout(r, 10000).unref?.());
  }
}

async function saveLabel({ familyId, userId, text, label, predicted = null, confidence = null, source = 'detector' }) {
  const key = workKey(text);
  const doc = await WorkLabel.findOneAndUpdate(
    { user: userId, key },
    { $set: { family: familyId, text: text.trim(), label, predicted, confidence, source } },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );
  scheduleRetrain();
  // The family's tasks with this title take the answer (unless someone labelled that task by hand)
  await relabelFamilyTasks(familyId, key, label).catch((err) => console.warn('[work detector] relabel failed:', err.message));
  return doc;
}

// ---- Labelling tasks ------------------------------------------------------------------

/** What a detection result means for a task's label. */
function toWork(r) {
  return {
    label: r.label,
    confidence: r.taught ? 1 : r.confidence,
    confident: Boolean(r.confident),
    source: r.taught ? 'family' : r.source,
    at: new Date(),
  };
}

const personWork = (label) => ({ label, confidence: 1, confident: true, source: 'person', at: new Date() });

/** Label for one new or renamed task. Never throws: a task is saved even if detection fails. */
async function workForTitle(title, familyId) {
  try {
    const { results } = await detect([title], familyId);
    return toWork(results[0]);
  } catch (err) {
    console.warn('[work detector] could not label task:', err.message);
    return null;
  }
}

/**
 * Label tasks that have no label yet, or only a keyword guess while the ML model is back.
 * Used when tasks are listed, so tasks made before the detector existed get labelled too.
 */
async function labelTasks(tasks, familyId, max = 50) {
  const todo = tasks.filter((t) => !t.work || t.work.source === 'rules').slice(0, max);
  if (!todo.length) return;
  let results;
  try {
    ({ results } = await detect(todo.map((t) => t.title), familyId));
  } catch {
    return;
  }
  await Promise.all(
    todo.map((t, i) => {
      const r = results[i];
      if (t.work && r.source === 'rules') return null; // still only a guess: keep the old one
      t.work = toWork(r);
      return Task.updateOne({ _id: t._id, 'work.source': { $ne: 'person' } }, { $set: { work: t.work } });
    })
  );
}

/** After a family answers "X is planning", their tasks called X say so too. */
async function relabelFamilyTasks(familyId, key, label) {
  const tasks = await Task.find({ family: familyId, 'work.source': { $ne: 'person' } }, { title: 1 }).limit(1000).lean();
  const ids = tasks.filter((t) => workKey(t.title) === key).map((t) => t._id);
  if (!ids.length) return;
  await Task.updateMany(
    { _id: { $in: ids } },
    { $set: { work: { label, confidence: 1, confident: true, source: 'family', at: new Date() } } }
  );
}

async function info() {
  try {
    return { source: 'ml', ...(await ml('GET', '/work/info')), learning: { ...status } };
  } catch {
    return { source: 'rules', labels: WORK_LABELS, learning: { ...status } };
  }
}

module.exports = { detect, saveLabel, info, workForTitle, labelTasks, personWork, toWork, retrainNow, scheduleRetrain, syncOnStart, fallbackPredict, trainingExamples, MENTAL };
