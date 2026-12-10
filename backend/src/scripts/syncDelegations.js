/**
 * One-off: re-sync every task's "Follow up" responsibility, so it belongs to the
 * task's creator (older data gave it to whoever last reassigned the task).
 * Run: npm run sync:delegations
 */
const mongoose = require('mongoose');
const config = require('../config');
const Task = require('../models/Task');
const Responsibility = require('../models/Responsibility');
const { syncDelegation } = require('../services/delegation');

async function main() {
  await mongoose.connect(config.mongoUri);
  const before = await Responsibility.find({ source: 'delegation' }, 'relatedTask owner').lean();
  const ownerBefore = new Map(before.map((r) => [String(r.relatedTask), String(r.owner)]));
  let moved = 0;
  let created = 0;
  let removed = 0;
  // open tasks, plus finished ones that already have a follow-up (old history stays as it was)
  const tasks = await Task.find({ $or: [{ status: { $ne: 'done' } }, { _id: { $in: [...ownerBefore.keys()] } }] });
  for (const t of tasks) {
    const r = await syncDelegation(t);
    const was = ownerBefore.get(String(t._id));
    if (r && !was) created++;
    else if (!r && was) removed++;
    else if (r && was !== String(r.owner)) moved++;
  }
  console.log(`Tasks: ${tasks.length} · follow-ups moved to the creator: ${moved} · added: ${created} · removed: ${removed}`);
  await mongoose.disconnect();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
