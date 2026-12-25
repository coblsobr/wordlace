// Tap a player anywhere in the app to see their whole card.
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router';
import type { PlayerProfile, UserSummary } from '../../../shared/api';
import { useAuth } from '../auth';
import { useApi } from '../hooks';
import { PlayerCard } from './PlayerCard';

const Show = createContext<(user: UserSummary) => void>(() => {});
export const useShowCard = () => useContext(Show);

function Sheet({ user, onClose }: { user: UserSummary; onClose: () => void }) {
  const { user: me } = useAuth();
  const res = useApi<PlayerProfile>(`/users/${user.id}/card`);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="overlay" onClick={onClose}>
      <div className="card-sheet" role="dialog" aria-label={`${user.username}'s card`} onClick={(e) => e.stopPropagation()}>
        <PlayerCard user={res.data?.user ?? user} stats={res.data?.stats ?? null} />
        <div className="card-sheet-actions">
          {me?.id === user.id && (
            <Link className="btn" to="/card">
              Edit my profile
            </Link>
          )}
          <button className="btn ghost" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </div>
  );
}

export function CardSheetProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<UserSummary | null>(null);
  const loc = useLocation();
  const close = useCallback(() => setUser(null), []);
  useEffect(close, [loc.pathname, close]);
  return (
    <Show.Provider value={setUser}>
      {children}
      {user && <Sheet user={user} onClose={close} />}
    </Show.Provider>
  );
}
