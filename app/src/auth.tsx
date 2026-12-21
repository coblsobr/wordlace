import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { AuthResponse, MeResponse, UserSummary } from '../../shared/api';
import { get, getToken, post, setToken, setUnauthorizedHandler } from './api';

// No accounts or passwords: picking a username gives this phone a token, and
// that token is the player.

interface AuthState {
  user: UserSummary | null;
  ready: boolean;
  register: (username: string) => Promise<void>;
  rename: (username: string) => Promise<void>;
  /** After changing your card: the new you. */
  keepUser: (user: UserSummary) => void;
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

  const keepUser = useCallback((u: UserSummary | null) => {
    setUser(u);
    if (u) localStorage.setItem(USER_KEY, JSON.stringify(u));
    else localStorage.removeItem(USER_KEY);
  }, []);

  const apply = useCallback(
    (r: AuthResponse | null) => {
      setToken(r?.token ?? null);
      keepUser(r?.user ?? null);
    },
    [keepUser],
  );

  useEffect(() => {
    setUnauthorizedHandler(() => apply(null));
    if (!getToken()) return;
    get<MeResponse>('/auth/me')
      .then((r) => {
        keepUser(r.user);
      })
      .catch(() => {
        // Offline: keep the cached user. A 401 clears it via the handler.
      })
      .finally(() => setReady(true));
  }, [apply, keepUser]);

  const value = useMemo<AuthState>(
    () => ({
      user,
      ready,
      register: async (username) => apply(await post<AuthResponse>('/auth/register', { username })),
      keepUser,
      rename: async (username) => keepUser((await post<{ user: UserSummary }>('/auth/username', { username })).user),
    }),
    [user, ready, apply, keepUser],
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
  if (!user) throw new Error('Not signed in');
  return user;
}
