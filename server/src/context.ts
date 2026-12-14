import type { Request } from 'express';
import type { UserSummary } from '../../shared/api.ts';
import type { Db } from './db.ts';
import type { Dictionary } from './dictionary.ts';
import { HttpError } from './http.ts';

export interface Config {
  /** Secret mixed into daily board seeds so boards can't be predicted from the code. */
  secret: string;
  /** How long group members have to play a round before it resolves without them. */
  roundDeadlineMs: number;
  /** Extra time after a game's timer before the server closes it with the words saved so far. */
  finalizeGraceMs: number;
}

export interface Ctx {
  db: Db;
  dict: Dictionary;
  config: Config;
  now: () => number;
}

export interface AuthedRequest extends Request {
  user?: UserSummary;
}

export function currentUser(req: Request): UserSummary {
  const u = (req as AuthedRequest).user;
  if (!u) throw new HttpError(401, 'Please log in');
  return u;
}

export function toUser(row: { id: number; username: string; color: string }): UserSummary {
  return { id: row.id, username: row.username, color: row.color };
}

export function usersById(db: Db, ids: number[]): Map<number, UserSummary> {
  const out = new Map<number, UserSummary>();
  const unique = [...new Set(ids)];
  for (let i = 0; i < unique.length; i += 500) {
    const chunk = unique.slice(i, i + 500);
    const rows = db.all<{ id: number; username: string; color: string }>(
      `SELECT id, username, color FROM users WHERE id IN (${chunk.map(() => '?').join(',')})`,
      ...chunk,
    );
    for (const r of rows) out.set(r.id, toUser(r));
  }
  return out;
}

export function friendIds(db: Db, userId: number): number[] {
  return db
    .all<{ id: number }>(
      `SELECT CASE WHEN a = ? THEN b ELSE a END AS id FROM friendships
       WHERE (a = ? OR b = ?) AND status = 'accepted'`,
      userId, userId, userId,
    )
    .map((r) => r.id);
}

export function areFriends(db: Db, x: number, y: number): boolean {
  const [a, b] = x < y ? [x, y] : [y, x];
  return !!db.one(`SELECT 1 FROM friendships WHERE a = ? AND b = ? AND status = 'accepted'`, a, b);
}

// ---------------------------------------------------------------------------
// Small in-memory cache for expensive, slightly-stale-is-fine results (like the
// global leaderboard), so thousands of players don't recompute it every request.

const caches = new WeakMap<Ctx, Map<string, { at: number; value: unknown }>>();

export function cached<T>(ctx: Ctx, key: string, ttlMs: number, fn: () => T): T {
  let m = caches.get(ctx);
  if (!m) {
    m = new Map();
    caches.set(ctx, m);
  }
  const now = ctx.now();
  const hit = m.get(key);
  if (hit && now - hit.at < ttlMs) return hit.value as T;
  const value = fn();
  m.set(key, { at: now, value });
  if (m.size > 100) for (const [k, v] of m) if (now - v.at > 15 * 60_000) m.delete(k);
  return value;
}
