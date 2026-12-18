// Badges (worked out by the server from your saved games, and counted each time). This
// phone remembers the counts it has shown, so each new one is announced once.
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router';
import type { Badge } from '../../shared/api';
import { get } from './api';
import { useToast } from './components/ui';

const SEEN = 'wl.badges.seen';

/** What this phone last saw: how many times each badge had been earned. */
function readSeen(): Record<string, number> | null {
  try {
    const raw = localStorage.getItem(SEEN);
    if (!raw) return null;
    const v = JSON.parse(raw) as string[] | Record<string, number>;
    // (older versions kept a plain list of earned badges)
    return Array.isArray(v) ? Object.fromEntries(v.map((id) => [id, 1])) : v;
  } catch {
    return null;
  }
}

/** Remembers these counts as seen; returns the badges earned (again) since last time. */
export function markSeen(badges: Badge[]): Set<string> {
  const earned = badges.filter((b) => b.count > 0);
  const seen = readSeen();
  // The first time on this phone, only badges first earned in the last few minutes count as news.
  const fresh = earned.filter((b) => (seen ? b.count > (seen[b.id] ?? 0) : b.earnedAt! > Date.now() - 10 * 60_000));
  try {
    localStorage.setItem(SEEN, JSON.stringify(Object.fromEntries(earned.map((b) => [b.id, b.count]))));
  } catch {
    // not saved: they may be announced again
  }
  return new Set(fresh.map((b) => b.id));
}

async function fetchNew(): Promise<Badge[]> {
  const { badges } = await get<{ badges: Badge[] }>('/me/badges');
  const fresh = markSeen(badges);
  return badges.filter((b) => fresh.has(b.id));
}

/** "Quarter hoard", or "Quarter hoard ×3" once you've earned it more than once. */
const named = (b: Badge) => (b.count > 1 ? `${b.name} ×${b.count}` : b.name);

/** Call after something that might earn a badge (adding a friend, starting a match). The
    news waits a moment so it doesn't cover the message about the action itself. */
export function useBadgeCheck() {
  const toast = useToast();
  return useCallback(
    (delayMs = 1800) => {
      setTimeout(() => {
        fetchNew()
          .then((fresh) => {
            if (fresh.length) toast(`Badge${fresh.length > 1 ? 's' : ''}: ${fresh.map(named).join(', ')}`);
          })
          .catch(() => {});
      }, delayMs);
    },
    [toast],
  );
}

export function Medal({ badge }: { badge: Pick<Badge, 'mark' | 'count'> }) {
  return (
    <span className={`medal ${badge.count ? '' : 'locked'}`} aria-hidden>
      {badge.mark}
      {badge.count > 1 && <span className="medal-count">×{badge.count}</span>}
    </span>
  );
}

/** Shown on a results page: any badges that game just earned. */
export function NewBadges() {
  const [fresh, setFresh] = useState<Badge[]>([]);
  useEffect(() => {
    fetchNew().then(setFresh).catch(() => {});
  }, []);
  if (!fresh.length) return null;
  const more = fresh.length - 3;
  return (
    <Link to="/me" className="card new-badges">
      {fresh.slice(0, 3).map((b) => (
        <div key={b.id} className="new-badge">
          <Medal badge={b} />
          <div className="grow">
            <div className="new-badge-kicker">{b.count > 1 ? `Badge earned ×${b.count}` : 'New badge'}</div>
            <div className="new-badge-name">{b.name}</div>
            <div className="new-badge-desc">{b.description}</div>
          </div>
        </div>
      ))}
      {more > 0 && <div className="new-badge-more">and {more} more in Settings</div>}
    </Link>
  );
}

/** The Settings page's badge collection. */
export function BadgeGrid({ badges, fresh }: { badges: Badge[]; fresh: Set<string> }) {
  const earned = badges.filter((b) => b.count > 0).length;
  return (
    <section className="card">
      <h3 className="card-title">
        Badges <span className="muted">{earned} of {badges.length}</span>
      </h3>
      <div className="medal-grid">
        {badges.map((b) => (
          <div key={b.id} className={`medal-item ${b.count ? 'earned' : 'locked'}`}>
            <Medal badge={b} />
            {fresh.has(b.id) && <span className="medal-new">{b.count > 1 ? `+1` : 'New'}</span>}
            <span className="medal-name">{b.name}</span>
            <span className="medal-desc">{b.description}</span>
            {b.progress && b.progress.have > 0 && (
              <span className="medal-progress" title={`${b.progress.have} of ${b.progress.need}`}>
                <i style={{ width: `${(b.progress.have / b.progress.need) * 100}%` }} />
              </span>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}
