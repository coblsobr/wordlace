import { Router, type RequestHandler } from 'express';
import crypto from 'node:crypto';
import type { AuthResponse, MeResponse } from '../../shared/api.ts';
import { type AuthedRequest, type Ctx, currentUser, toUser } from './context.ts';
import { badRequest, conflict, HttpError, json, rateLimit, strField } from './http.ts';

// There are no accounts or passwords. Picking a username gives this phone a
// long-lived token, and that token is the player.

// Player token colours, handed out in turn so friends who join around the same time differ.
const AVATAR_COLORS = ['#d8452a', '#2b8a7e', '#d9971f', '#7a49aa', '#3567b0', '#2f8f57', '#c2577f', '#8a5a2b', '#1f8fa6', '#4b5a6b'];
/** A phone's login lasts this long after it was last used (there's no password to log back in with). */
const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 365 * 3;
export function validateUsername(name: string): string {
  if (!/^[A-Za-z0-9_]{3,20}$/.test(name)) {
    throw badRequest('Usernames are 3–20 letters, numbers or underscores');
  }
  return name;
}

function newSession(ctx: Ctx, userId: number): string {
  const token = crypto.randomBytes(24).toString('base64url');
  const now = ctx.now();
  ctx.db.run('INSERT INTO sessions (token, user_id, created_at, last_seen) VALUES (?, ?, ?, ?)', token, userId, now, now);
  return token;
}

/** Deletes phone logins that haven't been used for years. */
export function cleanupSessions(ctx: Ctx) {
  ctx.db.run('DELETE FROM sessions WHERE last_seen < ?', ctx.now() - SESSION_TTL_MS);
}

/** Reads the bearer token and sets req.user. Does not reject anonymous requests. */
export function authenticate(ctx: Ctx): RequestHandler {
  return (req, _res, next) => {
    const header = req.headers.authorization ?? '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : '';
    if (token) {
      const row = ctx.db.one<{ id: number; username: string; color: string; last_seen: number }>(
        `SELECT u.id, u.username, u.color, s.last_seen FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = ?`,
        token,
      );
      const now = ctx.now();
      if (row && now - row.last_seen < SESSION_TTL_MS) {
        (req as AuthedRequest).user = toUser(row);
        if (now - row.last_seen > 60_000) ctx.db.run('UPDATE sessions SET last_seen = ? WHERE token = ?', now, token);
      }
    }
    next();
  };
}

export function requireUser(): RequestHandler {
  return (req, _res, next) => {
    if (!(req as AuthedRequest).user) return next(new HttpError(401, 'Pick a username to play'));
    next();
  };
}

export function authRoutes(ctx: Ctx): Router {
  const r = Router();
  const limiter = rateLimit(30, 10 * 60_000);

  r.post('/register', limiter, json((req): AuthResponse => {
    const username = validateUsername(strField(req.body, 'username'));
    if (ctx.db.one('SELECT 1 FROM users WHERE username = ?', username)) throw conflict('That username is taken');
    const next = ctx.db.one<{ n: number }>('SELECT COALESCE(MAX(id), 0) + 1 AS n FROM users')!.n;
    const color = AVATAR_COLORS[next % AVATAR_COLORS.length];
    const { lastId } = ctx.db.run('INSERT INTO users (username, color, created_at) VALUES (?, ?, ?)', username, color, ctx.now());
    return { token: newSession(ctx, lastId), user: { id: lastId, username, color } };
  }));

  r.get('/me', json((req): MeResponse => ({ user: currentUser(req) })));

  r.post('/username', json((req) => {
    const user = currentUser(req);
    const username = validateUsername(strField(req.body, 'username'));
    const taken = ctx.db.one<{ id: number }>('SELECT id FROM users WHERE username = ?', username);
    if (taken && taken.id !== user.id) throw conflict('That username is taken');
    ctx.db.run('UPDATE users SET username = ? WHERE id = ?', username, user.id);
    return { user: { ...user, username } };
  }));

  return r;
}
