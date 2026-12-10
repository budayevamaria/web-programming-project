/**
 * Demo data: the Miller family from the design.
 *   npm run seed
 * Log in as nika.miller@email.com / homesync1 (also maria.miller@…, diara.miller@…)
 */
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const config = require('./config');
const User = require('./models/User');
const Family = require('./models/Family');
const Task = require('./models/Task');
const Responsibility = require('./models/Responsibility');
const Event = require('./models/Event');
const Activity = require('./models/Activity');
const Invitation = require('./models/Invitation');
const Payment = require('./models/Payment');
const WorkLabel = require('./models/WorkLabel');
const Comment = require('./models/Comment');
const ShoppingItem = require('./models/ShoppingItem');
const { syncDelegation } = require('./services/delegation');

const PASSWORD = 'homesync1';

/** Date relative to today at a given hour. */
function at(dayOffset, hour, minute = 0) {
  const d = new Date();
  d.setDate(d.getDate() + dayOffset);
  d.setHours(hour, minute, 0, 0);
  return d;
}

async function seed() {
  await mongoose.connect(config.mongoUri);
  const emails = ['nika.miller@email.com', 'maria.miller@email.com', 'diara.miller@email.com'];
  // Also remove the demo accounts from before the rename (Anna and Ivan Miller)
  const cleanup = [...emails, 'anna.miller@email.com', 'ivan.miller@email.com'];
  const existing = await User.find({ email: { $in: cleanup } });
  // What people chose for themselves survives a re-seed: avatar (colour and photo) and personal details
  const KEEP = ['avatarColor', 'avatarData', 'avatarMime', 'avatarVersion', 'phone', 'birthday', 'bio', 'householdRole', 'prefs'];
  const chosen = new Map(
    (await User.find({ email: { $in: emails } }).select('+avatarData +avatarMime').lean()).map((u) => [
      u.email,
      Object.fromEntries(KEEP.filter((k) => u[k] !== undefined && u[k] !== null).map((k) => [k, u[k]])),
    ])
  );
  const keep = (email) => chosen.get(email) || {};
  const familyIds = [...new Set(existing.map((u) => String(u.family)).filter((f) => f !== 'null'))];
  await Promise.all([
    Task.deleteMany({ family: { $in: familyIds } }),
    Responsibility.deleteMany({ family: { $in: familyIds } }),
    Event.deleteMany({ family: { $in: familyIds } }),
    Activity.deleteMany({ family: { $in: familyIds } }),
    Invitation.deleteMany({ family: { $in: familyIds } }),
    Payment.deleteMany({ family: { $in: familyIds } }),
    WorkLabel.deleteMany({ family: { $in: familyIds } }),
    Comment.deleteMany({ family: { $in: familyIds } }),
    ShoppingItem.deleteMany({ family: { $in: familyIds } }),
    Family.deleteMany({ _id: { $in: familyIds } }),
    User.deleteMany({ email: { $in: cleanup } }),
  ]);

  const passwordHash = await bcrypt.hash(PASSWORD, 10);
  // Diara's birthday is always coming up soon, so the family page has one to show
  const soon = new Date(Date.now() + 12 * 86400000);
  const diaraBirthday = `2008-${String(soon.getMonth() + 1).padStart(2, '0')}-${String(soon.getDate()).padStart(2, '0')}`;
  const [nika, maria, diara] = await User.create([
    {
      name: 'Nika Miller', email: emails[0], passwordHash, avatarColor: '#E0E3ED', familyRole: 'admin',
      phone: '+7 701 555 0142', birthday: '1990-04-18', bio: 'Keeps the family calendar alive. Ask me before booking anything.',
      ...keep(emails[0]),
    },
    {
      name: 'Maria Miller', email: emails[1], passwordHash, avatarColor: '#C9DA99', familyRole: 'member',
      phone: '+7 702 555 0177', birthday: '1988-09-03', bio: 'Cooking and groceries are mine. Text me, I rarely pick up calls.',
      ...keep(emails[1]),
    },
    {
      name: 'Diara Miller', email: emails[2], passwordHash, avatarColor: '#B9B5DF', familyRole: 'member',
      birthday: diaraBirthday, bio: 'Fixes things around the house.',
      ...keep(emails[2]),
    },
  ]);
  let code = 'MILLER26';
  if (await Family.exists({ inviteCode: code })) code = await Family.uniqueInviteCode('Miller');
  const family = await Family.create({
    name: 'The Miller family',
    inviteCode: code,
    owner: nika._id,
    members: [nika._id, maria._id, diara._id],
  });
  await User.updateMany({ _id: { $in: [nika._id, maria._id, diara._id] } }, { family: family._id });

  const f = family._id;
  const base = { family: f, createdBy: maria._id };
  const done = (who, dayOffset, hour) => ({ status: 'done', completedBy: who._id, completedAt: at(dayOffset, hour) });

  const tasks = await Task.create([
    {
      ...base,
      title: 'Do the laundry',
      description: 'Wash, dry and fold the family laundry. Separate whites and use the gentle cycle.',
      assignee: nika._id,
      dueAt: at(0, 10),
      durationMinutes: 60,
      priority: 'high',
      reminderMinutes: 15,
      repeat: 'weekly',
      status: 'in_progress',
      subtasks: [
        { title: 'Sort and wash clothes', done: true },
        { title: 'Dry the laundry', done: false },
        { title: 'Fold and put away', done: false },
      ],
    },
    { ...base, createdBy: diara._id, title: 'Buy groceries', assignee: diara._id, dueAt: at(0, 14), durationMinutes: 60 },
    { ...base, title: 'Prepare dinner', assignee: maria._id, dueAt: at(0, 18), durationMinutes: 60 },
    { ...base, title: 'Vacuum the living room', assignee: nika._id, dueAt: at(1, 11), durationMinutes: 30, priority: 'low' },
    { ...base, title: 'Water the plants', assignee: nika._id, dueAt: at(1, 9), durationMinutes: 10, priority: 'low', repeat: 'weekly' },
    { ...base, title: 'Clean the bathroom', assignee: nika._id, dueAt: at(2, 10), durationMinutes: 45 },
    { ...base, title: 'Change bed sheets', assignee: nika._id, dueAt: at(3, 10), durationMinutes: 20, priority: 'low' },
    { ...base, title: 'Pay the electricity bill', assignee: nika._id, dueAt: at(2, 19), durationMinutes: 15, priority: 'high' },
    { ...base, title: 'Pack school bags', assignee: nika._id, dueAt: at(1, 20), durationMinutes: 15 },
    { ...base, title: 'Fix the wobbly chair', assignee: diara._id, dueAt: at(4, 16), durationMinutes: 30, priority: 'low' },
    { ...base, title: 'Drive to dentist', assignee: diara._id, dueAt: at(3, 9), durationMinutes: 90 },
    // For the whole family (no single assignee)
    { ...base, title: 'Tidy up before guests arrive', assignee: null, dueAt: at(0, 17), durationMinutes: 30 },
    { ...base, createdBy: nika._id, title: 'Sunday garden clean-up', assignee: null, dueAt: at(2, 11), durationMinutes: 60, priority: 'low' },
    { ...base, title: 'Clean the kitchen', assignee: maria._id, dueAt: at(0, 8), durationMinutes: 45, ...done(maria, 0, 8) },
    { ...base, title: 'Take out recycling', assignee: diara._id, dueAt: at(-1, 19), durationMinutes: 10, priority: 'low', ...done(diara, -1, 19) },
    // A week of completed history for the analytics charts
    ...[
      [nika, -1, 'Mop the hallway', 30], [nika, -1, 'Unload the dishwasher', 15], [maria, -1, 'Make lunches', 20],
      [nika, -2, 'Do the laundry', 60], [maria, -2, 'Prepare dinner', 60], [nika, -2, 'Tidy the kids’ room', 30],
      [diara, -2, 'Take out the trash', 10], [nika, -3, 'Prepare dinner', 60], [nika, -3, 'Clean the kitchen', 45],
      [maria, -3, 'Buy groceries', 60], [nika, -3, 'Wipe the counters', 10], [nika, -4, 'Vacuum the bedrooms', 30],
      [maria, -4, 'Iron school shirts', 30], [nika, -4, 'Prepare dinner', 60], [diara, -5, 'Wash the car', 45],
      [nika, -5, 'Clean the bathroom', 45], [nika, -5, 'Prepare dinner', 60], [maria, -5, 'Feed the cat', 5],
      [nika, -6, 'Do the laundry', 60], [maria, -6, 'Clean the fridge', 30], [nika, -6, 'Prepare dinner', 60],
      [diara, -9, 'Mow the lawn', 60], [nika, -9, 'Do the laundry', 60], [maria, -10, 'Prepare dinner', 60],
      [nika, -11, 'Clean the kitchen', 45], [nika, -12, 'Buy groceries', 60],
    ].map(([who, d, title, mins], i) => ({
      ...base,
      title,
      assignee: who._id,
      dueAt: at(d, 9 + (i % 9)),
      durationMinutes: mins,
      ...done(who, d, 10 + (i % 9)),
    })),
  ]);

  const byTitle = (t) => tasks.find((x) => x.title === t && x.status !== 'done');
  const rb = { family: f, createdBy: nika._id };
  await Responsibility.create([
    { ...rb, title: 'Plan weekly meals', category: 'planning', owner: nika._id, deadline: at(6, 12), repeat: 'weekly', relatedTask: byTitle('Prepare dinner')._id, includes: 'Choose recipes, check the pantry and write the shopping list.' },
    { ...rb, title: 'Plan laundry supplies', category: 'planning', owner: nika._id, relatedTask: byTitle('Do the laundry')._id },
    { ...rb, title: 'Plan the family budget', category: 'planning', owner: nika._id, deadline: at(10, 18), repeat: 'monthly' },
    { ...rb, title: 'Plan the winter holidays', category: 'planning', owner: nika._id, deadline: at(14, 12) },
    { ...rb, title: 'Plan school lunches', category: 'planning', owner: maria._id, repeat: 'weekly' },
    { ...rb, title: 'Plan the garden for spring', category: 'planning', owner: diara._id },
    { ...rb, title: 'Remember school forms', category: 'remembering', owner: nika._id, deadline: at(3, 9) },
    { ...rb, title: 'Remember birthdays and gifts', category: 'remembering', owner: nika._id },
    { ...rb, title: 'Remember to pay bills', category: 'remembering', owner: nika._id, repeat: 'monthly', relatedTask: byTitle('Pay the electricity bill')._id },
    { ...rb, title: 'Remember vaccination dates', category: 'remembering', owner: maria._id },
    { ...rb, title: 'Organize appointments', category: 'organizing', owner: maria._id, deadline: at(3, 9), relatedTask: byTitle('Drive to dentist')._id },
    { ...rb, title: 'Organize the pantry', category: 'organizing', owner: nika._id },
    { ...rb, title: 'Organize kids’ clothes by season', category: 'organizing', owner: maria._id },
    { ...rb, title: 'Plan weekend activities', category: 'coordinating', owner: diara._id, deadline: at(1, 12), includes: 'Find options, check everyone’s calendar and book what’s needed.' },
    { ...rb, title: 'Coordinate grandparents’ visits', category: 'coordinating', owner: maria._id },
    { ...rb, title: 'Coordinate after-school pickups', category: 'coordinating', owner: nika._id, repeat: 'weekly' },
  ]);

  // Open chores Maria assigned to someone else count as her follow-up work
  for (const t of tasks.filter((x) => x.status !== 'done')) await syncDelegation(t);

  // A little life in the new features: thanks, a comment and a shopping list
  const others = (id) => [nika._id, maria._id, diara._id].filter((x) => String(x) !== String(id));
  const finished = tasks.filter((x) => x.status === 'done' && x.completedBy).slice(0, 3);
  for (const t of finished) {
    t.thanks = [{ from: others(t.completedBy)[0], at: new Date(Date.now() - 3 * 3600000) }];
    await t.save();
  }
  const laundry = tasks.find((x) => x.title === 'Do the laundry' && x.status !== 'done');
  if (laundry) {
    await Comment.create([
      { family: f, task: laundry._id, author: maria._id, text: 'We are out of washing powder, could you pick some up?', createdAt: new Date(Date.now() - 5 * 3600000) },
      { family: f, task: laundry._id, author: nika._id, text: 'Sure, adding it to the shopping list.', createdAt: new Date(Date.now() - 4 * 3600000) },
    ]);
  }
  await ShoppingItem.create([
    { family: f, title: 'Washing powder', addedBy: nika._id },
    { family: f, title: 'Milk', note: '2 l', addedBy: maria._id },
    { family: f, title: 'Bread', addedBy: diara._id },
    { family: f, title: 'Apples', note: '1 kg', addedBy: maria._id },
    { family: f, title: 'Coffee', addedBy: diara._id, done: true, doneBy: nika._id, doneAt: new Date(Date.now() - 20 * 3600000) },
  ]);

  const everyone = [nika._id, maria._id, diara._id];
  await Event.create([
    { family: f, createdBy: nika._id, title: 'Family dinner', description: 'An evening to catch up, cook and eat together.', start: at(2, 18, 30), end: at(2, 20), location: 'Home · Dining room', participants: everyone, category: 'family' },
    { family: f, createdBy: maria._id, title: 'Dentist appointment', start: at(3, 9), end: at(3, 10), location: 'City Dental', participants: [nika._id, maria._id], category: 'appointment' },
    { family: f, createdBy: diara._id, title: 'Family walk', start: at(6, 11), end: at(6, 13), location: 'Park', participants: everyone, category: 'chore' },
    { family: f, createdBy: maria._id, title: 'School meeting', start: at(8, 17), end: at(8, 18), location: 'School', participants: [maria._id, diara._id], category: 'appointment' },
    { family: f, createdBy: nika._id, title: 'Visit grandparents', start: at(12, 15), end: at(12, 19), participants: everyone, category: 'family' },
  ]);

  const ago = (h) => new Date(Date.now() - h * 3600000);
  await Activity.insertMany([
    { family: f, actor: nika._id, verb: 'planned', kind: 'New event', targetTitle: 'Family dinner', createdAt: ago(5) },
    { family: f, actor: diara._id, verb: 'added', kind: 'New task', targetTitle: 'Buy groceries', createdAt: ago(4) },
    { family: f, actor: maria._id, verb: 'completed', kind: 'Chore completed', targetTitle: 'Clean the kitchen', createdAt: ago(2) },
  ]);

  console.log(`Seeded "${family.name}" (code ${family.inviteCode}). Log in as ${emails[0]} / ${PASSWORD}`);
  await mongoose.disconnect();
}

seed().catch((err) => {
  console.error(err);
  process.exit(1);
});
