// Stats over every timed board a player has finished: daily boards, private match rounds and
// random boards. All time, the last 10, and the last one. Boards with no timer aren't counted
// (they'd hold every record), nor are ones where no word was found (usually opened by mistake).
import type { GameRef, RangeStats, StatRecords } from '../../shared/api.ts';
import { DAILY_SECONDS, totalScore, wordScore } from '../../shared/game.ts';
import { mostWithin, type PlayedBoard } from './achievements.ts';
import type { Ctx } from './context.ts';

interface Game {
  ref: GameRef;
  /** Seconds played. */
  played: number;
  words: number;
  total: number;
  score: number;
  best: string | null;
  tries: number | null;
  minute: number | null;
}

/** The word worth the most points; the longest of those, then the first found. */
const bestWord = (words: string[]) => words.reduce<string | null>((b, w) => (b && b.length >= w.length ? b : w), null);

const secondsPlayed = (from: number, to: number, timer: number) => Math.min(timer, Math.max(0, (to - from) / 1000));

/** Saves the line for one timed random board (once, however often it's sent). */
export function saveRandomGame(ctx: Ctx, userId: number, id: string, at: number, played: number, b: PlayedBoard) {
  ctx.db.run(
    `INSERT OR IGNORE INTO random_games (user_id, id, at, played, words, total, score, best, tries, minute) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    userId, id, at, played, b.found.length, b.all.length, totalScore(b.found), bestWord(b.found), b.times ? b.tries.length : null, (b.times && mostWithin(b, 60)) || null,
  );
}

/** Every counted game, oldest first. */
function games(ctx: Ctx, userId: number): Game[] {
  type Row = { id: string | number; words: string; tries: string; times: string | null; started_at: number; finished_at: number; total: number; seconds: number };
  const line = (kind: GameRef['kind']) => (r: Row): Game => {
    const found: string[] = JSON.parse(r.words);
    const times = r.times ? JSON.parse(r.times) : null;
    return {
      ref: { kind, id: String(r.id), at: r.finished_at },
      played: secondsPlayed(r.started_at, r.finished_at, r.seconds),
      words: found.length, total: r.total, score: totalScore(found), best: bestWord(found),
      tries: times ? (JSON.parse(r.tries) as string[]).length : null,
      minute: (times && mostWithin({ found, times }, 60)) || null,
    };
  };
  const daily = ctx.db.all<Row>(
    `SELECT p.day AS id, p.words, p.tries, p.times, p.started_at, p.finished_at, json_array_length(b.words) AS total, ${DAILY_SECONDS} AS seconds
       FROM daily_plays p JOIN daily_boards b ON b.day = p.day WHERE p.user_id = ? AND p.finished_at IS NOT NULL`,
    userId,
  );
  const rounds = ctx.db.all<Row>(
    `SELECT r.id, p.words, p.tries, p.times, p.started_at, p.finished_at, json_array_length(r.words) AS total, m.round_seconds AS seconds
       FROM round_plays p JOIN rounds r ON r.id = p.round_id JOIN matches m ON m.id = r.match_id
      WHERE p.user_id = ? AND p.started_at IS NOT NULL AND p.finished_at IS NOT NULL`,
    userId,
  );
  const random = ctx.db.all<Omit<Game, 'ref'> & { id: string; at: number }>('SELECT * FROM random_games WHERE user_id = ?', userId);
  return [...daily.map(line('daily')), ...rounds.map(line('match')), ...random.map((g) => ({ ...g, ref: { kind: 'random' as const, id: g.id, at: g.at } }))]
    .filter((g) => g.words > 0)
    .sort((a, b) => a.ref.at - b.ref.at);
}

const tenth = (n: number) => Math.round(n * 10) / 10;

function rangeStats(list: Game[]): RangeStats | null {
  if (!list.length) return null;
  /** The best (the first time it was reached) and the average, over the games it's known for. */
  const stat = (of: (g: Game) => number | null) => {
    const known = list.flatMap((g) => {
      const value = of(g);
      return value === null ? [] : [{ value, game: g.ref }];
    });
    if (!known.length) return null;
    const best = known.reduce((b, k) => (k.value > b.value ? k : b));
    return { best: tenth(best.value), average: tenth(known.reduce((n, k) => n + k.value, 0) / known.length), game: best.game };
  };
  const word = list.filter((g) => g.best).reduce<Game | null>((b, g) => (b && b.best!.length >= g.best!.length ? b : g), null);
  const tried = list.filter((g) => g.tries !== null);
  const right = tried.reduce((n, g) => n + g.words, 0);
  return {
    games: list.length,
    totalWords: list.reduce((n, g) => n + g.words, 0),
    minutes: Math.round(list.reduce((n, g) => n + g.played, 0) / 60),
    score: stat((g) => g.score)!,
    words: stat((g) => g.words)!,
    share: stat((g) => (g.total ? (g.words / g.total) * 100 : 0))!,
    // Over at least a minute, so a board ended after one quick word isn't 30 a minute.
    wpm: stat((g) => g.words / Math.max(1, g.played / 60))!,
    minute: stat((g) => g.minute),
    accuracy: tried.length ? Math.round((right / (right + tried.reduce((n, g) => n + g.tries!, 0))) * 100) : null,
    word: word ? { word: word.best!, points: wordScore(word.best!), game: word.ref } : null,
    last: list[list.length - 1].ref,
  };
}

export function recordsFor(ctx: Ctx, userId: number): StatRecords {
  const all = games(ctx, userId);
  return { all: rangeStats(all), last10: rangeStats(all.slice(-10)), last: rangeStats(all.slice(-1)) };
}
