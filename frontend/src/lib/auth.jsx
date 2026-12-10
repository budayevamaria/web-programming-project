import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { get, post, setUnauthorizedHandler, tokenStore } from './api';
import { setTheme, storedTheme } from './theme';
import { setLang, storedLang } from './i18n';

/** The theme and language saved in the account win over this device's, so it follows the person around. */
const syncTheme = (u) => {
  const t = u?.prefs?.theme;
  if (t && t !== storedTheme()) setTheme(t);
  const l = u?.prefs?.lang;
  if (l && l !== storedLang()) setLang(l);
};

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [family, setFamily] = useState(null);
  const [loading, setLoading] = useState(true);

  const logout = useCallback(() => {
    tokenStore.clear();
    setUser(null);
    setFamily(null);
  }, []);

  const refreshFamily = useCallback(async () => {
    try {
      const { family: f } = await get('/family');
      setFamily(f);
      return f;
    } catch {
      setFamily(null);
      return null;
    }
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(logout);
    if (!tokenStore.get()) {
      setLoading(false);
      return;
    }
    get('/auth/me')
      .then(async ({ user: u }) => {
        syncTheme(u);
        setUser(u);
        if (u.family) await refreshFamily();
      })
      .catch(() => tokenStore.clear())
      .finally(() => setLoading(false));
  }, [logout, refreshFamily]);

  const finishAuth = useCallback(
    async ({ token, user: u }, remember = true) => {
      tokenStore.set(token, remember);
      syncTheme(u);
      setUser(u);
      if (u.family) await refreshFamily();
      return u;
    },
    [refreshFamily]
  );

  const login = useCallback(
    async (email, password, remember) => finishAuth(await post('/auth/login', { email, password, remember }), remember),
    [finishAuth]
  );
  const register = useCallback(
    async (name, email, password) => finishAuth(await post('/auth/register', { name, email, password })),
    [finishAuth]
  );

  /** After creating/joining a family the server returns both. */
  const setMembership = useCallback(({ user: u, family: f }) => {
    if (u) setUser(u);
    if (f) setFamily(f);
  }, []);

  /** Sign in with a token the server just gave (after resetting a password). */
  const signIn = useCallback((data) => finishAuth(data), [finishAuth]);

  /** Update the signed-in user (e.g. remembered settings) without a reload. */
  const updateUser = useCallback((u) => setUser(u), []);

  const value = useMemo(
    () => ({ user, family, loading, login, register, logout, refreshFamily, setMembership, signIn, updateUser }),
    [user, family, loading, login, register, logout, refreshFamily, setMembership, signIn, updateUser]
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
