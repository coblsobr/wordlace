// Badges: little goals to aim for, shown on the Settings page, each counted every time you
// earn it. They're worked out from the games already saved (daily boards and private
// matches) whenever someone asks for them. What's stored is a high-water mark: a badge is
// never taken away or counted down (e.g. if someone else later finds your "only you" word).
import type { Badge } from '../../shared/api.ts';
import { addDays } from '../../shared/game.ts';
import type { Ctx } from './context.ts';

interface Facts {
  games: number;
  /** Lengths of each run of daily boards played on consecutive days. */
  runs: number[];
  /** Daily scores. */
  scores: number[];
  /** Every finished board (daily and private match): the words you found and all its words. */
  boards: { found: string[]; all: string[] }[];
  /** Daily boards where you found a word nobody else did. */
  onlyYouDays: number;
  friends: number;
  hosted: number;
  wins: number;
}

type Def = Pick<Badge, 'id' | 'name' | 'description' | 'mark'> & {
  /** How many times it's been earned. */
  count: (f: Facts) => number;
  /** While locked: how far along you are, for badges that take a while. */
  progress?: (f: Facts) => { have: number; need: number };
};

const share = (b: { found: string[]; all: string[] }) => (b.all.length ? b.found.length / b.all.length : 0);
const boardsWhere = (f: Facts, ok: (b: Facts['boards'][number]) => boolean) => f.boards.filter(ok).length;
const best = (runs: number[]) => Math.max(0, ...runs);

/** In the order they're shown. */
export const BADGES: Def[] = [
  { id: 'quarter', mark: '25%', name: 'Quarter hoard', description: 'Find a quarter of all the words on a board.', count: (f) => boardsWhere(f, (b) => share(b) >= 0.25) },
  { id: 'half', mark: '50%', name: 'Half hoard', description: 'Find half of all the words on a board.', count: (f) => boardsWhere(f, (b) => share(b) >= 0.5) },
  {
    id: 'threes',
    mark: 'ABC',
    name: 'Three-letter sweep',
    description: 'Find every 3-letter word on a board.',
    count: (f) =>
      boardsWhere(f, (b) => {
        const threes = b.all.filter((w) => w.length === 3);
        const mine = new Set(b.found);
        return threes.length >= 5 && threes.every((w) => mine.has(w));
      }),
  },
  { id: 'long', mark: '7+', name: 'Long word', description: 'Find a word with 7 or more letters.', count: (f) => boardsWhere(f, (b) => b.found.some((w) => w.length >= 7)) },
  { id: 'only-you', mark: 'Solo', name: 'Only you', description: 'Find a word nobody else found on a daily board.', count: (f) => f.onlyYouDays },
  { id: 'big-haul', mark: '50+', name: 'Big haul', description: 'Score 50 points or more on a daily board.', count: (f) => f.scores.filter((s) => s >= 50).length },
  {
    id: 'week',
    mark: '7',
    name: 'Week streak',
    description: 'Play the daily board 7 days in a row.',
    count: (f) => f.runs.reduce((n, r) => n + Math.floor(r / 7), 0),
    progress: (f) => ({ have: Math.min(7, best(f.runs)), need: 7 }),
  },
  {
    id: 'month',
    mark: '30',
    name: 'Month streak',
    description: 'Play the daily board 30 days in a row.',
    count: (f) => f.runs.reduce((n, r) => n + Math.floor(r / 30), 0),
    progress: (f) => ({ have: Math.min(30, best(f.runs)), need: 30 }),
  },
  {
    id: 'regular',
    mark: '25',
    name: 'Regular',
    description: 'Finish 25 daily boards.',
    count: (f) => Math.floor(f.games / 25),
    progress: (f) => ({ have: Math.min(25, f.games), need: 25 }),
  },
  { id: 'friend', mark: '+1', name: 'Good company', description: 'Add a friend.', count: (f) => f.friends },
  { id: 'host', mark: 'VS', name: 'Host', description: 'Start a private match.', count: (f) => f.hosted },
  { id: 'first-win', mark: 'W', name: 'Winner', description: 'Win a private match game.', count: (f) => f.wins },
  {
    id: 'champion',
    mark: '5W',
    name: 'Champion',
    description: 'Win 5 private match games.',
    count: (f) => Math.floor(f.wins / 5),
    progress: (f) => ({ have: Math.min(5, f.wins), need: 5 }),
  },
];

function facts(ctx: Ctx, userId: number): Facts {
  const plays = ctx.db.all<{ day: string; score: number; words: string; all_words: string }>(
    `SELECT p.day, p.score, p.words, b.words AS all_words
       FROM daily_plays p JOIN daily_boards b ON b.day = p.day
      WHERE p.user_id = ? AND p.finished_at IS NOT NULL ORDER BY p.day`,
    userId,
  );
  const runs: number[] = [];
  let prev: string | null = null;
  const boards: Facts['boards'] = [];
  for (const p of plays) {
    if (prev && addDays(prev, 1) === p.day) runs[runs.length - 1]++;
    else runs.push(1);
    prev = p.day;
    boards.push({ found: JSON.parse(p.words), all: JSON.parse(p.all_words) });
  }
  for (const r of ctx.db.all<{ words: string; all_words: string }>(
    `SELECT rp.words, r.words AS all_words FROM round_plays rp JOIN rounds r ON r.id = rp.round_id
      WHERE rp.user_id = ? AND rp.finished_at IS NOT NULL`,
    userId,
  )) {
    boards.push({ found: JSON.parse(r.words), all: JSON.parse(r.all_words) });
  }
  // A word only you found, on a board someone else finished too.
  const onlyYouDays = ctx.db.one<{ n: number }>(
    `SELECT COUNT(*) AS n FROM daily_plays p JOIN daily_boards b ON b.day = p.day
      WHERE p.user_id = ? AND p.finished_at IS NOT NULL AND b.players >= 2
        AND EXISTS (SELECT 1 FROM json_each(p.words) j
                      JOIN daily_word_counts c ON c.day = p.day AND c.word = j.value AND c.n = 1)`,
    userId,
  )!.n;
  return {
    games: plays.length,
    runs,
    scores: plays.map((p) => p.score),
    boards,
    onlyYouDays,
    friends: ctx.db.one<{ n: number }>(`SELECT COUNT(*) AS n FROM friendships WHERE status = 'accepted' AND (a = ? OR b = ?)`, userId, userId)!.n,
    hosted: ctx.db.one<{ n: number }>('SELECT COUNT(*) AS n FROM game_groups WHERE owner_id = ?', userId)!.n,
    wins: ctx.db.one<{ n: number }>(`SELECT COUNT(*) AS n FROM matches WHERE winner_id = ? AND status = 'finished'`, userId)!.n,
  };
}

/** Every badge, earned or not, with how many times; saves any new or higher counts. */
export function badgesFor(ctx: Ctx, userId: number): Badge[] {
  const stored = new Map(
    ctx.db.all<{ badge: string; earned_at: number; count: number }>('SELECT badge, earned_at, count FROM user_badges WHERE user_id = ?', userId)
      .map((r) => [r.badge, r]),
  );
  const f = facts(ctx, userId);
  const now = ctx.now();
  return BADGES.map((d) => {
    const row = stored.get(d.id);
    const counted = d.count(f);
    let count = row?.count ?? 0;
    let at = row?.earned_at ?? null;
    if (counted > count) {
      if (row) ctx.db.run('UPDATE user_badges SET count = ? WHERE user_id = ? AND badge = ?', counted, userId, d.id);
      else ctx.db.run('INSERT OR IGNORE INTO user_badges (user_id, badge, earned_at, count) VALUES (?, ?, ?, ?)', userId, d.id, now, counted);
      count = counted;
      at ??= now;
    }
    const badge: Badge = { id: d.id, name: d.name, description: d.description, mark: d.mark, earnedAt: count > 0 ? at : null, count };
    if (d.progress && count === 0) badge.progress = d.progress(f);
    return badge;
  });
}
