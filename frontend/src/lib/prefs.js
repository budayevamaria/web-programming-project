import { useEffect, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { patch } from './api';
import { useAuth } from './auth';

/** Filters saved in this browser before they moved to the server (read once, then dropped). */
function takeLocal(userId, name) {
  const key = `homesync.prefs.${userId}.${name}`;
  try {
    const saved = JSON.parse(localStorage.getItem(key) || '{}') || {};
    localStorage.removeItem(key);
    return saved;
  } catch {
    return {};
  }
}

/**
 * Remembers some URL filters (the tasks view, the calendar view...) on the server, per person,
 * so they come back on any device. Opening the page without them restores the last choice;
 * a link that sets them still wins. Returns true while the saved choice is being put back,
 * so the page can wait instead of loading twice.
 */
export function useRememberedParams(name, keys) {
  const { user, setMembership } = useAuth();
  const [params, setParams] = useSearchParams();
  const userRef = useRef(user);
  userRef.current = user;
  const restoring = useRef(null);

  if (restoring.current === null) {
    // Decide once, on the first render. The saved filters arrive with the user at login.
    const server = user?.prefs?.[name] || {};
    const saved = keys.some((k) => server[k]) ? server : takeLocal(user?.id, name);
    const toRestore = keys.some((k) => params.has(k))
      ? []
      : Object.entries(saved).filter(([k, v]) => keys.includes(k) && typeof v === 'string' && v);
    restoring.current = toRestore.length ? toRestore : false;
  }

  useEffect(() => {
    if (restoring.current) {
      const next = new URLSearchParams(params);
      restoring.current.forEach(([k, v]) => next.set(k, v));
      restoring.current = false;
      setParams(next, { replace: true });
      return;
    }
    const u = userRef.current;
    if (!u) return;
    const current = Object.fromEntries(keys.map((k) => [k, params.get(k) || '']));
    const saved = u.prefs?.[name] || {};
    if (keys.every((k) => (saved[k] || '') === current[k])) return;
    // Update the app right away (coming back to the page uses it), then tell the server
    setMembership({ user: { ...u, prefs: { ...u.prefs, [name]: { ...saved, ...current } } } });
    patch('/auth/me/prefs', { [name]: current }).catch(() => {
      // not saved (e.g. offline or an unknown value in the address): the page still works
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params]);

  return Boolean(restoring.current);
}
