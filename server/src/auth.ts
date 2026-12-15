import { Router, type RequestHandler } from 'express';
import crypto from 'node:crypto';
import type { AuthResponse, MeResponse } from '../../shared/api.ts';
import { type AuthedRequest, type Ctx, currentUser, toUser } from './context.ts';
import { badRequest, conflict, HttpError, json, rateLimit, strField } from './http.ts';

// There are no passwords. Picking a username gives this phone a long-lived
// token, and that token is the account. To move to another phone, the player
// gets a transfer code (on the Me page) and enters it on the new phone.

// Player token colours, handed out in turn so friends who join around the same time differ.
const AVATAR_COLORS = ['#d8452a', '#2b8a7e', '#d9971f', '#7a49aa', '#3567b0', '#2f8f57', '#c2577f', '#8a5a2b', '#1f8fa6', '#4b5a6b'];
/** A phone's login lasts this long after it was last used (there's no password to log back in with). */
const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 365 * 3;
/** Transfer code letters: no 0/O or 1/I/L, so codes are easy to read out and type. */
const CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

export function validateUsername(name: string): string {
  if (!/^[A-Za-z0-9_]{3,20}$/.test(name)) {
    throw badRequest('Usernames are 3–20 letters, numbers or underscores');
  }
  return name;
}

function normalizeCode(code: string): string {
  return code.toUpperCase().replace(/[^A-Z0-9]/g, '');
}

/** Codes have ~80 bits of randomness, so a plain SHA-256 is safe and lets us look them up directly. */
function hashCode(code: string): string {
  return crypto.createHash('sha256').update(normalizeCode(code)).digest('hex');
}

function newTransferCode(): string {
  let raw = '';
  for (let i = 0; i < 16; i++) raw += CODE_CHARS[crypto.randomInt(CODE_CHARS.length)];
  return raw.match(/.{4}/g)!.join('-');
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

  r.post('/recover', limiter, json((req): AuthResponse => {
    const code = strField(req.body, 'code');
    if (normalizeCode(code).length !== 16) throw badRequest('Transfer codes are 16 letters and numbers');
    const row = ctx.db.one<{ id: number; username: string; color: string }>(
      'SELECT id, username, color FROM users WHERE recovery_hash = ?',
      hashCode(code),
    );
    if (!row) throw new HttpError(404, "That code didn't match anyone. Check it, or get a new one on your old phone.");
    return { token: newSession(ctx, row.id), user: toUser(row) };
  }));

  r.get('/me', json((req): MeResponse => {
    const user = currentUser(req);
    const row = ctx.db.one<{ recovery_hash: string | null }>('SELECT recovery_hash FROM users WHERE id = ?', user.id)!;
    return { user, hasTransferCode: !!row.recovery_hash };
  }));

  // Makes a new transfer code (the old one stops working). Only shown once.
  r.post('/transfer-code', json((req) => {
    const user = currentUser(req);
    const code = newTransferCode();
    ctx.db.run('UPDATE users SET recovery_hash = ? WHERE id = ?', hashCode(code), user.id);
    return { code };
  }));

  r.post('/username', json((req) => {
    const user = currentUser(req);
    const username = validateUsername(strField(req.body, 'username'));
    const taken = ctx.db.one<{ id: number }>('SELECT id FROM users WHERE username = ?', username);
    if (taken && taken.id !== user.id) throw conflict('That username is taken');
    ctx.db.run('UPDATE users SET username = ? WHERE id = ?', username, user.id);
    return { user: { ...user, username } };
  }));

  r.post('/logout', json((req) => {
    const header = req.headers.authorization ?? '';
    if (header.startsWith('Bearer ')) ctx.db.run('DELETE FROM sessions WHERE token = ?', header.slice(7));
    return { ok: true };
  }));

  return r;
}
