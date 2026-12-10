/**
 * Starter chores, so a new family doesn't open an empty task list.
 * Every chore is for the whole family (assignee null) until someone takes it on.
 */
const PACKS = {
  kids: {
    label: 'Family with kids',
    chores: [
      { title: 'Take out the trash', ru: 'Вынести мусор', repeat: 'weekly', day: 1, hour: 19, minutes: 10, priority: 'medium' },
      { title: 'Do the laundry', ru: 'Постирать бельё', repeat: 'weekly', day: 2, hour: 18, minutes: 60, priority: 'medium' },
      { title: 'Pack school bags', ru: 'Собрать школьные рюкзаки', repeat: 'daily', day: 0, hour: 20, minutes: 15, priority: 'high' },
      { title: 'Cook dinner', ru: 'Приготовить ужин', repeat: 'daily', day: 0, hour: 18, minutes: 45, priority: 'medium' },
      { title: 'Tidy the kids’ room', ru: 'Убрать в детской', repeat: 'weekly', day: 3, hour: 17, minutes: 30, priority: 'low' },
      { title: 'Buy groceries', ru: 'Купить продукты', repeat: 'weekly', day: 4, hour: 12, minutes: 60, priority: 'medium' },
      { title: 'Vacuum the living room', ru: 'Пропылесосить гостиную', repeat: 'weekly', day: 5, hour: 11, minutes: 30, priority: 'low' },
    ],
  },
  couple: {
    label: 'Living as a couple',
    chores: [
      { title: 'Take out the trash', ru: 'Вынести мусор', repeat: 'weekly', day: 1, hour: 19, minutes: 10, priority: 'medium' },
      { title: 'Buy groceries', ru: 'Купить продукты', repeat: 'weekly', day: 2, hour: 18, minutes: 60, priority: 'medium' },
      { title: 'Do the laundry', ru: 'Постирать бельё', repeat: 'weekly', day: 3, hour: 19, minutes: 60, priority: 'medium' },
      { title: 'Cook dinner', ru: 'Приготовить ужин', repeat: 'daily', day: 0, hour: 19, minutes: 45, priority: 'medium' },
      { title: 'Clean the bathroom', ru: 'Убрать в ванной', repeat: 'weekly', day: 5, hour: 11, minutes: 40, priority: 'low' },
      { title: 'Pay the bills', ru: 'Оплатить счета', repeat: 'monthly', day: 6, hour: 10, minutes: 20, priority: 'high' },
    ],
  },
  flatmates: {
    label: 'Flatmates',
    chores: [
      { title: 'Take out the trash', ru: 'Вынести мусор', repeat: 'weekly', day: 1, hour: 20, minutes: 10, priority: 'medium' },
      { title: 'Clean the kitchen', ru: 'Убрать на кухне', repeat: 'weekly', day: 2, hour: 19, minutes: 40, priority: 'medium' },
      { title: 'Clean the bathroom', ru: 'Убрать в ванной', repeat: 'weekly', day: 4, hour: 19, minutes: 40, priority: 'medium' },
      { title: 'Buy shared supplies', ru: 'Купить общие хозтовары', repeat: 'weekly', day: 5, hour: 12, minutes: 30, priority: 'low' },
      { title: 'Pay the rent', ru: 'Оплатить аренду', repeat: 'monthly', day: 6, hour: 10, minutes: 15, priority: 'high' },
    ],
  },
};

const { localAt } = require('./weekly');

const PACK_KEYS = Object.keys(PACKS);

/**
 * The chores of a pack with real due dates: `day` days from today at `hour`, on the
 * family's clock (tz = the browser's getTimezoneOffset), titled in the person's language. Pure, for tests.
 */
function starterTasks(pack, now = new Date(), tz = undefined, lang = 'en') {
  const p = PACKS[pack];
  if (!p) return [];
  return p.chores.map((c) => {
    let due = localAt(now, c.day, c.hour, tz);
    if (due <= now) due = localAt(now, c.day + 1, c.hour, tz); // today's slot already passed: tomorrow
    return {
      title: lang === 'ru' && c.ru ? c.ru : c.title,
      assignee: null,
      dueAt: due,
      durationMinutes: c.minutes,
      priority: c.priority,
      repeat: c.repeat,
      reminderMinutes: 15,
    };
  });
}

module.exports = { PACKS, PACK_KEYS, starterTasks };
