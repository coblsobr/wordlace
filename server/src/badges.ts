// Badges: little goals to aim for, shown on the Me page. They're worked out from the games
// already saved (daily boards and private matches), whenever someone asks for them, and
// stored once earned so a badge is never taken away (e.g. if someone else later finds
// your "only you" word).
import type { Badge } from '../../shared/api.ts';
import { addDays } from '../../shared/game.ts';
import type { Ctx } from './context.ts';

interface Facts {
  games: number;
  bestStreak: number;
  bestScore: number;
  /** Every finished board: the words you found and all the words it had. */
  boards: { found: string[]; all: string[] }[];
  onlyYou: boolean;
  friends: number;
  hosted: boolean;
  wins: number;
}

type Def = Omit<Badge, 'earnedAt' | 'progress'> & {
  earned: (f: Facts) => boolean;
  progress?: (f: Facts) => { have: number; need: number };
};

const share = (b: { found: string[]; all: string[] }) => (b.all.length ? b.found.length / b.all.length : 0);
const counted = (need: number, have: (f: Facts) => number): Pick<Def, 'earned' | 'progress'> => ({
  earned: (f) => have(f) >= need,
  progress: (f) => ({ have: Math.min(need, have(f)), need }),
});

/** In the order they're shown. */
export const BADGES: Def[] = [
  { id: 'first-board', mark: '1st', name: 'First hoard', description: 'Finish your first daily board.', earned: (f) => f.games >= 1 },
  { id: 'quarter', mark: '25%', name: 'Quarter hoard', description: 'Find a quarter of all the words on a board.', earned: (f) => f.boards.some((b) => share(b) >= 0.25) },
  { id: 'half', mark: '50%', name: 'Half hoard', description: 'Find half of all the words on a board.', earned: (f) => f.boards.some((b) => share(b) >= 0.5) },
  {
    id: 'threes',
    mark: 'ABC',
    name: 'Three-letter sweep',
    description: 'Find every 3-letter word on a board.',
    earned: (f) =>
      f.boards.some((b) => {
        const threes = b.all.filter((w) => w.length === 3);
        const mine = new Set(b.found);
        return threes.length >= 5 && threes.every((w) => mine.has(w));
      }),
  },
  { id: 'long', mark: '7+', name: 'Long word', description: 'Find a word with 7 or more letters.', earned: (f) => f.boards.some((b) => b.found.some((w) => w.length >= 7)) },
  { id: 'only-you', mark: 'Solo', name: 'Only you', description: 'Find a word nobody else found on a daily board.', earned: (f) => f.onlyYou },
  { id: 'big-haul', mark: '50+', name: 'Big haul', description: 'Score 50 points or more on a daily board.', earned: (f) => f.bestScore >= 50 },
  { id: 'week', mark: '7', name: 'Week streak', description: 'Play the daily board 7 days in a row.', ...counted(7, (f) => f.bestStreak) },
  { id: 'month', mark: '30', name: 'Month streak', description: 'Play the daily board 30 days in a row.', ...counted(30, (f) => f.bestStreak) },
  { id: 'regular', mark: '25', name: 'Regular', description: 'Finish 25 daily boards.', ...counted(25, (f) => f.games) },
  { id: 'friend', mark: '+1', name: 'Good company', description: 'Add your first friend.', earned: (f) => f.friends >= 1 },
  { id: 'host', mark: 'VS', name: 'Host', description: 'Start a private match.', earned: (f) => f.hosted },
  { id: 'first-win', mark: 'W', name: 'First win', description: 'Win your first private match game.', earned: (f) => f.wins >= 1 },
  { id: 'champion', mark: '5W', name: 'Champion', description: 'Win 5 private match games.', ...counted(5, (f) => f.wins) },
];

function facts(ctx: Ctx, userId: number): Facts {
  const plays = ctx.db.all<{ day: string; score: number; words: string; all_words: string; players: number }>(
    `SELECT p.day, p.score, p.words, b.words AS all_words, b.players
       FROM daily_plays p JOIN daily_boards b ON b.day = p.day
      WHERE p.user_id = ? AND p.finished_at IS NOT NULL ORDER BY p.day`,
    userId,
  );
  let bestStreak = 0;
  let run = 0;
  let prev: string | null = null;
  let bestScore = 0;
  let onlyYou = false;
  const boards: Facts['boards'] = [];
  for (const p of plays) {
    run = prev && addDays(prev, 1) === p.day ? run + 1 : 1;
    bestStreak = Math.max(bestStreak, run);
    prev = p.day;
    bestScore = Math.max(bestScore, p.score);
    boards.push({ found: JSON.parse(p.words), all: JSON.parse(p.all_words) });
    // A word only you found, on a board someone else finished too.
    if (!onlyYou && p.players >= 2) {
      onlyYou = !!ctx.db.one(
        'SELECT 1 FROM daily_word_counts WHERE day = ? AND n = 1 AND word IN (SELECT value FROM json_each(?)) LIMIT 1',
        p.day, p.words,
      );
    }
  }
  for (const r of ctx.db.all<{ words: string; all_words: string }>(
    `SELECT rp.words, r.words AS all_words FROM round_plays rp JOIN rounds r ON r.id = rp.round_id
      WHERE rp.user_id = ? AND rp.finished_at IS NOT NULL`,
    userId,
  )) {
    boards.push({ found: JSON.parse(r.words), all: JSON.parse(r.all_words) });
  }
  return {
    games: plays.length,
    bestStreak,
    bestScore,
    boards,
    onlyYou,
    friends: ctx.db.one<{ n: number }>(`SELECT COUNT(*) AS n FROM friendships WHERE status = 'accepted' AND (a = ? OR b = ?)`, userId, userId)!.n,
    hosted: !!ctx.db.one('SELECT 1 FROM game_groups WHERE owner_id = ? LIMIT 1', userId),
    wins: ctx.db.one<{ n: number }>(`SELECT COUNT(*) AS n FROM matches WHERE winner_id = ? AND status = 'finished'`, userId)!.n,
  };
}

/** Every badge, earned or not, saving any that were just earned. */
export function badgesFor(ctx: Ctx, userId: number): Badge[] {
  const earned = new Map(
    ctx.db.all<{ badge: string; earned_at: number }>('SELECT badge, earned_at FROM user_badges WHERE user_id = ?', userId)
      .map((r) => [r.badge, r.earned_at]),
  );
  const f = facts(ctx, userId);
  const now = ctx.now();
  return BADGES.map((d) => {
    let at = earned.get(d.id) ?? null;
    if (at === null && d.earned(f)) {
      at = now;
      ctx.db.run('INSERT OR IGNORE INTO user_badges (user_id, badge, earned_at) VALUES (?, ?, ?)', userId, d.id, now);
    }
    const badge: Badge = { id: d.id, name: d.name, description: d.description, mark: d.mark, earnedAt: at };
    if (d.progress && at === null) badge.progress = d.progress(f);
    return badge;
  });
}
