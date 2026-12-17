// Builds the game's dictionary:
//   server/data/words.txt   every word the game accepts
//   server/data/common.txt  very everyday words, used to make sure each board
//                           has plenty of words anyone would spot
//   server/data/name-blocklist.txt  words a username may not contain (see server/src/names.ts)
// Run `npm run dict` after changing anything here or in server/data/.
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
//  - server/data/extra-words.txt adds harmless words (like SELFIE) back in.
import fs from 'node:fs';
import path from 'node:path';

/** SCOWL level (npm "wordlist-english") at or below which a word counts as "everyday" for building boards. */
const COMMON_LEVEL = 35;

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const dataDir = path.join(root, 'server', 'data');
const mod = (...p) => path.join(root, 'node_modules', ...p);

const readList = (file) =>
  fs.existsSync(file)
    ? fs.readFileSync(file, 'utf8').split('\n').map((w) => w.trim().toLowerCase()).filter((w) => w && !w.startsWith('#'))
    : [];

const block = new Set(readList(path.join(dataDir, 'blocklist.txt')));
const extra = readList(path.join(dataDir, 'extra-words.txt'));

// Playable: 3+ letters, only a-z, and every "q" followed by "u" (the board has
// one "Qu" tile rather than a bare Q).
const playable = (w) => /^[a-z]{3,16}$/.test(w) && !/q(?!u)/.test(w);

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

const all = new Set(game.filter((w) => !isBad(w)));
for (const w of extra) if (playable(w)) all.add(w);
for (const w of block) all.delete(w);

// Everyday words, for board quality.
const common = new Set();
for (const level of [10, 20, 35, 40, 50, 55, 60, 70].filter((l) => l <= COMMON_LEVEL)) {
  for (const variant of ['english', 'american']) {
    for (const w of JSON.parse(fs.readFileSync(mod('wordlist-english', `${variant}-words-${level}.json`), 'utf8'))) {
      if (all.has(w)) common.add(w);
    }
  }
}

const sorted = (s) => [...s].sort();
fs.writeFileSync(path.join(dataDir, 'words.txt'), sorted(all).join('\n') + '\n');
fs.writeFileSync(path.join(dataDir, 'common.txt'), sorted(common).join('\n') + '\n');
console.log(`words.txt: ${all.size} words, common.txt: ${common.size} words`);

// Usernames get the same profanity and slur lists (whole entries, spaces dropped, so
// "blow job" also catches "blowjob"), minus the harmless words in extra-words.txt
// (a player called PawnStar is fine).
const sections = new Map();
let heading = '';
for (const line of fs.readFileSync(path.join(dataDir, 'blocklist.txt'), 'utf8').split('\n')) {
  if (line.startsWith('# ')) heading = line.slice(2);
  else if (line.trim() && !line.startsWith('#')) sections.set(line.trim().toLowerCase(), heading);
}
const nameWords = new Set(
  JSON.parse(fs.readFileSync(mod('naughty-words', 'en.json'), 'utf8'))
    .map((w) => String(w).toLowerCase().replace(/[^a-z]/g, ''))
    .filter((w) => w.length >= 3),
);
for (const [w, h] of sections) if (/^(Slurs|Swearing)/.test(h)) nameWords.add(w);
for (const w of extra) nameWords.delete(w);
fs.writeFileSync(
  path.join(dataDir, 'name-blocklist.txt'),
  '# Built by scripts/build-dictionary.mjs: words a username may not contain. Edit blocklist.txt instead.\n' +
    sorted(nameWords).join('\n') + '\n',
);
console.log(`name-blocklist.txt: ${nameWords.size} words`);
