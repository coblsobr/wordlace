// Badges (worked out by the server from your saved games). This phone remembers which
// earned badges you've already seen, so new ones can be announced once.
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router';
import type { Badge } from '../../shared/api';
import { get } from './api';
import { useToast } from './components/ui';

const SEEN = 'wl.badges.seen';

function readSeen(): Set<string> | null {
  try {
    const raw = localStorage.getItem(SEEN);
    return raw ? new Set(JSON.parse(raw) as string[]) : null;
  } catch {
    return null;
  }
}

/** Remembers these badges as seen; returns the ones that weren't before. */
export function markSeen(badges: Badge[]): Set<string> {
  const earned = badges.filter((b) => b.earnedAt);
  const seen = readSeen();
  // The first time on this phone, only badges from the last few minutes count as new.
  const fresh = earned.filter((b) => (seen ? !seen.has(b.id) : b.earnedAt! > Date.now() - 10 * 60_000));
  try {
    localStorage.setItem(SEEN, JSON.stringify(earned.map((b) => b.id)));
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

/** Call after something that might earn a badge (adding a friend, starting a match). The
    news waits a moment so it doesn't cover the message about the action itself. */
export function useBadgeCheck() {
  const toast = useToast();
  return useCallback(
    (delayMs = 1800) => {
      setTimeout(() => {
        fetchNew()
          .then((fresh) => {
            if (fresh.length) toast(`New badge${fresh.length > 1 ? 's' : ''}: ${fresh.map((b) => b.name).join(', ')}`);
          })
          .catch(() => {});
      }, delayMs);
    },
    [toast],
  );
}

export function Medal({ badge }: { badge: Pick<Badge, 'mark' | 'earnedAt'> }) {
  return (
    <span className={`medal ${badge.earnedAt ? '' : 'locked'}`} aria-hidden>
      {badge.mark}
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
            <div className="new-badge-kicker">New badge</div>
            <div className="new-badge-name">{b.name}</div>
            <div className="new-badge-desc">{b.description}</div>
          </div>
        </div>
      ))}
      {more > 0 && <div className="new-badge-more">and {more} more on your Me page</div>}
    </Link>
  );
}

/** The Me page's badge collection. */
export function BadgeGrid({ badges, fresh }: { badges: Badge[]; fresh: Set<string> }) {
  const earned = badges.filter((b) => b.earnedAt).length;
  return (
    <section className="card">
      <h3 className="card-title">
        Badges <span className="muted">{earned} of {badges.length}</span>
      </h3>
      <div className="medal-grid">
        {badges.map((b) => (
          <div key={b.id} className={`medal-item ${b.earnedAt ? 'earned' : 'locked'}`}>
            <Medal badge={b} />
            {fresh.has(b.id) && <span className="medal-new">New</span>}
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
