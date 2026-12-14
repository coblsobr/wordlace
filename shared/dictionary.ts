import { minWordLength, neighbors, wordScore } from './game.ts';

/** Word list with fast "is this the start of a word?" checks for the solver. */
export class Dictionary {
  readonly words: string[];
  private set: Set<string>;
  private commonSet: Set<string>;

  /** Pass `sorted: true` when `words` is already sorted and unique (skips a slow sort on phones). */
  constructor(words: string[], common: Iterable<string> = [], opts: { sorted?: boolean } = {}) {
    this.words = opts.sorted ? words : [...new Set(words)].sort();
    this.set = new Set(this.words);
    this.commonSet = new Set();
    for (const w of common) if (this.set.has(w)) this.commonSet.add(w);
  }

  has(word: string): boolean {
    return this.set.has(word);
  }

  isCommon(word: string): boolean {
    return this.commonSet.has(word);
  }

  hasPrefix(prefix: string): boolean {
    const w = this.words;
    let lo = 0;
    let hi = w.length;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if (w[mid] < prefix) lo = mid + 1;
      else hi = mid;
    }
    return lo < w.length && w[lo].startsWith(prefix);
  }

  /** Every dictionary word that can be traced on the board, longest first. */
  solve(tiles: string[], size: number): string[] {
    const minLen = minWordLength(size);
    const lower = tiles.map((t) => t.toLowerCase());
    const found = new Set<string>();
    const used = new Array<boolean>(tiles.length).fill(false);

    const visit = (i: number, prefix: string) => {
      const word = prefix + lower[i];
      if (!this.hasPrefix(word)) return;
      used[i] = true;
      if (word.length >= minLen && this.set.has(word)) found.add(word);
      for (const n of neighbors(size, i)) if (!used[n]) visit(n, word);
      used[i] = false;
    };

    for (let i = 0; i < tiles.length; i++) visit(i, '');
    return [...found].sort((a, b) => b.length - a.length || a.localeCompare(b));
  }
}

export function maxScoreOf(words: string[]): number {
  return words.reduce((s, w) => s + wordScore(w), 0);
}
