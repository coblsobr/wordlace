import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';

const SCHEMA = `
-- No accounts or passwords: a player is a username plus the phone holding its
-- session token. Names needn't be unique; the id is the player's #tag.
-- (recovery_hash is unused, left over from an earlier version.)
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY,
  username TEXT NOT NULL COLLATE NOCASE,
  recovery_hash TEXT,
  color TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  -- the player card they made (JSON: title, emblem, style ids); null until they do
  card TEXT,
  -- when they last reset their achievements (ms): only games finished since then count toward them
  badges_from INTEGER NOT NULL DEFAULT 0
);

-- What someone had when they reset their achievements, in case they want it back (JSON).
CREATE TABLE IF NOT EXISTS badge_resets (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  at INTEGER NOT NULL,
  data TEXT NOT NULL,
  PRIMARY KEY (user_id, at)
);

CREATE TABLE IF NOT EXISTS sessions (
  token TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL,
  last_seen INTEGER NOT NULL
);

-- One row per pair of users; a is always the smaller id.
CREATE TABLE IF NOT EXISTS friendships (
  a INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  b INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  requester INTEGER NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('pending', 'accepted')),
  created_at INTEGER NOT NULL,
  PRIMARY KEY (a, b)
);
CREATE INDEX IF NOT EXISTS friendships_b ON friendships(b);

-- Boards are stored once generated so old days never change.
-- players counts finished games, so stats pages don't have to count rows.
CREATE TABLE IF NOT EXISTS daily_boards (
  day TEXT PRIMARY KEY,
  size INTEGER NOT NULL,
  tiles TEXT NOT NULL,
  words TEXT NOT NULL,
  max_score INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  players INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS daily_plays (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  day TEXT NOT NULL,
  started_at INTEGER NOT NULL,
  finished_at INTEGER,
  words TEXT NOT NULL DEFAULT '[]',
  -- words tried that weren't words, and seconds into the game for each word and try
  -- (times is null if the app that played it didn't send them)
  tries TEXT NOT NULL DEFAULT '[]',
  times TEXT,
  score INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, day)
);
-- Finished games by score, for ranks and the daily leaderboard.
CREATE INDEX IF NOT EXISTS daily_plays_rank ON daily_plays(day, score) WHERE finished_at IS NOT NULL;
-- Games still running, for the job that closes timed-out games.
CREATE INDEX IF NOT EXISTS daily_plays_open ON daily_plays(started_at) WHERE finished_at IS NULL;

-- How many players found each word on each day, for the "% of players found it" stats.
-- One row per word per day (not per player), so it stays small however many people play.
CREATE TABLE IF NOT EXISTS daily_word_counts (
  day TEXT NOT NULL,
  word TEXT NOT NULL,
  n INTEGER NOT NULL,
  PRIMARY KEY (day, word)
) WITHOUT ROWID;

CREATE TABLE IF NOT EXISTS game_groups (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  owner_id INTEGER NOT NULL REFERENCES users(id),
  invite_code TEXT NOT NULL UNIQUE,
  target_score INTEGER NOT NULL,
  board_size INTEGER NOT NULL,
  round_seconds INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS group_members (
  group_id INTEGER NOT NULL REFERENCES game_groups(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  joined_at INTEGER NOT NULL,
  PRIMARY KEY (group_id, user_id)
);
CREATE INDEX IF NOT EXISTS group_members_user ON group_members(user_id);

CREATE TABLE IF NOT EXISTS matches (
  id INTEGER PRIMARY KEY,
  group_id INTEGER NOT NULL REFERENCES game_groups(id) ON DELETE CASCADE,
  status TEXT NOT NULL CHECK (status IN ('active', 'finished', 'abandoned')),
  target_score INTEGER NOT NULL,
  board_size INTEGER NOT NULL,
  round_seconds INTEGER NOT NULL,
  winner_id INTEGER,
  created_at INTEGER NOT NULL,
  finished_at INTEGER
);
CREATE INDEX IF NOT EXISTS matches_group ON matches(group_id, status);

CREATE TABLE IF NOT EXISTS match_players (
  match_id INTEGER NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  total INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1,
  PRIMARY KEY (match_id, user_id)
);

CREATE TABLE IF NOT EXISTS rounds (
  id INTEGER PRIMARY KEY,
  match_id INTEGER NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
  number INTEGER NOT NULL,
  size INTEGER NOT NULL,
  tiles TEXT NOT NULL,
  words TEXT NOT NULL,
  max_score INTEGER NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('open', 'resolved')),
  created_at INTEGER NOT NULL,
  deadline_at INTEGER NOT NULL,
  resolved_at INTEGER
);
CREATE INDEX IF NOT EXISTS rounds_match ON rounds(match_id, number);
CREATE INDEX IF NOT EXISTS rounds_open ON rounds(status, deadline_at);

-- Badges a player has earned and how many times; never taken away or counted down.
CREATE TABLE IF NOT EXISTS user_badges (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  badge TEXT NOT NULL,
  earned_at INTEGER NOT NULL,
  count INTEGER NOT NULL DEFAULT 1,
  PRIMARY KEY (user_id, badge)
);

-- One line per timed random board, for stats (the boards themselves stay on the phone; see records.ts).
CREATE TABLE IF NOT EXISTS random_games (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  id TEXT NOT NULL,
  at INTEGER NOT NULL,
  -- seconds actually played, which is less than the timer if it was ended early
  played REAL NOT NULL,
  words INTEGER NOT NULL,
  total INTEGER NOT NULL,
  score INTEGER NOT NULL,
  best TEXT,
  -- wrong tries, and the most words within one minute; null if the app didn't send its timings
  tries INTEGER,
  minute INTEGER,
  PRIMARY KEY (user_id, id)
) WITHOUT ROWID;

-- What random boards add up to for achievements (JSON; see badges.ts).
CREATE TABLE IF NOT EXISTS random_tallies (
  user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  data TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS round_plays (
  round_id INTEGER NOT NULL REFERENCES rounds(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  started_at INTEGER,
  finished_at INTEGER,
  words TEXT NOT NULL DEFAULT '[]',
  -- words tried that weren't words (shown after the round when two or more players tried one)
  tries TEXT NOT NULL DEFAULT '[]',
  times TEXT,
  raw_score INTEGER NOT NULL DEFAULT 0,
  score INTEGER NOT NULL DEFAULT 0,
  seen INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (round_id, user_id)
);
`;

export type Row = Record<string, any>;

export class Db {
  readonly raw: DatabaseSync;
  private cache = new Map<string, ReturnType<DatabaseSync['prepare']>>();
  private depth = 0;

  constructor(file: string) {
    if (file !== ':memory:') fs.mkdirSync(path.dirname(path.resolve(file)), { recursive: true });
    this.raw = new DatabaseSync(file);
    this.raw.exec(`
      PRAGMA journal_mode = WAL;
      PRAGMA synchronous = NORMAL;
      PRAGMA foreign_keys = ON;
      PRAGMA busy_timeout = 5000;
      PRAGMA temp_store = MEMORY;
      PRAGMA cache_size = -16000;
    `);
    this.raw.exec(SCHEMA);
    this.migrate();
  }

  /** Brings databases made by older versions up to date. Safe to run every start. */
  private migrate() {
    const hasTable = (name: string) => !!this.raw.prepare(`SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?`).get(name);
    const hasColumn = (table: string, col: string) =>
      (this.raw.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[]).some((c) => c.name === col);

    // v5: private match rounds remember the non-words each player tried.
    if (hasTable('round_plays') && !hasColumn('round_plays', 'tries')) {
      this.raw.exec(`ALTER TABLE round_plays ADD COLUMN tries TEXT NOT NULL DEFAULT '[]'`);
    }

    // v4: badges are counted (how many times each was earned).
    if (hasTable('user_badges') && !hasColumn('user_badges', 'count')) {
      this.raw.exec('ALTER TABLE user_badges ADD COLUMN count INTEGER NOT NULL DEFAULT 1');
    }

    // v6: wrong tries on daily boards, and when each word was found.
    if (hasTable('daily_plays') && !hasColumn('daily_plays', 'tries')) {
      this.raw.exec(`ALTER TABLE daily_plays ADD COLUMN tries TEXT NOT NULL DEFAULT '[]'`);
    }
    for (const t of ['daily_plays', 'round_plays']) if (hasTable(t) && !hasColumn(t, 'times')) this.raw.exec(`ALTER TABLE ${t} ADD COLUMN times TEXT`);

    // v2: passwords -> phone logins. Rebuild the users table without the
    // password column (foreign keys must be off while the table is swapped,
    // or dropping it would delete everyone's games).
    if (hasColumn('users', 'pass_hash')) {
      this.raw.exec('PRAGMA foreign_keys = OFF');
      try {
        this.tx(() => {
          this.raw.exec(`
            CREATE TABLE users_v2 (
              id INTEGER PRIMARY KEY,
              username TEXT NOT NULL UNIQUE COLLATE NOCASE,
              recovery_hash TEXT,
              color TEXT NOT NULL,
              created_at INTEGER NOT NULL
            );
            INSERT INTO users_v2 (id, username, color, created_at) SELECT id, username, color, created_at FROM users;
            DROP TABLE users;
            ALTER TABLE users_v2 RENAME TO users;
          `);
        });
      } finally {
        this.raw.exec('PRAGMA foreign_keys = ON');
      }
    }

    // v3: usernames no longer have to be unique. Same table swap as v2, minus the UNIQUE.
    const usersSql = (this.raw.prepare(`SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'users'`).get() as { sql: string }).sql;
    if (/username[^,]*UNIQUE/i.test(usersSql)) {
      this.raw.exec('PRAGMA foreign_keys = OFF');
      try {
        this.tx(() => {
          this.raw.exec(`
            CREATE TABLE users_v3 (
              id INTEGER PRIMARY KEY,
              username TEXT NOT NULL COLLATE NOCASE,
              recovery_hash TEXT,
              color TEXT NOT NULL,
              created_at INTEGER NOT NULL
            );
            INSERT INTO users_v3 (id, username, recovery_hash, color, created_at)
              SELECT id, username, recovery_hash, color, created_at FROM users;
            DROP TABLE users;
            ALTER TABLE users_v3 RENAME TO users;
          `);
        });
      } finally {
        this.raw.exec('PRAGMA foreign_keys = ON');
      }
    }

    // v6: player cards (after the swaps above, which rebuild the table without it).
    if (!hasColumn('users', 'card')) this.raw.exec('ALTER TABLE users ADD COLUMN card TEXT');
    // v7: achievements can be reset.
    if (!hasColumn('users', 'badges_from')) this.raw.exec('ALTER TABLE users ADD COLUMN badges_from INTEGER NOT NULL DEFAULT 0');

    this.tx(() => {
      // v1: per-player word rows -> per-day word counts.
      if (hasTable('daily_words')) {
        this.raw.exec(`
          INSERT OR REPLACE INTO daily_word_counts (day, word, n)
            SELECT day, word, COUNT(*) FROM daily_words GROUP BY day, word;
          DROP TABLE daily_words;
        `);
      }
      // v1: player counter on daily boards.
      if (!hasColumn('daily_boards', 'players')) {
        this.raw.exec(`
          ALTER TABLE daily_boards ADD COLUMN players INTEGER NOT NULL DEFAULT 0;
          UPDATE daily_boards SET players =
            (SELECT COUNT(*) FROM daily_plays p WHERE p.day = daily_boards.day AND p.finished_at IS NOT NULL);
        `);
      }
      this.raw.exec(`
        DROP INDEX IF EXISTS daily_plays_day;
        CREATE UNIQUE INDEX IF NOT EXISTS users_recovery ON users(recovery_hash);
        CREATE INDEX IF NOT EXISTS users_name ON users(username);
        PRAGMA user_version = 3;
      `);
    });
  }

  private stmt(sql: string) {
    let s = this.cache.get(sql);
    if (!s) {
      s = this.raw.prepare(sql);
      this.cache.set(sql, s);
    }
    return s;
  }

  one<T = Row>(sql: string, ...params: SQLInputValue[]): T | undefined {
    return this.stmt(sql).get(...params) as T | undefined;
  }

  all<T = Row>(sql: string, ...params: SQLInputValue[]): T[] {
    return this.stmt(sql).all(...params) as T[];
  }

  run(sql: string, ...params: SQLInputValue[]): { changes: number; lastId: number } {
    const r = this.stmt(sql).run(...params);
    return { changes: Number(r.changes), lastId: Number(r.lastInsertRowid) };
  }

  /** Runs fn inside a transaction (nested calls join the outer one). */
  tx<T>(fn: () => T): T {
    if (this.depth > 0) return fn();
    this.raw.exec('BEGIN IMMEDIATE');
    this.depth++;
    try {
      const out = fn();
      this.raw.exec('COMMIT');
      return out;
    } catch (e) {
      this.raw.exec('ROLLBACK');
      throw e;
    } finally {
      this.depth--;
    }
  }

  close() {
    this.raw.close();
  }
}
