import { Router } from 'express';
import type { DailyResults, DailyStatus, FriendScore, PlaySession, WordStat } from '../../shared/api.ts';
import {
  addDays, DAILY_SECONDS, DAILY_SIZE, dayNumber, EPOCH_DAY, isDayString, minWordLength, wordScore,
} from '../../shared/game.ts';
import { generateBoard } from './boards.ts';
import { type Ctx, currentUser, friendIds, usersById } from './context.ts';
import { maxScoreOf } from './dictionary.ts';
import { badRequest, conflict, forbidden, json, timesField, triesField, wordsField } from './http.ts';
import { boardWordSet, cleanTries, cleanWords, makeSession, parseBoardRow, scoreOf, type StoredBoard, timesJson } from './play.ts';

interface PlayRow {
  user_id: number;
  day: string;
  started_at: number;
  finished_at: number | null;
  words: string;
  tries: string;
  times: string | null;
  score: number;
}

export function utcDay(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

/** Can a board for this local date be played right now somewhere on Earth? */
export function isPlayableDay(ctx: Ctx, day: string): boolean {
  const today = utcDay(ctx.now());
  return day >= addDays(today, -1) && day <= addDays(today, 1);
}

/** Days that nobody can play anymore: results are open to everyone. */
function isClosedDay(ctx: Ctx, day: string): boolean {
  return day < addDays(utcDay(ctx.now()), -1);
}

function checkDay(ctx: Ctx, day: string) {
  if (!isDayString(day)) throw badRequest('Bad date');
  if (day < EPOCH_DAY || day > addDays(utcDay(ctx.now()), 1)) throw badRequest('No board for that date');
}

export function dailyBoard(ctx: Ctx, day: string): StoredBoard {
  const row = ctx.db.one<{ size: number; tiles: string; words: string; max_score: number }>(
    'SELECT size, tiles, words, max_score FROM daily_boards WHERE day = ?',
    day,
  );
  if (row) return parseBoardRow(row);
  const b = generateBoard(`daily|${ctx.config.secret}|${day}`, DAILY_SIZE, ctx.dict);
  const board: StoredBoard = { size: b.size, tiles: b.tiles, words: b.words, maxScore: maxScoreOf(b.words) };
  ctx.db.run(
    'INSERT OR IGNORE INTO daily_boards (day, size, tiles, words, max_score, created_at) VALUES (?, ?, ?, ?, ?, ?)',
    day, board.size, JSON.stringify(board.tiles), JSON.stringify(board.words), board.maxScore, ctx.now(),
  );
  return board;
}

function getPlay(ctx: Ctx, userId: number, day: string): PlayRow | undefined {
  return ctx.db.one<PlayRow>('SELECT * FROM daily_plays WHERE user_id = ? AND day = ?', userId, day);
}

function finalizePlay(ctx: Ctx, play: PlayRow) {
  if (play.finished_at) return;
  const words: string[] = JSON.parse(play.words);
  ctx.db.tx(() => {
    const changed = ctx.db.run(
      'UPDATE daily_plays SET finished_at = ?, score = ? WHERE user_id = ? AND day = ? AND finished_at IS NULL',
      ctx.now(), scoreOf(words), play.user_id, play.day,
    ).changes;
    if (changed) {
      for (const w of words) {
        ctx.db.run(
          'INSERT INTO daily_word_counts (day, word, n) VALUES (?, ?, 1) ON CONFLICT (day, word) DO UPDATE SET n = n + 1',
          play.day, w,
        );
      }
      ctx.db.run('UPDATE daily_boards SET players = players + 1 WHERE day = ?', play.day);
    }
  });
}

function isExpired(ctx: Ctx, play: PlayRow): boolean {
  return !play.finished_at && ctx.now() > play.started_at + DAILY_SECONDS * 1000 + ctx.config.finalizeGraceMs;
}

/** Gets a play, closing it first if its time ran out long ago. */
function freshPlay(ctx: Ctx, userId: number, day: string): PlayRow | undefined {
  let play = getPlay(ctx, userId, day);
  if (play && isExpired(ctx, play)) {
    finalizePlay(ctx, play);
    play = getPlay(ctx, userId, day);
  }
  return play;
}

/** Closes every daily game whose timer ran out (called periodically). */
export function sweepDaily(ctx: Ctx) {
  const cutoff = ctx.now() - DAILY_SECONDS * 1000 - ctx.config.finalizeGraceMs;
  const rows = ctx.db.all<PlayRow>('SELECT * FROM daily_plays WHERE finished_at IS NULL AND started_at < ? LIMIT 500', cutoff);
  for (const p of rows) finalizePlay(ctx, p);
}

function playerCount(ctx: Ctx, day: string): number {
  return ctx.db.one<{ players: number }>('SELECT players FROM daily_boards WHERE day = ?', day)?.players ?? 0;
}

function session(ctx: Ctx, day: string, play: PlayRow): PlaySession {
  return makeSession({
    key: `daily:${day}`,
    secret: ctx.config.secret,
    board: dailyBoard(ctx, day),
    seconds: DAILY_SECONDS,
    startedAt: play.started_at,
    now: ctx.now(),
    words: JSON.parse(play.words),
    finished: !!play.finished_at,
  });
}

function saveWords(ctx: Ctx, userId: number, day: string, body: unknown): PlayRow {
  const play = freshPlay(ctx, userId, day);
  if (!play) throw conflict('Start the game first');
  if (play.finished_at) return play;
  const board = dailyBoard(ctx, day);
  const words = cleanWords(wordsField(body), boardWordSet(`daily:${day}`, board), JSON.parse(play.words));
  const tries = cleanTries(triesField(body), board, JSON.parse(play.tries));
  const saved = { words: JSON.stringify(words), tries: JSON.stringify(tries), times: timesJson(timesField(body), play.times, [...words, ...tries], DAILY_SECONDS) };
  ctx.db.run('UPDATE daily_plays SET words = ?, tries = ?, times = ? WHERE user_id = ? AND day = ?', saved.words, saved.tries, saved.times, userId, day);
  return { ...play, ...saved };
}

export function dailyRoutes(ctx: Ctx): Router {
  const r = Router();

  r.get('/:day', json((req): DailyStatus => {
    const user = currentUser(req);
    const day = req.params.day as string;
    checkDay(ctx, day);
    const play = freshPlay(ctx, user.id, day);
    return {
      day,
      number: dayNumber(day),
      state: !play ? 'new' : play.finished_at ? 'done' : 'playing',
      score: play?.finished_at ? play.score : null,
      wordCount: play ? JSON.parse(play.words).length : null,
      players: playerCount(ctx, day),
      seconds: DAILY_SECONDS,
      size: DAILY_SIZE,
    };
  }));

  r.post('/:day/start', json((req): PlaySession => {
    const user = currentUser(req);
    const day = req.params.day as string;
    checkDay(ctx, day);
    let play = freshPlay(ctx, user.id, day);
    if (!play) {
      if (!isPlayableDay(ctx, day)) throw forbidden("That day's board can't be played anymore");
      dailyBoard(ctx, day);
      ctx.db.run('INSERT OR IGNORE INTO daily_plays (user_id, day, started_at) VALUES (?, ?, ?)', user.id, day, ctx.now());
      play = getPlay(ctx, user.id, day)!;
    }
    return session(ctx, day, play);
  }));

  r.post('/:day/words', json((req) => {
    const user = currentUser(req);
    const day = req.params.day as string;
    checkDay(ctx, day);
    const play = saveWords(ctx, user.id, day, req.body);
    return { words: JSON.parse(play.words) as string[], finished: !!play.finished_at };
  }));

  r.post('/:day/finish', json((req) => {
    const user = currentUser(req);
    const day = req.params.day as string;
    checkDay(ctx, day);
    const play = saveWords(ctx, user.id, day, req.body);
    finalizePlay(ctx, play);
    return { ok: true };
  }));

  r.get('/:day/results', json((req): DailyResults => {
    const user = currentUser(req);
    const day = req.params.day as string;
    checkDay(ctx, day);
    const play = freshPlay(ctx, user.id, day);
    if (!play?.finished_at && !isClosedDay(ctx, day)) throw forbidden('Play the board first to see the results');
    const board = dailyBoard(ctx, day);
    const players = playerCount(ctx, day);
    const counts = new Map(
      ctx.db.all<{ word: string; n: number }>('SELECT word, n FROM daily_word_counts WHERE day = ?', day)
        .map((r) => [r.word, r.n]),
    );
    const mine: string[] = play ? JSON.parse(play.words) : [];
    const mineSet = new Set(mine);
    const words: WordStat[] = board.words.map((w) => {
      const n = counts.get(w) ?? 0;
      return { word: w, points: wordScore(w), count: n, pct: players ? (n / players) * 100 : 0, mine: mineSet.has(w) };
    });

    const ids = [user.id, ...friendIds(ctx.db, user.id)];
    const rows = ctx.db.all<PlayRow>(
      `SELECT * FROM daily_plays WHERE day = ? AND finished_at IS NOT NULL AND user_id IN (${ids.map(() => '?').join(',')})
       ORDER BY score DESC`,
      day, ...ids,
    );
    const users = usersById(ctx.db, rows.map((r) => r.user_id));
    const friends: FriendScore[] = rows.map((r) => {
      const ws: string[] = JSON.parse(r.words);
      return { user: users.get(r.user_id)!, score: r.score, wordCount: ws.length, words: ws };
    });

    const rank = play?.finished_at
      ? ctx.db.one<{ n: number }>(
          'SELECT COUNT(*) + 1 AS n FROM daily_plays WHERE day = ? AND finished_at IS NOT NULL AND score > ?',
          day, play.score,
        )!.n
      : null;

    return {
      day,
      number: dayNumber(day),
      board: { size: board.size, tiles: board.tiles },
      minLength: minWordLength(board.size),
      players,
      maxScore: board.maxScore,
      totalWords: board.words.length,
      me: {
        played: !!play,
        finished: !!play?.finished_at,
        score: play?.finished_at ? play.score : 0,
        words: mine,
        rank,
      },
      words,
      friends,
    };
  }));

  return r;
}
