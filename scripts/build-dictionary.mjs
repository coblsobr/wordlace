// Builds server/data/words.txt (every word the game accepts) and
// server/data/common.txt (everyday words, used to make sure each board has
// plenty of findable words). Run with `npm run dict` after editing
// server/data/blocklist.txt or server/data/extra-words.txt.
import fs from 'node:fs';
import path from 'node:path';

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

const wordListPath = path.join(root, 'node_modules', 'word-list', 'words.txt');
const all = new Set();
for (const w of fs.readFileSync(wordListPath, 'utf8').split('\n')) if (playable(w)) all.add(w);
for (const w of extra) if (playable(w)) all.add(w);

const common = new Set();
for (const level of [10, 20, 35, 40, 50]) {
  for (const variant of ['english', 'american']) {
    const file = path.join(root, 'node_modules', 'wordlist-english', `${variant}-words-${level}.json`);
    for (const w of JSON.parse(fs.readFileSync(file, 'utf8'))) if (all.has(w)) common.add(w);
  }
}

const sorted = (s) => [...s].sort();
fs.writeFileSync(path.join(dataDir, 'words.txt'), sorted(all).join('\n') + '\n');
fs.writeFileSync(path.join(dataDir, 'common.txt'), sorted(common).join('\n') + '\n');
console.log(`words.txt: ${all.size} words, common.txt: ${common.size} words`);
