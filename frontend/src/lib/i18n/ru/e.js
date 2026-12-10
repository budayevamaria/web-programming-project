/** Russian, part 5: next week's workload forecast (Analytics) and the Tasks and Mental Load filters. Keys are the English texts in the code. */
export default {
  '{m} min': '{m} мин',
  '{h} h': '{h} ч',
  '{h} h {m} min': '{h} ч {m} мин',
  'Next week, as it’s likely to go': 'Следующая неделя — как она, скорее всего, пройдёт',
  '{from}–{to} · about {total} of chores for the family': '{from}–{to} · около {total} домашних дел на всю семью',
  '{name}: about {forecast}, likely {low}–{high}; planned {planned}': '{name}: около {forecast}, вероятно {low}–{high}; запланировано {planned}',
  'Planned: {planned} ({n} chores)': {
    one: 'Запланировано: {planned} ({n} дело)',
    few: 'Запланировано: {planned} ({n} дела)',
    many: 'Запланировано: {planned} ({n} дел)',
    other: 'Запланировано: {planned} ({n} дела)',
  },
  'likely to get it all done': 'скорее всего, всё будет сделано',
  'about {d} may slip': 'около {d} может не успеться',
  'about {d} more than planned (overdue and shared chores)': 'около {d} сверх плана (просроченные и общие дела)',
  'Likely range': 'Вероятный диапазон',
  Forecast: 'Прогноз',
  Planned: 'Запланировано',
  'Forecast by HomeSync’s machine learning model from your planned chores and the last 4 weeks. In testing it was off by about {err} per person per week.':
    'Прогноз модели машинного обучения HomeSync по запланированным делам и последним 4 неделям. При проверке она ошибалась примерно на {err} на человека в неделю.',
  'The machine learning service is offline, so this is a simple estimate: the plan, scaled by how much each person usually finishes.':
    'Сервис машинного обучения не работает, поэтому это простая оценка: план с поправкой на то, сколько каждый обычно успевает.',

  // Tasks page filters
  Person: 'Человек',
  Anyone: 'Кто угодно',
  'Any priority': 'Любой приоритет',
  'Any kind of work': 'Любой вид работы',
  'Any time': 'Любой срок',
  Overdue: 'Просроченные',
  'Due today': 'На сегодня',
  'Next 7 days': 'Ближайшие 7 дней',
  Later: 'Позже',
  Repeating: 'Повторяющиеся',
  'Nothing on your list right now': 'Сейчас в вашем списке пусто',
  'There are no chores for you or for everyone. See what the rest of the family is doing.': 'Нет дел для вас или для всех. Посмотрите, чем занята остальная семья.',
  'See all tasks': 'Все задачи',

  // Mental Load page filters
  'Search responsibilities': 'Поиск обязанностей',
  'Search responsibilities or people': 'Поиск обязанностей или людей',
  Type: 'Тип',
  'Any type': 'Любой тип',
  'Added by people': 'Добавлены людьми',
  'Follow-ups on assigned chores': 'Контроль порученных дел',
  When: 'Когда',
  Active: 'Активные',
  'Active and done': 'Активные и завершённые',
  'No responsibilities found': 'Обязанности не найдены',
  'Try changing the search or the filters.': 'Попробуйте изменить поиск или фильтры.',
  '{name}’s responsibilities': 'Обязанности: {name}',
  'You don’t own any responsibilities yet. See what the rest of the family is carrying, or take one on.':
    'У вас пока нет своих обязанностей. Посмотрите, что несёт остальная семья, или возьмите что-то на себя.',
  'See everyone’s': 'Показать всех',
  'nothing assigned for next week': 'на следующую неделю ничего не назначено',
};
