import { cyrb53, seededRandom } from '../../shared/game.ts';
import type { Dictionary } from './dictionary.ts';

// Relative letter weights, roughly following how often letters show up in
// English words, nudged so boards feel lively.
const LETTER_WEIGHTS: Record<string, number> = {
  e: 11, a: 8.5, i: 7.5, o: 7, t: 7.5, n: 6.5, s: 7, r: 7, l: 5, h: 3.5,
  d: 4, c: 3.5, u: 3.5, m: 3, p: 2.8, g: 2.5, b: 2, f: 1.8, y: 1.8, w: 1.6,
  k: 1.1, v: 1, x: 0.35, j: 0.25, qu: 0.4, z: 0.3,
};
const VOWELS = new Set(['a', 'e', 'i', 'o', 'u']);
const RARE = new Set(['k', 'v', 'x', 'j', 'qu', 'z', 'w', 'y']);

const LETTERS = Object.keys(LETTER_WEIGHTS);
const TOTAL_WEIGHT = LETTERS.reduce((s, l) => s + LETTER_WEIGHTS[l], 0);

interface Rules {
  minVowels: number;
  maxVowels: number;
  maxRare: number;
  maxSame: number;
  minWords: number;
  maxWords: number;
  minCommon: number;
}

function rulesFor(size: number): Rules {
  const n = size * size;
  if (size <= 4) {
    return { minVowels: 5, maxVowels: 7, maxRare: 2, maxSame: 2, minWords: 90, maxWords: 450, minCommon: 35 };
  }
  return {
    minVowels: Math.round(n * 0.32), maxVowels: Math.round(n * 0.44), maxRare: 3, maxSame: 3,
    minWords: 140, maxWords: 900, minCommon: 50,
  };
}

function pick(rand: () => number): string {
  let r = rand() * TOTAL_WEIGHT;
  for (const l of LETTERS) {
    r -= LETTER_WEIGHTS[l];
    if (r < 0) return l;
  }
  return 'e';
}

function sampleTiles(size: number, rand: () => number, rules: Rules): string[] {
  const n = size * size;
  for (;;) {
    const tiles: string[] = [];
    const counts = new Map<string, number>();
    let rare = 0;
    while (tiles.length < n) {
      const l = pick(rand);
      const c = counts.get(l) ?? 0;
      if (c >= rules.maxSame) continue;
      if (RARE.has(l)) {
        if (rare >= rules.maxRare || c >= 1) continue;
        rare++;
      }
      counts.set(l, c + 1);
      tiles.push(l);
    }
    const vowels = tiles.filter((t) => VOWELS.has(t)).length;
    if (vowels >= rules.minVowels && vowels <= rules.maxVowels) return tiles;
  }
}

export interface GeneratedBoard {
  size: number;
  tiles: string[];
  words: string[];
}

/**
 * Makes a board from a seed string. The same seed always gives the same board
 * (as long as the word list and these rules don't change, which is why boards
 * are saved to the database once made).
 */
export function generateBoard(seed: string, size: number, dict: Dictionary): GeneratedBoard {
  const rules = rulesFor(size);
  let best: GeneratedBoard | null = null;
  let bestCommon = -1;
  for (let attempt = 0; attempt < 400; attempt++) {
    const rand = seededRandom(cyrb53(`${seed}#${size}#${attempt}`));
    const tiles = sampleTiles(size, rand, rules);
    const words = dict.solve(tiles, size);
    const common = words.filter((w) => dict.isCommon(w)).length;
    const board = { size, tiles: tiles.map((t) => t.toUpperCase()), words };
    if (words.length >= rules.minWords && words.length <= rules.maxWords && common >= rules.minCommon) return board;
    if (words.length <= rules.maxWords && common > bestCommon) {
      best = board;
      bestCommon = common;
    }
  }
  return best!;
}
