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
const RULES_SEEN = 'wl.badges.rules';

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

/** What /me/badges sends. */
export interface BadgeList {
  badges: Badge[];
  sections?: { id: string; name: string }[];
  /** Which version of the rules these were worked out with. */
  rules?: number;
}

const rulesChanged = ({ rules }: BadgeList) => rules !== undefined && localStorage.getItem(RULES_SEEN) !== String(rules);

/** Remembers these counts as seen; returns the badges earned since last time (true: for the first
    time). After a change of rules, what your past games have earned under the new ones isn't news. */
export function markSeen(list: BadgeList): Map<string, boolean> {
  const { badges } = list;
  const earned = badges.filter((b) => b.count > 0);
  const seen = readSeen();
  // The first time on this phone, only badges first earned in the last few minutes count as news.
  const caughtUp = !!seen && rulesChanged(list);
  const fresh = caughtUp ? [] : earned.filter((b) => (seen ? b.count > (seen[b.id] ?? 0) : b.earnedAt! > Date.now() - 10 * 60_000));
  try {
    if (list.rules !== undefined) localStorage.setItem(RULES_SEEN, String(list.rules));
    localStorage.setItem(SEEN, JSON.stringify(Object.fromEntries(earned.map((b) => [b.id, b.count]))));
  } catch {
    // not saved: they may be announced again
  }
  return new Map(fresh.map((b) => [b.id, !seen?.[b.id]]));
}

/** After resetting achievements: every one is news again. */
export function forgetSeen() {
  try {
    localStorage.setItem(SEEN, '{}');
  } catch {
    // not saved: some may not be announced
  }
}

/** When the app opens: if the rules have changed, catches up before a game can get the credit. */
export async function catchUpBadges(): Promise<void> {
  const list = await get<BadgeList>('/me/badges').catch(() => null);
  if (list && readSeen() && rulesChanged(list)) markSeen(list);
}

/** Badges earned for the first time since this phone last looked. Ones earned again only count up
    on the Achievements page: a good game repeats a dozen, and that isn't news. */
async function fetchNew(): Promise<Badge[]> {
  const list = await get<BadgeList>('/me/badges');
  const fresh = markSeen(list);
  return list.badges.filter((b) => fresh.get(b.id));
}

/** Call after something that might earn a badge away from a results page (finishing a match). The
    news waits a moment so it doesn't cover the message about the action itself. */
export function useBadgeCheck() {
  const toast = useToast();
  return useCallback(
    (delayMs = 1800) => {
      setTimeout(() => {
        fetchNew()
          .then((fresh) => {
            if (fresh.length) toast(`Achievement${fresh.length > 1 ? 's' : ''}: ${fresh.slice(0, 2).map((b) => b.name).join(', ')}${fresh.length > 2 ? ` and ${fresh.length - 2} more` : ''}`);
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

/** Shown on a results page: what that game just earned. `after` is
    something to wait for first (sending the board in). */
export function NewBadges({ after }: { after?: Promise<unknown> }) {
  const [fresh, setFresh] = useState<Badge[]>([]);
  useEffect(() => {
    let gone = false;
    Promise.resolve(after)
      .then(() => (gone ? [] : fetchNew()))
      .then((f) => !gone && setFresh([...f].sort((a, b) => Number(!!b.unlocks.theme) - Number(!!a.unlocks.theme))))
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
            <div className="new-badge-kicker">{b.unlocks.theme ? 'New theme unlocked' : 'New achievement'}</div>
            <div className="new-badge-name">{b.name}</div>
            <div className="new-badge-desc">{b.description}</div>
            <Unlocked badge={b} />
          </div>
        </div>
      ))}
      {more > 0 && <div className="new-badge-more">and {more} more</div>}
    </Link>
  );
}
