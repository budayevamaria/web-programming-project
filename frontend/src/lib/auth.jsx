import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { get, post, setUnauthorizedHandler, tokenStore } from './api';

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
        setUser(u);
        if (u.family) await refreshFamily();
      })
      .catch(() => tokenStore.clear())
      .finally(() => setLoading(false));
  }, [logout, refreshFamily]);

  const finishAuth = useCallback(
    async ({ token, user: u }, remember = true) => {
      tokenStore.set(token, remember);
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

  const value = useMemo(
    () => ({ user, family, loading, login, register, logout, refreshFamily, setMembership }),
    [user, family, loading, login, register, logout, refreshFamily, setMembership]
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
