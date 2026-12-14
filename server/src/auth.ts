import { Router, type RequestHandler } from 'express';
import crypto from 'node:crypto';
import type { AuthResponse } from '../../shared/api.ts';
import { type AuthedRequest, type Ctx, currentUser, toUser } from './context.ts';
import { badRequest, conflict, HttpError, json, rateLimit, strField } from './http.ts';

const AVATAR_COLORS = ['#e85d4a', '#2a9d8f', '#e9a03b', '#6c5ce7', '#d6487e', '#3c8dde', '#5aa04a', '#c0723a', '#8a5bd6', '#1f9eb3'];
const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 180;

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(password, salt, 32);
  return `scrypt$${salt.toString('hex')}$${hash.toString('hex')}`;
}

function checkPassword(password: string, stored: string): boolean {
  const [kind, saltHex, hashHex] = stored.split('$');
  if (kind !== 'scrypt') return false;
  const hash = crypto.scryptSync(password, Buffer.from(saltHex, 'hex'), 32);
  return crypto.timingSafeEqual(hash, Buffer.from(hashHex, 'hex'));
}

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

/** Deletes logins that haven't been used for longer than the session lifetime. */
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
    if (!(req as AuthedRequest).user) return next(new HttpError(401, 'Please log in'));
    next();
  };
}

export function authRoutes(ctx: Ctx): Router {
  const r = Router();
  const limiter = rateLimit(30, 10 * 60_000);

  r.post('/signup', limiter, json((req): AuthResponse => {
    const username = validateUsername(strField(req.body, 'username'));
    const password = strField(req.body, 'password', { min: 6, max: 200 });
    if (ctx.db.one('SELECT 1 FROM users WHERE username = ?', username)) throw conflict('That username is taken');
    const color = AVATAR_COLORS[crypto.randomInt(AVATAR_COLORS.length)];
    const { lastId } = ctx.db.run(
      'INSERT INTO users (username, pass_hash, color, created_at) VALUES (?, ?, ?, ?)',
      username, hashPassword(password), color, ctx.now(),
    );
    return { token: newSession(ctx, lastId), user: { id: lastId, username, color } };
  }));

  r.post('/login', limiter, json((req): AuthResponse => {
    const username = strField(req.body, 'username');
    const password = strField(req.body, 'password');
    const row = ctx.db.one<{ id: number; username: string; color: string; pass_hash: string }>(
      'SELECT id, username, color, pass_hash FROM users WHERE username = ?',
      username,
    );
    if (!row || !checkPassword(password, row.pass_hash)) throw new HttpError(401, 'Wrong username or password');
    return { token: newSession(ctx, row.id), user: toUser(row) };
  }));

  r.post('/logout', json((req) => {
    const header = req.headers.authorization ?? '';
    if (header.startsWith('Bearer ')) ctx.db.run('DELETE FROM sessions WHERE token = ?', header.slice(7));
    return { ok: true };
  }));

  r.get('/me', json((req) => ({ user: currentUser(req) })));

  r.post('/password', json((req) => {
    const user = currentUser(req);
    const current = strField(req.body, 'current');
    const next = strField(req.body, 'next', { min: 6, max: 200 });
    const row = ctx.db.one<{ pass_hash: string }>('SELECT pass_hash FROM users WHERE id = ?', user.id)!;
    if (!checkPassword(current, row.pass_hash)) throw new HttpError(401, 'Current password is wrong');
    ctx.db.run('UPDATE users SET pass_hash = ? WHERE id = ?', hashPassword(next), user.id);
    return { ok: true };
  }));

  return r;
}
