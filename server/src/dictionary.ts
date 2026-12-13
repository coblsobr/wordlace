import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { minWordLength, neighbors, wordScore } from '../../shared/game.ts';

/** Word list with fast "is this the start of a word?" checks for the solver. */
export class Dictionary {
  readonly words: string[];
  private set: Set<string>;
  private commonSet: Set<string>;

  constructor(words: string[], common: string[] = []) {
    this.words = [...new Set(words)].sort();
    this.set = new Set(this.words);
    this.commonSet = new Set(common.filter((w) => this.set.has(w)));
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

function findDataDir(): string {
  const here = path.dirname(fileURLToPath(import.meta.url));
  const candidates = [
    process.env.WORDLACE_DATA_DIR,
    path.join(here, 'data'), // bundled: dist/data
    path.join(here, '..', 'data'), // dev: server/src -> server/data
    path.resolve('server', 'data'),
  ].filter(Boolean) as string[];
  for (const dir of candidates) if (fs.existsSync(path.join(dir, 'words.txt'))) return dir;
  throw new Error('Could not find words.txt. Run `npm run dict` first.');
}

let loaded: Dictionary | null = null;

export function loadDictionary(): Dictionary {
  if (loaded) return loaded;
  const dir = findDataDir();
  const read = (f: string) =>
    fs.existsSync(path.join(dir, f))
      ? fs.readFileSync(path.join(dir, f), 'utf8').split('\n').map((s) => s.trim()).filter(Boolean)
      : [];
  loaded = new Dictionary(read('words.txt'), read('common.txt'));
  return loaded;
}

export function maxScoreOf(words: string[]): number {
  return words.reduce((s, w) => s + wordScore(w), 0);
}
