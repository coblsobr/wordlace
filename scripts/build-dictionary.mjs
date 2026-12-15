// Builds the game's dictionary:
//   server/data/words.txt   every word the game accepts
//   server/data/common.txt  very everyday words, used to make sure each board
//                           has plenty of words anyone would spot
// Run `npm run dict` after changing anything here or in server/data/*.txt.
//
// Where the words come from:
//  - SCOWL (npm "wordlist-english"), which grades English words by how common
//    they are. We take levels up to WORD_LEVEL: a normal dictionary's worth of
//    words, without the obscure Scrabble-only ones (no DAN, LUDS, QAT, AALS...).
//  - Only words that are ALSO in the Letterpress game list (npm "word-list").
//    That list leaves out swear words, slurs and sexual terms, so this keeps
//    them out too.
//  - Plus server/data/extra-words.txt (harmless words the filter above drops,
//    like SELFIE or PAWN), minus server/data/blocklist.txt.
import fs from 'node:fs';
import path from 'node:path';

/** SCOWL size: 35 = very common, 50 = a standard dictionary, 60/70 = bigger and more obscure. */
const WORD_LEVEL = 50;
/** Words at or below this level count as "everyday" for building good boards. */
const COMMON_LEVEL = 35;
const LEVELS = [10, 20, 35, 40, 50, 55, 60, 70];

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const dataDir = path.join(root, 'server', 'data');

const readList = (file) =>
  fs.existsSync(file)
    ? fs.readFileSync(file, 'utf8').split('\n').map((w) => w.trim().toLowerCase()).filter((w) => w && !w.startsWith('#'))
    : [];

const block = new Set(readList(path.join(dataDir, 'blocklist.txt')));
const extra = readList(path.join(dataDir, 'extra-words.txt'));

// A word is playable if it is 3+ letters, only a-z, and every "q" is followed
// by "u" (the board has a single "Qu" tile instead of a bare Q).
const playable = (w) => /^[a-z]{3,16}$/.test(w) && !/q(?!u)/.test(w) && !block.has(w);

const clean = new Set(fs.readFileSync(path.join(root, 'node_modules', 'word-list', 'words.txt'), 'utf8').split('\n'));

const scowl = (maxLevel) => {
  const out = new Set();
  for (const level of LEVELS.filter((l) => l <= maxLevel)) {
    for (const variant of ['english', 'american']) {
      const file = path.join(root, 'node_modules', 'wordlist-english', `${variant}-words-${level}.json`);
      for (const w of JSON.parse(fs.readFileSync(file, 'utf8'))) if (playable(w) && clean.has(w)) out.add(w);
    }
  }
  return out;
};

const all = scowl(WORD_LEVEL);
for (const w of extra) if (playable(w)) all.add(w);
const common = new Set([...scowl(COMMON_LEVEL)].filter((w) => all.has(w)));

const sorted = (s) => [...s].sort();
fs.writeFileSync(path.join(dataDir, 'words.txt'), sorted(all).join('\n') + '\n');
fs.writeFileSync(path.join(dataDir, 'common.txt'), sorted(common).join('\n') + '\n');
console.log(`words.txt: ${all.size} words, common.txt: ${common.size} words`);
