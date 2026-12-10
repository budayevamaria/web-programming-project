/**
 * Interface language: English (the texts in the code) or Russian.
 *
 *   t('Create task')                       → 'Создать задачу'
 *   t('Hello, {name}!', { name })          → 'Привет, Диара!'
 *   t('{n} active chores', { n: 3 })       → '3 активные задачи' (plural forms, see below)
 *
 * The English text is the key. A text with no translation is shown in English, so a missing entry
 * never breaks a page. Translations live in ./i18n/ru/*.js (one file per area, merged here).
 * Plural keys are objects: { one, few, many, other } in Russian, { one, other } in ./i18n/en.js.
 *
 * The choice is kept in localStorage (so the page opens in the right language before anything
 * loads) and in the account (user.prefs.lang), like the theme. Changing it re-mounts the app
 * (see LangRoot in main.jsx), so every t() call, even in constants read at render, picks it up.
 */
import { useEffect, useState } from 'react';
import en from './i18n/en';

const modules = import.meta.glob('./i18n/ru/*.js', { eager: true });
const ru = Object.assign({}, ...Object.values(modules).map((m) => m.default));
const PATTERNS = Object.values(modules).flatMap((m) => m.patterns || []);

export const LANG_KEY = 'homesync.lang';
export const LANGS = ['en', 'ru'];

export function storedLang() {
  try {
    const l = localStorage.getItem(LANG_KEY);
    return LANGS.includes(l) ? l : 'en';
  } catch {
    return 'en';
  }
}

let lang = storedLang();
export const getLang = () => lang;
/** For toLocaleDateString and friends. */
export const locale = () => (lang === 'ru' ? 'ru-RU' : 'en-US');

export function applyLang(next) {
  lang = LANGS.includes(next) ? next : 'en';
  document.documentElement.lang = lang;
  window.dispatchEvent(new CustomEvent('homesync:lang', { detail: lang }));
}

export function setLang(next) {
  try {
    localStorage.setItem(LANG_KEY, next);
  } catch {
    /* storage unavailable: it lasts until reload */
  }
  applyLang(next);
}

const rules = {};
const pluralOf = (n) => (rules[lang] ||= new Intl.PluralRules(lang === 'ru' ? 'ru' : 'en')).select(Number(n) || 0);
const fill = (s, vars) => (vars ? s.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : s);

export function t(key, vars) {
  if (key == null) return key;
  let s = lang === 'ru' ? ru[key] : undefined;
  if (s === undefined) s = en[key] ?? key;
  if (typeof s === 'object') s = s[pluralOf(vars?.n)] ?? s.other ?? s.many ?? key;
  return fill(s, vars);
}

/**
 * Texts that come from the server (error messages, mostly). Tries the dictionary, then the
 * patterns (`export const patterns = [[/^Only (.+) can …$/, 'Только $1 …']]`), else as is.
 */
export function tServer(text) {
  if (!text || lang !== 'ru') return text;
  if (ru[text] !== undefined) return t(text);
  for (const [re, out] of PATTERNS) if (re.test(text)) return text.replace(re, out);
  return text;
}

/** The current language; re-renders when it changes. */
export function useLang() {
  const [l, setL] = useState(lang);
  useEffect(() => {
    const on = (e) => setL(e.detail);
    window.addEventListener('homesync:lang', on);
    return () => window.removeEventListener('homesync:lang', on);
  }, []);
  return l;
}

/** Like locale(), but English dates put the day first ("9 Jan"), as the design does in places. */
export const dayFirstLocale = () => (lang === 'ru' ? 'ru-RU' : 'en-GB');
