import compression from 'compression';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { authenticate, authRoutes, cleanupSessions, requireUser } from './auth.ts';
import type { Ctx } from './context.ts';
import { dailyRoutes, sweepDaily } from './daily.ts';
import { groupRoutes, roundRoutes, sweepRounds } from './groups.ts';
import { HttpError } from './http.ts';
import { friendRoutes, leaderboardRoutes, statsRoutes, userRoutes } from './social.ts';

export function createApp(ctx: Ctx, opts: { publicDir?: string } = {}) {
  const app = express();
  app.disable('x-powered-by');
  // gzip responses: word lists and results shrink to a fraction of their size.
  app.use(compression());
  // Behind a hosting proxy, set TRUST_PROXY=1 so rate limits see real client IPs.
  const tp = process.env.TRUST_PROXY;
  if (tp) app.set('trust proxy', tp === 'true' ? true : /^\d+$/.test(tp) ? Number(tp) : tp);

  // The Android app runs from its own origin and sends a bearer token (no
  // cookies), so allowing any origin is safe here.
  app.use('/api', (req, res, next) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, DELETE, OPTIONS');
    res.setHeader('Cache-Control', 'no-store');
    if (req.method === 'OPTIONS') return res.sendStatus(204);
    next();
  });
  app.use('/api', express.json({ limit: '100kb' }));
  app.use('/api', authenticate(ctx));

  app.get('/api/health', (_req, res) => res.json({ ok: true }));
  app.use('/api/auth', authRoutes(ctx));
  app.use('/api', requireUser());
  app.use('/api/daily', dailyRoutes(ctx));
  app.use('/api/friends', friendRoutes(ctx));
  app.use('/api/users', userRoutes(ctx));
  app.use('/api/leaderboard', leaderboardRoutes(ctx));
  app.use('/api/me', statsRoutes(ctx));
  app.use('/api/groups', groupRoutes(ctx));
  app.use('/api/rounds', roundRoutes(ctx));
  app.use('/api', (_req, _res, next) => next(new HttpError(404, 'Not found')));

  if (opts.publicDir && fs.existsSync(opts.publicDir)) {
    const dir = opts.publicDir;
    app.use(
      express.static(dir, {
        index: false,
        setHeaders: (res, file) => {
          if (file.includes(`${path.sep}assets${path.sep}`)) res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          else res.setHeader('Cache-Control', 'no-cache');
        },
      }),
    );
    app.get(/.*/, (_req, res) => {
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(path.join(dir, 'index.html'));
    });
  }

  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof HttpError) return res.status(err.status).json({ error: err.message });
    if (err && typeof err === 'object' && 'type' in err && (err as { type: string }).type === 'entity.parse.failed') {
      return res.status(400).json({ error: 'Bad JSON' });
    }
    console.error(err);
    res.status(500).json({ error: 'Something went wrong' });
  });

  return app;
}

/** Background job that closes timed-out games and overdue group rounds. */
export function startSweeper(ctx: Ctx, everyMs = 30_000): () => void {
  let lastCleanup = 0;
  const tick = () => {
    try {
      sweepDaily(ctx);
      sweepRounds(ctx);
      if (ctx.now() - lastCleanup > 3600_000) {
        lastCleanup = ctx.now();
        cleanupSessions(ctx);
      }
    } catch (e) {
      console.error('sweeper failed', e);
    }
  };
  const t = setInterval(tick, everyMs);
  t.unref();
  return () => clearInterval(t);
}
