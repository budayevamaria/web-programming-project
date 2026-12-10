/** The family's shared shopping list: anyone adds, anyone ticks off, prices count against the grocery budget. */
const express = require('express');
const { z } = require('zod');
const ShoppingItem = require('../models/ShoppingItem');
const Family = require('../models/Family');
const { avatarUrl } = require('../models/User');
const { requireAuth, requireFamily } = require('../middleware/auth');
const { ah, validate, HttpError } = require('../middleware/errors');

const router = express.Router();
router.use(requireAuth, requireFamily);

const POPULATE = [
  { path: 'addedBy', select: 'name avatarColor avatarVersion' },
  { path: 'doneBy', select: 'name avatarColor avatarVersion' },
];
const person = (u) => (u && u._id ? { id: u._id.toString(), name: u.name, avatarColor: u.avatarColor, avatarUrl: avatarUrl(u) } : null);
const serialize = (i) => ({
  id: i._id.toString(),
  title: i.title,
  note: i.note,
  price: i.price ?? null,
  done: i.done,
  addedBy: person(i.addedBy),
  doneBy: person(i.doneBy),
  doneAt: i.doneAt,
  createdAt: i.createdAt,
});

const OPEN_LIMIT = 200;
const BOUGHT_SHOWN = 200;
// Purchases sent for the budget: enough to cover a month in any time zone
const SPENT_DAYS = 40;

const budgetOf = (family) => ({
  amount: family?.shoppingBudget?.amount ?? null,
  period: family?.shoppingBudget?.period || 'month',
});

router.get(
  '/',
  ah(async (req, res) => {
    const since = new Date(Date.now() - SPENT_DAYS * 86400000);
    const [open, bought, spent, family] = await Promise.all([
      ShoppingItem.find({ family: req.familyId, done: false }).populate(POPULATE).sort({ createdAt: -1 }).limit(OPEN_LIMIT),
      ShoppingItem.find({ family: req.familyId, done: true, archived: { $ne: true } })
        .populate(POPULATE).sort({ doneAt: -1 }).limit(BOUGHT_SHOWN),
      // every priced purchase of the last weeks, cleared ones included: the client sums the current week or month
      ShoppingItem.find({ family: req.familyId, done: true, price: { $gt: 0 }, doneAt: { $gte: since } })
        .select('price doneAt').sort({ doneAt: -1 }).lean(),
      Family.findById(req.familyId).select('shoppingBudget').lean(),
    ]);
    res.json({
      items: open.map(serialize),
      bought: bought.map(serialize),
      spent: spent.map((s) => ({ id: s._id.toString(), price: s.price, doneAt: s.doneAt })),
      budget: budgetOf(family),
    });
  })
);

// Tenge, with at most two decimals; empty or null clears the price
const price = z.preprocess(
  (v) => (v === '' ? null : v),
  z.number({ error: 'The price must be a number' })
    .min(0, 'The price cannot be negative')
    .max(100000000, 'That price is too big')
    .transform((n) => Math.round(n * 100) / 100)
    .nullable()
);

const itemSchema = z.object({
  title: z.string().trim().min(1, 'What should someone buy?').max(80),
  note: z.string().trim().max(40).optional(),
  price: price.optional(),
});

router.post(
  '/',
  validate(itemSchema),
  ah(async (req, res) => {
    const openCount = await ShoppingItem.countDocuments({ family: req.familyId, done: false });
    if (openCount >= OPEN_LIMIT) throw new HttpError(400, 'The list is full. Tick off or remove a few items first.');
    // Already on the list (not bought yet)? Don't add it twice.
    const escaped = req.body.title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const twin = await ShoppingItem.findOne({ family: req.familyId, done: false, title: new RegExp(`^${escaped}$`, 'i') });
    if (twin) {
      let changed = false;
      if (req.body.note && req.body.note !== twin.note) { twin.note = req.body.note; changed = true; }
      if (req.body.price != null && req.body.price !== twin.price) { twin.price = req.body.price; changed = true; }
      if (changed) await twin.save();
      await twin.populate(POPULATE);
      return res.json({ item: serialize(twin), duplicate: true });
    }
    const item = await ShoppingItem.create({ ...req.body, family: req.familyId, addedBy: req.user._id });
    await item.populate(POPULATE);
    return res.status(201).json({ item: serialize(item) });
  })
);

// The grocery budget: any member can set it; amount null removes it
router.patch(
  '/budget',
  validate(z.object({
    amount: z.number({ error: 'The budget must be a number' })
      .min(0, 'The budget cannot be negative')
      .max(1000000000, 'That budget is too big')
      .transform((n) => Math.round(n * 100) / 100)
      .nullable(),
    period: z.enum(['week', 'month']).optional(),
  })),
  ah(async (req, res) => {
    const set = { 'shoppingBudget.amount': req.body.amount };
    if (req.body.period) set['shoppingBudget.period'] = req.body.period;
    const family = await Family.findByIdAndUpdate(req.familyId, { $set: set }, { new: true, runValidators: true })
      .select('shoppingBudget').lean();
    if (!family) throw new HttpError(404, 'Family not found');
    res.json({ budget: budgetOf(family) });
  })
);

// "Clear bought": hides everything already ticked off; prices still count in the budget
router.post(
  '/clear-bought',
  ah(async (req, res) => {
    const r = await ShoppingItem.updateMany({ family: req.familyId, done: true, archived: { $ne: true } }, { $set: { archived: true } });
    res.json({ removed: r.modifiedCount });
  })
);

async function load(req) {
  const item = await ShoppingItem.findOne({ _id: req.params.id, family: req.familyId });
  if (!item) throw new HttpError(404, 'Item not found');
  return item;
}

router.patch(
  '/:id',
  validate(itemSchema.partial().extend({ done: z.boolean().optional() })),
  ah(async (req, res) => {
    const item = await load(req);
    const { done, ...rest } = req.body;
    Object.assign(item, rest);
    if (done !== undefined && done !== item.done) {
      item.done = done;
      item.doneBy = done ? req.user._id : null;
      item.doneAt = done ? new Date() : null;
      item.archived = false;
    }
    await item.save();
    await item.populate(POPULATE);
    res.json({ item: serialize(item) });
  })
);

router.delete(
  '/:id',
  ah(async (req, res) => {
    const item = await load(req);
    await item.deleteOne();
    res.status(204).end();
  })
);

module.exports = router;
