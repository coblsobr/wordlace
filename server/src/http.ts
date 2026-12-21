import type { Request, Response, NextFunction, RequestHandler } from 'express';

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export const badRequest = (msg: string) => new HttpError(400, msg);
export const forbidden = (msg = 'Not allowed') => new HttpError(403, msg);
export const notFound = (msg = 'Not found') => new HttpError(404, msg);
export const conflict = (msg: string) => new HttpError(409, msg);

/** Wraps a handler that returns a value; the value is sent as JSON. */
export function json<T>(fn: (req: Request, res: Response) => T | Promise<T>): RequestHandler {
  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      const out = await fn(req, res);
      if (!res.headersSent) res.json(out ?? { ok: true });
    } catch (e) {
      next(e);
    }
  };
}

export function intParam(req: Request, name: string): number {
  const n = Number(req.params[name]);
  if (!Number.isInteger(n) || n <= 0) throw badRequest(`Bad ${name}`);
  return n;
}

export function strField(body: unknown, name: string, opts: { min?: number; max?: number } = {}): string {
  const v = (body as Record<string, unknown> | undefined)?.[name];
  if (typeof v !== 'string') throw badRequest(`Missing ${name}`);
  const s = v.trim();
  if (opts.min !== undefined && s.length < opts.min) throw badRequest(`${name} is too short`);
  if (opts.max !== undefined && s.length > opts.max) throw badRequest(`${name} is too long`);
  return s;
}

export function wordsField(body: unknown): string[] {
  const v = (body as Record<string, unknown> | undefined)?.words;
  if (!Array.isArray(v) || v.length > 2000) throw badRequest('Bad words');
  return v.filter((w): w is string => typeof w === 'string').map((w) => w.toLowerCase().replace(/[^a-z]/g, ''));
}

/** Optional list of non-words a player tried (`tries`), lower-cased letters only. */
export function triesField(body: unknown): string[] {
  const v = (body as Record<string, unknown> | undefined)?.tries;
  if (!Array.isArray(v)) return [];
  return v.slice(0, 500).filter((w): w is string => typeof w === 'string').map((w) => w.toLowerCase().replace(/[^a-z]/g, ''));
}

/** Optional seconds into the game for each word and try (`times`); null when the app didn't send them. */
export function timesField(body: unknown): Record<string, unknown> | null {
  const v = (body as Record<string, unknown> | undefined)?.times;
  return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
}

/** Simple fixed-window rate limiter keyed by IP. `now` is the server's clock (tests move it). */
export function rateLimit(max: number, windowMs: number, now: () => number = Date.now): RequestHandler {
  const hits = new Map<string, { n: number; reset: number }>();
  return (req, _res, next) => {
    const key = req.ip ?? 'unknown';
    const t = now();
    let h = hits.get(key);
    if (!h || h.reset < t) {
      h = { n: 0, reset: t + windowMs };
      hits.set(key, h);
    }
    if (++h.n > max) return next(new HttpError(429, 'Too many attempts. Try again in a few minutes.'));
    if (hits.size > 10000) for (const [k, v] of hits) if (v.reset < t) hits.delete(k);
    next();
  };
}
