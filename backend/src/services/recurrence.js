/** Next occurrence for a repeating chore/responsibility. Returns null when it doesn't repeat. */
function nextOccurrence(date, repeat) {
  if (!date || !repeat || repeat === 'none') return null;
  const d = new Date(date);
  if (repeat === 'daily') d.setDate(d.getDate() + 1);
  else if (repeat === 'weekly') d.setDate(d.getDate() + 7);
  else if (repeat === 'monthly') d.setMonth(d.getMonth() + 1);
  else return null;
  return d;
}

module.exports = { nextOccurrence };
