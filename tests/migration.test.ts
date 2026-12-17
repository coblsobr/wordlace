import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { Db } from '../server/src/db.ts';

test('databases from older versions are upgraded in place', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wl-mig-'));
  const file = path.join(dir, 'old.sqlite');
  // The first version's daily tables: no player counter, one row per word per player.
  const old = new DatabaseSync(file);
  old.exec(`
    CREATE TABLE users (id INTEGER PRIMARY KEY, username TEXT NOT NULL UNIQUE COLLATE NOCASE, pass_hash TEXT NOT NULL,
      color TEXT NOT NULL, created_at INTEGER NOT NULL);
    CREATE TABLE sessions (token TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at INTEGER NOT NULL, last_seen INTEGER NOT NULL);
    INSERT INTO users VALUES (1, 'ann', 'scrypt$aa$bb', '#123456', 0), (2, 'bo', 'scrypt$cc$dd', '#654321', 0);
    INSERT INTO sessions VALUES ('tok1', 1, 0, 0);
    CREATE TABLE daily_boards (day TEXT PRIMARY KEY, size INTEGER NOT NULL, tiles TEXT NOT NULL, words TEXT NOT NULL,
      max_score INTEGER NOT NULL, created_at INTEGER NOT NULL);
    CREATE TABLE daily_plays (user_id INTEGER NOT NULL, day TEXT NOT NULL, started_at INTEGER NOT NULL, finished_at INTEGER,
      words TEXT NOT NULL DEFAULT '[]', score INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (user_id, day));
    CREATE INDEX daily_plays_day ON daily_plays(day, finished_at, score);
    CREATE TABLE daily_words (day TEXT NOT NULL, word TEXT NOT NULL, user_id INTEGER NOT NULL, PRIMARY KEY (day, word, user_id));
    INSERT INTO daily_boards VALUES ('2026-12-10', 4, '[]', '[]', 0, 0);
    INSERT INTO daily_plays VALUES (1, '2026-12-10', 0, 1, '["tea","eat"]', 2), (2, '2026-12-10', 0, 1, '["tea"]', 1),
      (3, '2026-12-10', 0, NULL, '[]', 0);
    INSERT INTO daily_words VALUES ('2026-12-10', 'tea', 1), ('2026-12-10', 'eat', 1), ('2026-12-10', 'tea', 2);
  `);
  old.close();

  const db = new Db(file);
  assert.deepEqual(
    db.all('SELECT word, n FROM daily_word_counts ORDER BY word').map((r) => ({ ...r })),
    [{ word: 'eat', n: 1 }, { word: 'tea', n: 2 }],
  );
  assert.equal(db.one<{ players: number }>('SELECT players FROM daily_boards')!.players, 2, 'only finished games count');
  assert.equal(db.one(`SELECT 1 FROM sqlite_master WHERE name = 'daily_words'`), undefined);
  // Passwords are gone; players and their phone logins are kept.
  const cols = db.all<{ name: string }>('PRAGMA table_info(users)').map((c) => c.name);
  assert.ok(!cols.includes('pass_hash') && cols.includes('recovery_hash'));
  assert.deepEqual(db.all('SELECT id, username FROM users ORDER BY id').map((r) => ({ ...r })), [{ id: 1, username: 'ann' }, { id: 2, username: 'bo' }]);
  assert.equal(db.one<{ n: number }>('SELECT COUNT(*) AS n FROM sessions')!.n, 1, 'logins survive the table swap');
  db.run('INSERT INTO users (username, color, created_at) VALUES (?, ?, ?)', 'cy', '#000000', 1);
  // Names no longer have to be unique.
  db.run('INSERT INTO users (username, color, created_at) VALUES (?, ?, ?)', 'ANN', '#000000', 1);
  assert.equal(db.one<{ n: number }>(`SELECT COUNT(*) AS n FROM users WHERE username = 'ann'`)!.n, 2);
  assert.equal(db.one<{ user_version: number }>('PRAGMA user_version')!.user_version, 3);
  db.close();
  // Opening again is a no-op.
  new Db(file).close();
  fs.rmSync(dir, { recursive: true });
});
