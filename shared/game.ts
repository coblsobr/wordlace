// Game rules shared by the server and the app.
//
// A board is a square grid of tiles. Each tile holds one letter, except the
// "Qu" tile which counts as the two letters "qu". Words are traced through
// tiles that touch (including diagonally) and each tile is used at most once.

export const APP_NAME = 'Wordhoard';

/** Day number 1 is this date. Used for the "Wordhoard #123" label. */
export const EPOCH_DAY = '2026-12-01';

export const DAILY_SIZE = 4;
export const DAILY_SECONDS = 180;
export const MAX_GROUP_MEMBERS = 8;

export const GROUP_TARGETS = [25, 50, 75, 100] as const;
export const GROUP_SIZES = [4, 5] as const;
export const GROUP_SECONDS = [90, 120, 180] as const;

export function minWordLength(size: number): number {
  return size >= 5 ? 4 : 3;
}

/** Points for a word, by number of letters ("qu" counts as two). */
export function wordScore(word: string): number {
  const n = word.length;
  if (n < 3) return 0;
  if (n <= 4) return 1;
  if (n === 5) return 2;
  if (n === 6) return 3;
  if (n === 7) return 5;
  return 11;
}

export function totalScore(words: Iterable<string>): number {
  let s = 0;
  for (const w of words) s += wordScore(w);
  return s;
}

/** Tile text as shown to players ("A", "Qu"). */
export function tileLabel(tile: string): string {
  return tile.length > 1 ? tile[0].toUpperCase() + tile.slice(1).toLowerCase() : tile.toUpperCase();
}

export function neighbors(size: number, i: number): number[] {
  const r = Math.floor(i / size);
  const c = i % size;
  const out: number[] = [];
  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      if (!dr && !dc) continue;
      const rr = r + dr;
      const cc = c + dc;
      if (rr >= 0 && rr < size && cc >= 0 && cc < size) out.push(rr * size + cc);
    }
  }
  return out;
}

export function areAdjacent(size: number, a: number, b: number): boolean {
  if (a === b) return false;
  return Math.abs(Math.floor(a / size) - Math.floor(b / size)) <= 1 && Math.abs((a % size) - (b % size)) <= 1;
}

/** Lowercase letters only. */
export function normalizeWord(s: string): string {
  return s.toLowerCase().replace(/[^a-z]/g, '');
}

/** The word spelled by a path of tile indexes. */
export function pathWord(tiles: string[], path: number[]): string {
  return path.map((i) => tiles[i].toLowerCase()).join('');
}

/** Finds one way to trace `word` on the board, or null if it can't be traced. */
export function findPath(tiles: string[], size: number, word: string): number[] | null {
  const w = normalizeWord(word);
  if (!w) return null;
  const lower = tiles.map((t) => t.toLowerCase());
  const used = new Array<boolean>(tiles.length).fill(false);
  const path: number[] = [];

  const step = (i: number, pos: number): boolean => {
    const t = lower[i];
    if (!w.startsWith(t, pos)) return false;
    used[i] = true;
    path.push(i);
    const next = pos + t.length;
    if (next === w.length) return true;
    for (const n of neighbors(size, i)) {
      if (!used[n] && step(n, next)) return true;
    }
    used[i] = false;
    path.pop();
    return false;
  };

  for (let i = 0; i < tiles.length; i++) {
    if (step(i, 0)) return path;
  }
  return null;
}

// ---------------------------------------------------------------------------
// Hashing and seeded randomness

/** cyrb53: small, fast 53-bit string hash. */
export function cyrb53(str: string, seed = 0): number {
  let h1 = 0xdeadbeef ^ seed;
  let h2 = 0x41c6ce57 ^ seed;
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507);
  h1 ^= Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507);
  h2 ^= Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return 4294967296 * (2097151 & h2) + (h1 >>> 0);
}

/**
 * The app checks words instantly against salted hashes of the board's valid
 * words, so the answer list isn't sitting in plain text on the phone.
 */
export function hashWord(salt: string, word: string): string {
  return cyrb53(salt + ':' + word).toString(36);
}

/** mulberry32 PRNG: returns a function giving floats in [0, 1). */
export function seededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------------------------------------------------------------------------
// Dates. Days are "YYYY-MM-DD" strings in the player's local calendar.

export function isDayString(s: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s + 'T00:00:00Z'));
}

export function dayToUtcMs(day: string): number {
  return Date.parse(day + 'T00:00:00Z');
}

export function addDays(day: string, n: number): string {
  return new Date(dayToUtcMs(day) + n * 86400000).toISOString().slice(0, 10);
}

export function daysBetween(from: string, to: string): number {
  return Math.round((dayToUtcMs(to) - dayToUtcMs(from)) / 86400000);
}

export function dayNumber(day: string): number {
  return daysBetween(EPOCH_DAY, day) + 1;
}

export function localDay(d = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${dd}`;
}
