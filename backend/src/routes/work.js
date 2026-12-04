/**
 * Invisible work detector API (all plans: it decides whether something is a chore or mental load,
 * which is part of basic tasks).
 *   POST   /api/work/detect      { text } or { texts: [...] }  -> kind of work + probabilities
 *   POST   /api/work/labels      { text, label, predicted?, confidence?, source? }  -> save a person's answer
 *   GET    /api/work/labels      the family's answers (newest first)
 *   DELETE /api/work/labels/:id  take back one of your own answers
 *   GET    /api/work/info        model size and scores, learning status
 */
const express = require('express');
const rateLimit = require('express-rate-limit');
const { z } = require('zod');
const WorkLabel = require('../models/WorkLabel');
const { requireAuth, requireFamily } = require('../middleware/auth');
const { ah, HttpError, validate } = require('../middleware/errors');
const detector = require('../services/workDetector');

const router = express.Router();
router.use(requireAuth, requireFamily);

const limit = (n) =>
  rateLimit({ windowMs: 15 * 60 * 1000, limit: n, standardHeaders: true, legacyHeaders: false, keyGenerator: (req) => String(req.user._id) });

const label = z.enum(WorkLabel.WORK_LABELS);
const taskText = z.string().trim().min(2, 'Write a few words').max(200);

router.post(
  '/detect',
  limit(900), // live typing, debounced in the browser
  validate(z.union([z.object({ text: taskText }), z.object({ texts: z.array(taskText).min(1).max(50) })])),
  ah(async (req, res) => {
    const texts = req.body.texts || [req.body.text];
    res.json(await detector.detect(texts, req.familyId));
  })
);

router.post(
  '/labels',
  limit(120),
  validate(
    z.object({
      text: taskText,
      label,
      predicted: label.nullable().optional(),
      confidence: z.number().min(0).max(1).nullable().optional(),
      source: z.enum(['detector', 'task-form', 'responsibility-form']).optional(),
    })
  ),
  ah(async (req, res) => {
    const doc = await detector.saveLabel({ familyId: req.familyId, userId: req.user._id, ...req.body });
    res.status(201).json({ label: view(doc, req.user) });
  })
);

function view(l, viewer) {
  const by = l.user && l.user.name ? l.user : null;
  return {
    id: String(l._id),
    text: l.text,
    label: l.label,
    predicted: l.predicted,
    corrected: Boolean(l.predicted && l.predicted !== l.label),
    by: by ? by.name.split(' ')[0] : viewer && String(l.user) === String(viewer._id) ? viewer.name.split(' ')[0] : null,
    mine: viewer ? String(by ? by._id : l.user) === String(viewer._id) : false,
    updatedAt: l.updatedAt,
  };
}

router.get(
  '/labels',
  ah(async (req, res) => {
    const [labels, total] = await Promise.all([
      WorkLabel.find({ family: req.familyId }).sort({ updatedAt: -1 }).limit(50).populate('user', 'name').lean(),
      WorkLabel.countDocuments({ family: req.familyId }),
    ]);
    res.json({ labels: labels.map((l) => view(l, req.user)), total });
  })
);

router.delete(
  '/labels/:id',
  ah(async (req, res) => {
    if (!/^[0-9a-f]{24}$/i.test(req.params.id)) throw new HttpError(404, 'Answer not found');
    const gone = await WorkLabel.findOneAndDelete({ _id: req.params.id, family: req.familyId, user: req.user._id });
    if (!gone) throw new HttpError(404, 'Answer not found');
    detector.scheduleRetrain();
    res.status(204).end();
  })
);

router.get(
  '/info',
  ah(async (req, res) => {
    const [info, familyAnswers, allAnswers] = await Promise.all([
      detector.info(),
      WorkLabel.countDocuments({ family: req.familyId }),
      WorkLabel.estimatedDocumentCount(),
    ]);
    res.json({ ...info, familyAnswers, allAnswers });
  })
);

module.exports = router;
