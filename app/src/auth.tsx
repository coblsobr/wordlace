import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { AuthResponse, UserSummary } from '../../shared/api';
import { get, getToken, post, setToken, setUnauthorizedHandler } from './api';

interface AuthState {
  user: UserSummary | null;
  ready: boolean;
  login: (username: string, password: string) => Promise<void>;
  signup: (username: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);
const USER_KEY = 'wl.user';

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<UserSummary | null>(() => {
    try {
      return getToken() ? JSON.parse(localStorage.getItem(USER_KEY) ?? 'null') : null;
    } catch {
      return null;
    }
  });
  const [ready, setReady] = useState(!getToken() || !!user);

  const apply = useCallback((r: AuthResponse | null) => {
    setToken(r?.token ?? null);
    setUser(r?.user ?? null);
    if (r) localStorage.setItem(USER_KEY, JSON.stringify(r.user));
    else localStorage.removeItem(USER_KEY);
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(() => apply(null));
    if (!getToken()) return;
    get<{ user: UserSummary }>('/auth/me')
      .then((r) => {
        setUser(r.user);
        localStorage.setItem(USER_KEY, JSON.stringify(r.user));
      })
      .catch(() => {
        // Offline: keep the cached user. A 401 clears it via the handler.
      })
      .finally(() => setReady(true));
  }, [apply]);

  const value = useMemo<AuthState>(
    () => ({
      user,
      ready,
      login: async (username, password) => apply(await post<AuthResponse>('/auth/login', { username, password })),
      signup: async (username, password) => apply(await post<AuthResponse>('/auth/signup', { username, password })),
      logout: async () => {
        await post('/auth/logout').catch(() => {});
        apply(null);
      },
    }),
    [user, ready, apply],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const v = useContext(AuthContext);
  if (!v) throw new Error('useAuth outside AuthProvider');
  return v;
}

export function useMe(): UserSummary {
  const { user } = useAuth();
  if (!user) throw new Error('Not logged in');
  return user;
}
