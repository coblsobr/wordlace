// Copies the word lists next to the built server (dist/data).
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const from = path.join(root, 'server', 'data');
const to = path.join(root, 'dist', 'data');
fs.mkdirSync(to, { recursive: true });
for (const f of ['words.txt', 'common.txt', 'name-blocklist.txt', 'WORDLIST-LICENSES.txt']) fs.copyFileSync(path.join(from, f), path.join(to, f));
console.log('copied word lists to dist/data');
