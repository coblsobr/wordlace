// The words the game could accept, before the last rule: a word stays only if it has a
// definition (scripts/build-dictionary.mjs applies that, using server/data/definitions.txt).
// Shared by build-dictionary.mjs and build-definitions.mjs, so the definitions are built for
// every candidate and the word list is then cut down to the ones that got one.
//
// Where the words come from:
//  - 12dicts "3of6game" (server/data/source/12dicts-3of6game.txt), a public
//    domain list by Alan Beale made for word games: words found in at least 3
//    of 6 learner's dictionaries, with no proper nouns, no abbreviations and no
//    obscure Scrabble-only words. We skip its brand-new words (marked "!") and
//    British-only spellings (marked "&").
//  - Swear words, slurs and sexual terms are removed using the
//    "List of Dirty, Naughty, Obscene and Otherwise Bad Words" (npm
//    "naughty-words"), the Letterpress game list (npm "word-list", which leaves
//    such words out) and server/data/blocklist.txt.
//  - server/data/real-words.txt lets real words those lists catch back onto the board
//    (ass, shit, penis, rape, balls, prick...): words that name real things or have an
//    everyday meaning, as opposed to harsh swears, insults and slurs. They stay out of
//    usernames (build-dictionary.mjs adds them to the name blocklist).
//  - server/data/extra-words.txt adds harmless words (like SELFIE) back in.
import fs from 'node:fs';
import path from 'node:path';

export const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
export const dataDir = path.join(root, 'server', 'data');
export const mod = (...p) => path.join(root, 'node_modules', ...p);

export const readList = (file) =>
  fs.existsSync(file)
    ? fs.readFileSync(file, 'utf8').split('\n').map((w) => w.trim().toLowerCase()).filter((w) => w && !w.startsWith('#'))
    : [];

// Playable: 3+ letters, only a-z, and every "q" followed by "u" (the board has
// one "Qu" tile rather than a bare Q).
const playable = (w) => /^[a-z]{3,16}$/.test(w) && !/q(?!u)/.test(w);

/** Every candidate word, sorted. */
export function candidateWords() {
  const block = new Set(readList(path.join(dataDir, 'blocklist.txt')));
  const extra = readList(path.join(dataDir, 'extra-words.txt'));
  const real = new Set(readList(path.join(dataDir, 'real-words.txt')));
  for (const w of real) if (block.has(w)) throw new Error(`"${w}" is in both real-words.txt and blocklist.txt`);

  // The game list. Lines look like "abaci$": the word, then markers.
  const game = [];
  for (const line of fs.readFileSync(path.join(dataDir, 'source', '12dicts-3of6game.txt'), 'utf8').split('\n')) {
    const m = /^([a-z]+)([$!&+^]*)$/.exec(line.trim());
    if (!m || m[2].includes('!') || m[2].includes('&')) continue;
    if (playable(m[1])) game.push(m[1]);
  }

  // Profanity filters.
  const naughty = new Set(
    JSON.parse(fs.readFileSync(mod('naughty-words', 'en.json'), 'utf8'))
      .map((w) => String(w).toLowerCase())
      .filter((w) => /^[a-z]+$/.test(w)),
  );
  const clean = new Set(fs.readFileSync(mod('word-list', 'words.txt'), 'utf8').split('\n'));
  const SUFFIXES = ['s', 'es', 'ed', 'd', 'ing', 'er', 'ers', 'y', 'ier', 'iest', 'iness'];
  const formOfNaughty = (w) => SUFFIXES.some((s) => w.endsWith(s) && naughty.has(w.slice(0, -s.length)));
  const isBad = (w) =>
    naughty.has(w) ||
    // Forms like "fucker" only count as bad if the (filtered) Letterpress list
    // also leaves them out, so "butter", "spicy" and "cocky" are safe.
    (!clean.has(w) && formOfNaughty(w));

  const all = new Set(game.filter((w) => real.has(w) || !isBad(w)));
  for (const w of extra) if (playable(w)) all.add(w);
  for (const w of block) all.delete(w);
  return [...all].sort();
}
