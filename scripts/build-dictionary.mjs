// Builds the game's dictionary:
//   server/data/words.txt   every word the game accepts
//   server/data/common.txt  very everyday words, used to make sure each board
//                           has plenty of words anyone would spot
//   server/data/name-blocklist.txt  words a username may not contain (see server/src/names.ts)
// Run `npm run dict` after changing anything here or in server/data/.
//
// The candidate words come from scripts/word-sources.mjs (where they come from is
// explained there). A candidate is only accepted if it has a definition in
// server/data/definitions.txt: a word nobody can look up isn't one players will know.
// To add a word WordNet doesn't define, give it a hand-written definition in
// server/data/definitions-extra.txt, run `npm run defs -- <WordNet folder>`, then `npm run dict`.
// Words that have a definition but are too obscure or odd to count go in server/data/obscure.txt.
import fs from 'node:fs';
import path from 'node:path';
import { candidateWords, dataDir, mod, readList } from './word-sources.mjs';

/** SCOWL level (npm "wordlist-english") at or below which a word counts as "everyday" for building boards. */
const COMMON_LEVEL = 35;

const extra = readList(path.join(dataDir, 'extra-words.txt'));
// Each word's definition: its first segment, "pos:gloss" or "=base:pos" (a form of base).
const definition = new Map(
  fs.readFileSync(path.join(dataDir, 'definitions.txt'), 'utf8').split('\n').filter(Boolean)
    .map((l) => [l.slice(0, l.indexOf('\t')), l.slice(l.indexOf('\t') + 1).split('|')[0]]),
);
// Real words that shouldn't count anyway (server/data/obscure.txt), every form of them,
// and anything whose meaning is a sol-fa note or the name of a letter ("lah", "eff").
const obscure = new Set(readList(path.join(dataDir, 'obscure.txt')));
const ODD_MEANING = /solmization|the name of the letter/i;
function leftOut(w, depth = 0) {
  if (obscure.has(w)) return true;
  const d = definition.get(w) ?? '';
  if (d.startsWith('=') && depth < 3) return leftOut(d.slice(1, d.indexOf(':')), depth + 1);
  return ODD_MEANING.test(d);
}
const candidates = candidateWords();
const all = new Set(candidates.filter((w) => definition.has(w) && !leftOut(w)));
const undefinedWords = candidates.filter((w) => !definition.has(w));
const obscureWords = candidates.filter((w) => definition.has(w) && leftOut(w));

// Everyday words, for board quality. The rude real words (real-words.txt) count when you
// find them, but a board never qualifies thanks to them.
const rude = new Set(readList(path.join(dataDir, 'real-words.txt')));
const common = new Set();
for (const level of [10, 20, 35, 40, 50, 55, 60, 70].filter((l) => l <= COMMON_LEVEL)) {
  for (const variant of ['english', 'american']) {
    for (const w of JSON.parse(fs.readFileSync(mod('wordlist-english', `${variant}-words-${level}.json`), 'utf8'))) {
      if (all.has(w) && !rude.has(w)) common.add(w);
    }
  }
}

const sorted = (s) => [...s].sort();
fs.writeFileSync(path.join(dataDir, 'words.txt'), sorted(all).join('\n') + '\n');
fs.writeFileSync(path.join(dataDir, 'common.txt'), sorted(common).join('\n') + '\n');
console.log(`words.txt: ${all.size} words (${undefinedWords.length} left out for having no definition, ${obscureWords.length} as too obscure), common.txt: ${common.size} words`);

// Usernames get the same profanity and slur lists, plus real-words.txt (whole entries, spaces dropped, so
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
for (const [w, h] of sections) if (/^(Slurs|Harsh swearing)/.test(h)) nameWords.add(w);
// Real words that are fine on the board (ass, penis...) still don't belong in a name.
for (const w of readList(path.join(dataDir, 'real-words.txt'))) nameWords.add(w);
for (const w of extra) nameWords.delete(w);
fs.writeFileSync(
  path.join(dataDir, 'name-blocklist.txt'),
  '# Built by scripts/build-dictionary.mjs: words a username may not contain. Edit blocklist.txt instead.\n' +
    sorted(nameWords).join('\n') + '\n',
);
console.log(`name-blocklist.txt: ${nameWords.size} words`);
