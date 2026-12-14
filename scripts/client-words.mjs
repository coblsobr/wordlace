// Packs the word list into app/public/words.dat for Random mode, which makes
// and checks boards on the phone (so it works offline and costs the server nothing).
//
// Format (then gzipped): one line per word in sorted order. Each line starts
// with one base-36 digit saying how many letters it shares with the previous
// word, then the rest of the word; a trailing "*" marks an everyday word.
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
