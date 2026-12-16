// Packs the word list into app/public/words.dat for Random mode, which makes
// and checks boards on the phone (so it works offline and costs the server nothing),
// and the short definitions into app/public/defs.dat (loaded when you tap a word).
//
// words.dat (gzipped): one line per word in sorted order. Each line starts
// with one base-36 digit saying how many letters it shares with the previous
// word, then the rest of the word; a trailing "*" marks an everyday word.
//
// defs.dat (gzipped): the same prefix trick for the word, then a tab and its
// definition as written in server/data/definitions.txt.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const read = (f) => fs.readFileSync(path.join(root, 'server', 'data', f), 'utf8').split('\n').filter(Boolean);
const words = read('words.txt');
const common = new Set(read('common.txt'));

let prev = '';
const lines = words.map((w) => {
  let k = 0;
  while (k < prev.length && k < w.length && k < 35 && prev[k] === w[k]) k++;
  prev = w;
  return k.toString(36) + w.slice(k) + (common.has(w) ? '*' : '');
});
const out = zlib.gzipSync(lines.join('\n'), { level: 9 });
fs.writeFileSync(path.join(root, 'app', 'public', 'words.dat'), out);
console.log(`app/public/words.dat: ${words.length} words, ${Math.round(out.length / 1024)} KB`);

prev = '';
const defLines = read('definitions.txt').map((line) => {
  const tab = line.indexOf('\t');
  const w = line.slice(0, tab);
  let k = 0;
  while (k < prev.length && k < w.length && k < 35 && prev[k] === w[k]) k++;
  prev = w;
  return k.toString(36) + w.slice(k) + line.slice(tab);
});
const defs = zlib.gzipSync(defLines.join('\n'), { level: 9 });
fs.writeFileSync(path.join(root, 'app', 'public', 'defs.dat'), defs);
console.log(`app/public/defs.dat: ${defLines.length} definitions, ${Math.round(defs.length / 1024)} KB`);

// The app carries the definitions, so it carries their license notices too (shown under Credits).
fs.copyFileSync(path.join(root, 'server', 'data', 'WORDLIST-LICENSES.txt'), path.join(root, 'app', 'public', 'licenses.txt'));
