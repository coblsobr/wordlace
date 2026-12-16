import path from 'node:path';
import crypto from 'node:crypto';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createApp, startSweeper } from './app.ts';
import type { Ctx } from './context.ts';
import { Db } from './db.ts';
import { loadDictionary } from './dictionary.ts';

const here = path.dirname(fileURLToPath(import.meta.url));
const dbPath = process.env.DB_PATH ?? path.resolve('wordlace.sqlite');
const db = new Db(dbPath);

// The board secret must stay the same forever (it decides every daily board),
// so if none is configured we make one and keep it next to the database.
function boardSecret(): string {
  if (process.env.BOARD_SECRET) return process.env.BOARD_SECRET;
  const file = dbPath + '.secret';
  if (fs.existsSync(file)) return fs.readFileSync(file, 'utf8').trim();
  const s = crypto.randomBytes(24).toString('hex');
  fs.writeFileSync(file, s);
  return s;
}

const ctx: Ctx = {
  db,
  dict: loadDictionary(),
  config: {
    secret: boardSecret(),
    roundDeadlineMs: Number(process.env.ROUND_DEADLINE_HOURS ?? 24) * 3600_000,
    finalizeGraceMs: 90_000,
  },
  now: () => Date.now(),
};

const publicDir = process.env.PUBLIC_DIR ?? path.join(here, 'public');
const app = createApp(ctx, { publicDir });
startSweeper(ctx);

const port = Number(process.env.PORT ?? 8787);
app.listen(port, () => {
  console.log(`Wordhoard server on http://localhost:${port} (db: ${dbPath})`);
});
