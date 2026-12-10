/**
 * The interface language of the request ('en' or 'ru'), from the X-Lang header the client sends.
 * The server answers in English; only the few texts it writes into the family's data (starter
 * chores, "Follow up" responsibilities) and the AI's answers follow the person's language.
 */
const LANGS = ['en', 'ru'];

function langOf(req) {
  const v = String(req?.get?.('x-lang') || '').toLowerCase();
  return LANGS.includes(v) ? v : 'en';
}

/** Pick the text for a language from { en, ru } (English when missing). */
const pick = (texts, lang) => (texts && (texts[lang] || texts.en)) || '';

module.exports = { LANGS, langOf, pick };
