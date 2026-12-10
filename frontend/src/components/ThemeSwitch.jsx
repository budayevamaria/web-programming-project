import { useCallback } from 'react';
import { Monitor, Moon, Sun } from 'lucide-react';
import { patch } from '../lib/api';
import { useAuth } from '../lib/auth';
import { setTheme, useTheme } from '../lib/theme';
import { setLang, t, useLang } from '../lib/i18n';

/** Saves a preference to the account, when signed in. The device keeps it either way. */
function useSavePref() {
  const { user, updateUser } = useAuth();
  return useCallback(async (values) => {
    if (!user) return;
    try {
      const { user: u } = await patch('/auth/me/prefs', values);
      updateUser(u);
    } catch {
      /* kept on this device; the account just doesn't remember it */
    }
  }, [user, updateUser]);
}

/** The theme choice, plus a way to change it that also saves it to the account. */
export function useThemeChoice() {
  const save = useSavePref();
  const { choice, shown } = useTheme();
  const choose = useCallback((next) => {
    setTheme(next);
    save({ theme: next });
  }, [save]);
  return { choice, shown, choose };
}

/** The interface language, plus a way to change it that also saves it to the account. */
export function useLangChoice() {
  const save = useSavePref();
  const lang = useLang();
  const choose = useCallback((next) => {
    // Save first: switching re-mounts the pages, and the request should not depend on them
    save({ lang: next });
    setLang(next);
  }, [save]);
  return { lang, choose };
}

/** Moon / sun button in the top bar: one click switches light ⇄ dark. */
export function ThemeToggle() {
  const { shown, choose } = useThemeChoice();
  const dark = shown === 'dark';
  const label = dark ? t('Switch to light theme') : t('Switch to dark theme');
  return (
    <button type="button" className="dash-icon-button theme-toggle" onClick={() => choose(dark ? 'light' : 'dark')}
      aria-label={label} title={label}>
      {dark ? <Sun size={22} strokeWidth={1.7} /> : <Moon size={22} strokeWidth={1.7} />}
    </button>
  );
}

/** "RU" / "EN" button: shows the language you would switch to. */
export function LangToggle({ className = 'dash-icon-button' }) {
  const { lang, choose } = useLangChoice();
  const next = lang === 'ru' ? 'en' : 'ru';
  const label = next === 'ru' ? 'Переключить на русский' : 'Switch to English';
  return (
    <button type="button" className={`${className} lang-toggle`} onClick={() => choose(next)}
      aria-label={label} title={label} lang={next}>
      {next.toUpperCase()}
    </button>
  );
}

const THEME_OPTIONS = [
  { value: 'light', label: 'Light', icon: Sun },
  { value: 'dark', label: 'Dark', icon: Moon },
  { value: 'system', label: 'Same as device', icon: Monitor },
];

/** Light / Dark / Same as device, for the profile page. */
export function ThemePicker() {
  const { choice, choose } = useThemeChoice();
  return (
    <div className="theme-picker" role="radiogroup" aria-label={t('Theme')}>
      {THEME_OPTIONS.map(({ value, label, icon: Icon }) => (
        <label key={value} className={`theme-option ${choice === value ? 'selected' : ''}`}>
          <input type="radio" name="theme" value={value} className="hs-visually-hidden"
            checked={choice === value} onChange={() => choose(value)} />
          <span className={`theme-preview theme-preview-${value}`} aria-hidden="true">
            <span /><span /><span />
          </span>
          <span className="theme-option-label"><Icon size={15} /> {t(label)}</span>
        </label>
      ))}
    </div>
  );
}

// Each language is named in itself, so anyone can find theirs
const LANG_OPTIONS = [
  { value: 'en', label: 'English' },
  { value: 'ru', label: 'Русский' },
];

/** English / Русский, for the profile page. */
export function LangPicker() {
  const { lang, choose } = useLangChoice();
  return (
    <div className="lang-picker" role="radiogroup" aria-label={t('Language')}>
      {LANG_OPTIONS.map(({ value, label }) => (
        <label key={value} className={`lang-option ${lang === value ? 'selected' : ''}`} lang={value}>
          <input type="radio" name="lang" value={value} className="hs-visually-hidden"
            checked={lang === value} onChange={() => choose(value)} />
          <span className="lang-option-code" aria-hidden="true">{value.toUpperCase()}</span>
          {label}
        </label>
      ))}
    </div>
  );
}
