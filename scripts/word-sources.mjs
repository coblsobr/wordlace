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
//  - Only slurs, brand names and a few interjections are removed
//    (server/data/blocklist.txt). Swear words and rude words all count.
//  - server/data/extra-words.txt adds words the source is missing (like SELFIE).
//
// Rude words (rudeWords() below) still matter in two places: they're never allowed in
// usernames, and they never count as "everyday" when picking boards. They're the words on
// the "List of Dirty, Naughty, Obscene and Otherwise Bad Words" (npm "naughty-words"),
// their forms, and server/data/rude-words.txt.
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

  // The game list. Lines look like "abaci$": the word, then markers.
  const game = [];
  for (const line of fs.readFileSync(path.join(dataDir, 'source', '12dicts-3of6game.txt'), 'utf8').split('\n')) {
    const m = /^([a-z]+)([$!&+^]*)$/.exec(line.trim());
    if (!m || m[2].includes('!') || m[2].includes('&')) continue;
    if (playable(m[1])) game.push(m[1]);
  }

  const all = new Set(game);
  for (const w of extra) if (playable(w)) all.add(w);
  for (const w of block) all.delete(w);
  return [...all].sort();
}

/** The rude words among the candidates: swears, insults, crude slang and sexual words. */
export function rudeWords() {
  const naughty = new Set(
    JSON.parse(fs.readFileSync(mod('naughty-words', 'en.json'), 'utf8'))
      .map((w) => String(w).toLowerCase())
      .filter((w) => /^[a-z]+$/.test(w)),
  );
  // Forms like "fuckers" count as rude unless the Letterpress list (npm "word-list", which
  // leaves rude words out) has them, so "butter", "spicy" and "cocky" aren't caught.
  const clean = new Set(fs.readFileSync(mod('word-list', 'words.txt'), 'utf8').split('\n'));
  const SUFFIXES = ['s', 'es', 'ed', 'd', 'ing', 'er', 'ers', 'y', 'ier', 'iest', 'iness'];
  const formOfNaughty = (w) => SUFFIXES.some((s) => w.endsWith(s) && naughty.has(w.slice(0, -s.length)));
  // Harmless words the naughty list catches (escort, snatch) are in extra-words.txt.
  const harmless = new Set(readList(path.join(dataDir, 'extra-words.txt')));
  const listed = new Set(readList(path.join(dataDir, 'rude-words.txt')));
  return new Set(
    candidateWords().filter((w) => !harmless.has(w) && (listed.has(w) || naughty.has(w) || (!clean.has(w) && formOfNaughty(w)))),
  );
}
