import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Dictionary } from '../../shared/dictionary.ts';

export { Dictionary, maxScoreOf } from '../../shared/dictionary.ts';

export function findDataDir(): string {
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
