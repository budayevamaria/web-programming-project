
const DAY_MULTIPLIERS = {
  daily: 7,
  everyday: 7,
  'every day': 7,
  weekly: 1,
  'once a week': 1,
  '1 time per week': 1,
  'twice a week': 2,
  '2 times per week': 2,
  'three times a week': 3,
  '3 times per week': 3,
  'four times a week': 4,
  '4 times per week': 4,
  'five times a week': 5,
  '5 times per week': 5,
  'six times a week': 6,
  '6 times per week': 6,
};

const EXCLUDED_NAMES = new Set([
  'difference',
  'total',
  'together',
  'combined',
  'overall',
  'average',
  'known',
  'weekly',
]);

function cleanCell(value = '') {
  return String(value)
    .replace(/\*\*/g, '')
    .replace(/`/g, '')
    .trim();
}

function frequencyCount(value = '') {
  const normalized = value.toLowerCase().replace(/\s+/g, ' ').trim();

  if (DAY_MULTIPLIERS[normalized]) {
    return DAY_MULTIPLIERS[normalized];
  }

  const numeric = normalized.match(
    /(\d+)\s*(?:times?\s*)?(?:per week|days?\s*\/\s*week|days? a week)/
  );

  if (numeric) return Number(numeric[1]);
  if (/daily|every day|each day/.test(normalized)) return 7;
  if (/weekly|once a week/.test(normalized)) return 1;

  return null;
}

function addResult(results, name, minutes) {
  const normalizedName = cleanCell(name)
    .replace(/:$/, '')
    .trim();

  const value = Number(minutes);

  if (
    !normalizedName ||
    EXCLUDED_NAMES.has(normalizedName.toLowerCase()) ||
    !Number.isFinite(value) ||
    value <= 0
  ) {
    return;
  }

  const existing = results.find(
    (item) => item.name.toLowerCase() === normalizedName.toLowerCase()
  );

  if (existing) {
    existing.minutes += value;
  } else {
    results.push({
      name: normalizedName,
      minutes: value,
    });
  }
}

export function extractWeeklyWorkload(text = '') {
  if (!text) return [];

  const results = [];

  // Explicit weekly totals
  const weeklyPatterns = [
    /(?:^|\n)\s*[-*•]?\s*\*{0,2}([A-Z][A-Za-zÀ-ÿ'-]+)\*{0,2}\s*:\s*[^\n]*?=\s*\*{0,2}(\d+)\s*min(?:utes)?\s*(?:\/\s*week|per week)/gi,

    /(?:^|\n)\s*[-*•]?\s*\*{0,2}([A-Z][A-Za-zÀ-ÿ'-]+)\*{0,2}[^\n]*?\b(\d+)\s*min(?:utes)?\s*\([^\n)]*\b(?:per week|\/week)?/gi,
  ];

  for (const pattern of weeklyPatterns) {
    let match;

    while ((match = pattern.exec(text)) !== null) {
      addResult(results, match[1], match[2]);
    }

    if (results.length) return results;
  }

  // Markdown tables
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();

    if (!line || /^\|?\s*:?-{2,}/.test(line)) continue;

    const cells = line.split('|').map(cleanCell).filter(Boolean);

    if (cells.length < 4) continue;

    const [task, person, frequency, duration] = cells;

    if (/task|who performs|frequency|duration/i.test(
      [task, person, frequency, duration].join(' ')
    )) {
      continue;
    }

    const count = frequencyCount(frequency);
    const time = duration.match(
      /(\d+(?:\.\d+)?)\s*(?:minutes?|mins?|min)\b/i
    );

    if (
      count &&
      time &&
      /^[A-Z][A-Za-zÀ-ÿ' -]+$/.test(person)
    ) {
      addResult(results, person, Number(time[1]) * count);
    }
  }

  if (results.length) return results;

  // Prose reports
  const prosePattern =
    /\b([A-Z][A-Za-zÀ-ÿ'-]+)\b[^\n.]{0,100}?\b(daily|every day|each day|once a week|weekly|\d+\s*(?:times?\s*)?per week)\b[^\n.]{0,60}?(\d+(?:\.\d+)?)\s*(?:minutes?|mins?|min)\b/gi;

  let proseMatch;

  while ((proseMatch = prosePattern.exec(text)) !== null) {
    const count = frequencyCount(proseMatch[2]);

    if (count) {
      addResult(
        results,
        proseMatch[1],
        Number(proseMatch[3]) * count
      );
    }
  }

  return results;
}

export function formatDuration(minutes) {
  const value = Number(minutes) || 0;

  const hours = Math.floor(value / 60);
  const remainder = value % 60;

  if (!hours) return `${remainder} min`;
  if (!remainder) return `${hours} h`;

  return `${hours} h ${remainder} min`;
}
