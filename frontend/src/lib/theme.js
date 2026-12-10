/**
 * Light / dark theme. The choice ('light' | 'dark' | 'system') is kept in localStorage so the
 * page opens in the right colours before anything loads (see the script in index.html), and in
 * the account (user.prefs.theme) so it follows the person to other devices.
 */
import { useEffect, useState } from 'react';

export const THEME_KEY = 'homesync.theme';
export const THEMES = ['light', 'dark', 'system'];
const media = () => window.matchMedia?.('(prefers-color-scheme: dark)');

export function storedTheme() {
  try {
    const t = localStorage.getItem(THEME_KEY);
    return THEMES.includes(t) ? t : 'light';
  } catch {
    return 'light';
  }
}

/** 'light' or 'dark': what the page actually shows for a choice. */
export const resolveTheme = (choice) => (choice === 'system' ? (media()?.matches ? 'dark' : 'light') : choice);

export function applyTheme(choice) {
  const shown = resolveTheme(choice);
  const root = document.documentElement;
  root.dataset.theme = shown;
  root.style.colorScheme = shown; // native scrollbars, form controls
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', shown === 'dark' ? '#1b1b1b' : '#f8f8f8');
  window.dispatchEvent(new CustomEvent('homesync:theme', { detail: { choice, shown } }));
}

export function setTheme(choice) {
  try {
    localStorage.setItem(THEME_KEY, choice);
  } catch {
    /* storage unavailable: it lasts until reload */
  }
  applyTheme(choice);
}

/** Follow the system when the choice is 'system'. Call once at start-up. */
export function watchSystemTheme() {
  const m = media();
  if (!m) return;
  m.addEventListener?.('change', () => {
    if (storedTheme() === 'system') applyTheme('system');
  });
}

/** The current choice and what is shown; re-renders when either changes. */
export function useTheme() {
  const [state, setState] = useState(() => ({ choice: storedTheme(), shown: resolveTheme(storedTheme()) }));
  useEffect(() => {
    const on = (e) => setState(e.detail);
    window.addEventListener('homesync:theme', on);
    return () => window.removeEventListener('homesync:theme', on);
  }, []);
  return state;
}
