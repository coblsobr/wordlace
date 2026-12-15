import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { AuthResponse, MeResponse, UserSummary } from '../../shared/api';
import { get, getToken, post, setToken, setUnauthorizedHandler } from './api';

// No passwords: picking a username gives this phone a token that is the
// account. A transfer code (Me page) moves it to another phone.

interface AuthState {
  user: UserSummary | null;
  ready: boolean;
  hasTransferCode: boolean;
  register: (username: string) => Promise<void>;
  recover: (code: string) => Promise<void>;
  rename: (username: string) => Promise<void>;
  makeTransferCode: () => Promise<string>;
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
  const [hasTransferCode, setHasTransferCode] = useState(false);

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
        setHasTransferCode(r.hasTransferCode);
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
      hasTransferCode,
      register: async (username) => apply(await post<AuthResponse>('/auth/register', { username })),
      recover: async (code) => {
        apply(await post<AuthResponse>('/auth/recover', { code }));
        setHasTransferCode(true);
      },
      rename: async (username) => keepUser((await post<{ user: UserSummary }>('/auth/username', { username })).user),
      makeTransferCode: async () => {
        const { code } = await post<{ code: string }>('/auth/transfer-code');
        setHasTransferCode(true);
        return code;
      },
      logout: async () => {
        await post('/auth/logout').catch(() => {});
        apply(null);
      },
    }),
    [user, ready, hasTransferCode, apply, keepUser],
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
