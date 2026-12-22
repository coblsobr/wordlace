// Achievements (worked out by the server from your games, and counted each time; the code calls
// them badges, from before they unlocked parts of your player card). This
// phone remembers the counts it has shown, so each new one is announced once.
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router';
import type { Badge } from '../../shared/api';
import { get } from './api';
import { useMe } from './auth';
import { Background, Emblem } from './cards/art';
import { useToast } from './components/ui';
import { THEMES } from './theme';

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

/** Remembers these counts as seen; returns the badges earned since last time (true: for the first time). */
export function markSeen(badges: Badge[]): Map<string, boolean> {
  const earned = badges.filter((b) => b.count > 0);
  const seen = readSeen();
  // The first time on this phone, only badges first earned in the last few minutes count as news.
  const fresh = earned.filter((b) => (seen ? b.count > (seen[b.id] ?? 0) : b.earnedAt! > Date.now() - 10 * 60_000));
  try {
    localStorage.setItem(SEEN, JSON.stringify(Object.fromEntries(earned.map((b) => [b.id, b.count]))));
  } catch {
    // not saved: they may be announced again
  }
  return new Map(fresh.map((b) => [b.id, !seen?.[b.id]]));
}

async function fetchNew(): Promise<(Badge & { first: boolean })[]> {
  const { badges } = await get<{ badges: Badge[] }>('/me/badges');
  const fresh = markSeen(badges);
  return badges.filter((b) => fresh.has(b.id)).map((b) => ({ ...b, first: fresh.get(b.id)! }));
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
            if (fresh.length) toast(`Achievement${fresh.length > 1 ? 's' : ''}: ${fresh.slice(0, 2).map(named).join(', ')}${fresh.length > 2 ? ` and ${fresh.length - 2} more` : ''}`);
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

/** Title fonts that run small, so their names need a bigger size (px) to read as easily as the rest. */
const CHIP_SIZE: Record<string, number> = { terminal: 18, manuscript: 16.5, chalk: 16, haunted: 16, comic: 16, silent: 14.5, diner: 16, circus: 15, deco: 14, steampunk: 14, pocket: 10.5 };

/** A theme's name in its own colours and title font. */
export function ThemeChip({ id }: { id: string }) {
  const t = THEMES.find((x) => x.id === id);
  if (!t) return null;
  return (
    <span className="ach-theme" style={{ background: t.bg, color: t.fg, fontFamily: t.font, fontSize: CHIP_SIZE[id] }}>
      {t.name} theme
    </span>
  );
}

/** What a first-time achievement unlocked: a theme, the title for your card, any emblem and background. */
function Unlocked({ badge }: { badge: Badge }) {
  const me = useMe();
  const { title, emblem, style, theme } = badge.unlocks;
  return (
    <div className="new-unlock">
      {theme && <ThemeChip id={theme} />}
      <span className="ach-title">{title}</span>
      {emblem && (
        <span className="ach-emblem">
          <Emblem id={emblem} user={me} />
        </span>
      )}
      {style && (
        <span className="ach-style">
          <Background id={style} still />
        </span>
      )}
    </div>
  );
}

/** New themes first, then other first-time ones, then ones earned again. */
const rank = (b: Badge & { first: boolean }) => (b.first ? (b.unlocks.theme ? 2 : 1) : 0);

/** Shown on a results page: what that game just earned. `after` is
    something to wait for first (sending the board in). */
export function NewBadges({ after }: { after?: Promise<unknown> }) {
  const [fresh, setFresh] = useState<(Badge & { first: boolean })[]>([]);
  useEffect(() => {
    let gone = false;
    Promise.resolve(after)
      .then(() => (gone ? [] : fetchNew()))
      .then((f) => !gone && setFresh([...f].sort((a, b) => rank(b) - rank(a))))
      .catch(() => {});
    return () => {
      gone = true;
    };
  }, [after]);
  if (!fresh.length) return null;
  const more = fresh.length - 4;
  return (
    <Link to="/achievements" className="card new-badges">
      {fresh.slice(0, 4).map((b) => (
        <div key={b.id} className="new-badge">
          <Medal badge={b} />
          <div className="grow">
            <div className="new-badge-kicker">{!b.first ? `Earned again ×${b.count}` : b.unlocks.theme ? 'New theme unlocked' : 'New achievement'}</div>
            <div className="new-badge-name">{b.name}</div>
            <div className="new-badge-desc">{b.description}</div>
            {b.first && <Unlocked badge={b} />}
          </div>
        </div>
      ))}
      {more > 0 && <div className="new-badge-more">and {more} more</div>}
    </Link>
  );
}
