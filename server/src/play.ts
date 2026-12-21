import type { PlaySession } from '../../shared/api.ts';
import { cyrb53, findPath, hashWord, minWordLength, totalScore } from '../../shared/game.ts';

/** A board as stored in the database (daily_boards or rounds). */
export interface StoredBoard {
  size: number;
  tiles: string[];
  words: string[];
  maxScore: number;
}

const wordSetCache = new Map<string, Set<string>>();

export function boardWordSet(key: string, board: StoredBoard): Set<string> {
  let s = wordSetCache.get(key);
  if (!s) {
    s = new Set(board.words);
    if (wordSetCache.size > 500) wordSetCache.clear();
    wordSetCache.set(key, s);
  }
  return s;
}

/** Keeps only valid, unique words from what the app sent, preserving order. */
export function cleanWords(sent: string[], valid: Set<string>, already: string[] = []): string[] {
  const out = [...already];
  const seen = new Set(already);
  for (const w of sent) {
    if (valid.has(w) && !seen.has(w)) {
      seen.add(w);
      out.push(w);
    }
  }
  return out;
}

/** Non-words a player tried: traceable on the board, long enough, not real words; at most 60 kept. */
export function cleanTries(sent: string[], board: StoredBoard, already: string[]): string[] {
  const valid = new Set(board.words);
  const min = minWordLength(board.size);
  const out = [...already];
  const seen = new Set(already);
  for (const w of sent) {
    if (out.length >= 60) break;
    if (seen.has(w) || valid.has(w) || w.length < min || w.length > 16 || !findPath(board.tiles, board.size, w)) continue;
    seen.add(w);
    out.push(w);
  }
  return out;
}

/** Seconds into the game for each word and try, merged with what was saved before; null if never sent. */
export function cleanTimes(
  sent: Record<string, unknown> | null,
  already: Record<string, number> | null,
  words: string[],
  seconds: number,
): Record<string, number> | null {
  if (!sent) return already;
  const out: Record<string, number> = {};
  for (const w of words) {
    const t = already?.[w] ?? Number(sent[w] ?? NaN);
    if (Number.isFinite(t) && t >= 0 && t <= seconds + 5) out[w] = Math.round(t * 10) / 10;
  }
  return out;
}

/** cleanTimes for a database row's `times` column. */
export function timesJson(sent: Record<string, unknown> | null, saved: string | null, words: string[], seconds: number): string | null {
  const t = cleanTimes(sent, saved ? JSON.parse(saved) : null, words, seconds);
  return t && JSON.stringify(t);
}

export function scoreOf(words: string[]): number {
  return totalScore(words);
}

export function makeSession(opts: {
  key: string;
  secret: string;
  board: StoredBoard;
  seconds: number;
  startedAt: number;
  now: number;
  words: string[];
  finished: boolean;
}): PlaySession {
  const salt = cyrb53(`${opts.secret}|${opts.key}`).toString(36);
  return {
    board: { size: opts.board.size, tiles: opts.board.tiles },
    minLength: minWordLength(opts.board.size),
    seconds: opts.seconds,
    startedAt: opts.startedAt,
    serverNow: opts.now,
    salt,
    hashes: opts.board.words.map((w) => hashWord(salt, w)),
    totalWords: opts.board.words.length,
    maxScore: opts.board.maxScore,
    words: opts.words,
    finished: opts.finished,
  };
}

export function parseBoardRow(row: { size: number; tiles: string; words: string; max_score: number }): StoredBoard {
  return { size: row.size, tiles: JSON.parse(row.tiles), words: JSON.parse(row.words), maxScore: row.max_score };
}
