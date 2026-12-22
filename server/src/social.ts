import { Router } from 'express';
import type {
  Badge, FriendsList, HistoryDay, Leaderboard, LeaderboardPeriod, LeaderboardRow, LeaderboardScope, PersonalBests, PlayerProfile, Stats,
  ThemeUnlock, UserSummary, Wardrobe,
} from '../../shared/api.ts';
import { addDays, dayNumber, EPOCH_DAY, isDayString } from '../../shared/game.ts';
import { RULES } from './achievements.ts';
import { addRandomBoard, badgesFor, profileStats, resetBadges, saveCard, sectionList, themesFor, wardrobe } from './badges.ts';
import { cached, type Ctx, currentUser, friendIds, toUser, USER_COLUMNS, type UserRow, usersById } from './context.ts';
import { utcDay } from './daily.ts';
import { badRequest, conflict, intParam, json, notFound, rateLimit, strField, timesField, triesField, wordsField } from './http.ts';
import { cleanTimes, cleanTries, cleanWords } from './play.ts';
import { recordsFor } from './records.ts';

function pair(x: number, y: number): [number, number] {
  return x < y ? [x, y] : [y, x];
}

function dayQuery(ctx: Ctx, v: unknown): string {
  if (typeof v === 'string' && isDayString(v)) return v;
  return utcDay(ctx.now());
}

export function friendRoutes(ctx: Ctx): Router {
  const r = Router();

  r.get('/', json((req): FriendsList => {
    const me = currentUser(req);
    const day = dayQuery(ctx, req.query.day);
    const rows = ctx.db.all<{ a: number; b: number; requester: number; status: string }>(
      'SELECT a, b, requester, status FROM friendships WHERE a = ? OR b = ?',
      me.id, me.id,
    );
    const other = (row: { a: number; b: number }) => (row.a === me.id ? row.b : row.a);
    const users = usersById(ctx.db, rows.map(other));
    const accepted = rows.filter((x) => x.status === 'accepted').map(other);
    const today = new Map(
      accepted.length
        ? ctx.db.all<{ user_id: number; score: number; words: string }>(
            `SELECT user_id, score, words FROM daily_plays WHERE day = ? AND finished_at IS NOT NULL
             AND user_id IN (${accepted.map(() => '?').join(',')})`,
            day, ...accepted,
          ).map((p) => [p.user_id, { score: p.score, wordCount: JSON.parse(p.words).length }])
        : [],
    );
    const byName = (a: UserSummary, b: UserSummary) => a.username.localeCompare(b.username);
    return {
      friends: accepted.map((id) => ({ ...users.get(id)!, today: today.get(id) ?? null })).sort(byName),
      incoming: rows.filter((x) => x.status === 'pending' && x.requester !== me.id).map((x) => users.get(other(x))!).sort(byName),
      outgoing: rows.filter((x) => x.status === 'pending' && x.requester === me.id).map((x) => users.get(other(x))!).sort(byName),
    };
  }));

  // Send { userId } (from search results), or { username } as "name" or "name#tag" (names ignore case).
  // Names aren't unique, so a bare name only works when one player has it; the app shows
  // everyone with that name to pick from instead of sending a bare name.
  r.post('/request', json((req) => {
    const me = currentUser(req);
    const body = (req.body ?? {}) as { userId?: unknown };
    let target: UserRow | undefined;
    if (Number.isInteger(body.userId)) {
      target = ctx.db.one<UserRow>(`SELECT ${USER_COLUMNS} FROM users WHERE id = ?`, body.userId as number);
      if (!target) throw notFound('No such player');
    } else {
      const raw = strField(req.body, 'username').trim();
      const tagged = /^(.+?)\s*#(\d+)$/.exec(raw);
      const matches = tagged
        ? ctx.db.all<UserRow>(`SELECT ${USER_COLUMNS} FROM users WHERE id = ? AND username = ?`, Number(tagged[2]), tagged[1])
        : ctx.db.all<UserRow>(`SELECT ${USER_COLUMNS} FROM users WHERE username = ? AND id != ? LIMIT 2`, raw, me.id);
      if (!matches.length) throw notFound(`No player called "${raw}"`);
      if (matches.length > 1) throw conflict(`More than one player is called "${raw}". Pick the right one from the list.`);
      target = matches[0];
    }
    if (target.id === me.id) throw badRequest("You can't add yourself");
    const [a, b] = pair(me.id, target.id);
    const existing = ctx.db.one<{ requester: number; status: string }>('SELECT requester, status FROM friendships WHERE a = ? AND b = ?', a, b);
    if (existing?.status === 'accepted') throw conflict('You are already friends');
    if (existing && existing.requester === me.id) throw conflict('Request already sent');
    if (existing) {
      // They already asked us: adding them back accepts.
      ctx.db.run(`UPDATE friendships SET status = 'accepted' WHERE a = ? AND b = ?`, a, b);
      return { status: 'accepted', user: toUser(target) };
    }
    ctx.db.run(
      `INSERT INTO friendships (a, b, requester, status, created_at) VALUES (?, ?, ?, 'pending', ?)`,
      a, b, me.id, ctx.now(),
    );
    return { status: 'pending', user: toUser(target) };
  }));

  r.post('/:userId/accept', json((req) => {
    const me = currentUser(req);
    const [a, b] = pair(me.id, intParam(req, 'userId'));
    const n = ctx.db.run(
      `UPDATE friendships SET status = 'accepted' WHERE a = ? AND b = ? AND status = 'pending' AND requester != ?`,
      a, b, me.id,
    ).changes;
    if (!n) throw notFound('No friend request from that player');
    return { ok: true };
  }));

  // Declines a request, cancels one you sent, or removes a friend.
  r.delete('/:userId', json((req) => {
    const me = currentUser(req);
    const [a, b] = pair(me.id, intParam(req, 'userId'));
    ctx.db.run('DELETE FROM friendships WHERE a = ? AND b = ?', a, b);
    return { ok: true };
  }));

  return r;
}

export function userRoutes(ctx: Ctx): Router {
  const r = Router();
  r.get('/search', json((req) => {
    const me = currentUser(req);
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    // "amy#42" or "#42" finds that exact player.
    const tagged = /^(.*?)\s*#(\d+)$/.exec(q);
    if (tagged) {
      const row = ctx.db.one<UserRow>(
        `SELECT ${USER_COLUMNS} FROM users WHERE id = ? AND id != ?`, Number(tagged[2]), me.id,
      );
      const nameOk = !tagged[1] || row?.username.toLowerCase().startsWith(tagged[1].toLowerCase());
      return { users: row && nameOk ? [toUser(row)] : [] };
    }
    if (q.length < 2) return { users: [] };
    // Everyone with it in their name (names ignore case): exact matches first, then names
    // that start with it, then the rest.
    const esc = q.replace(/[%_\\]/g, (c) => '\\' + c);
    const rows = ctx.db.all<UserRow>(
      `SELECT ${USER_COLUMNS} FROM users WHERE username LIKE ? ESCAPE '\\' AND id != ?
       ORDER BY username = ? DESC, username LIKE ? ESCAPE '\\' DESC, length(username), username, id LIMIT 30`,
      `%${esc}%`, me.id, q, `${esc}%`,
    );
    return { users: rows.map(toUser) };
  }));

  // A player's card and the numbers on it.
  r.get('/:id/card', json((req): PlayerProfile => {
    const user = usersById(ctx.db, [intParam(req, 'id')]).values().next().value;
    if (!user) throw notFound('No such player');
    return { user, stats: profileStats(ctx, user.id) };
  }));
  return r;
}

interface Total {
  user_id: number;
  score: number;
  games: number;
}

/** Everyone's total for a date range, best first. */
function totals(ctx: Ctx, from: string, to: string, ids: number[] | null): Total[] {
  const userFilter = ids ? `AND user_id IN (${ids.map(() => '?').join(',')})` : '';
  return ctx.db.all<Total>(
    `SELECT user_id, SUM(score) AS score, COUNT(*) AS games FROM daily_plays
     WHERE finished_at IS NOT NULL AND day BETWEEN ? AND ? ${userFilter}
     GROUP BY user_id ORDER BY score DESC, games ASC, user_id ASC`,
    from, to, ...(ids ?? []),
  );
}

// How long the "Everyone" boards may be out of date. Friends boards are always live.
const GLOBAL_TTL: Record<LeaderboardPeriod, number> = { today: 30_000, week: 2 * 60_000, all: 10 * 60_000 };

export function leaderboardRoutes(ctx: Ctx): Router {
  const r = Router();
  r.get('/', json((req): Leaderboard => {
    const me = currentUser(req);
    const scope = (req.query.scope === 'global' ? 'global' : 'friends') as LeaderboardScope;
    const period = (['today', 'week', 'all'].includes(String(req.query.period)) ? req.query.period : 'today') as LeaderboardPeriod;
    const day = dayQuery(ctx, req.query.day);
    const from = period === 'today' ? day : period === 'week' ? addDays(day, -6) : '0000-00-00';

    const all = scope === 'global'
      ? cached(ctx, `lb|${from}|${day}`, GLOBAL_TTL[period], () => totals(ctx, from, day, null))
      : totals(ctx, from, day, [me.id, ...friendIds(ctx.db, me.id)]);

    // Standard competition ranking: ties share a rank (1, 2, 2, 4).
    const rankAt = (i: number) => {
      let j = i;
      while (j > 0 && all[j - 1].score === all[i].score) j--;
      return j + 1;
    };
    const top = all.slice(0, 100);
    const users = usersById(ctx.db, [...top.map((t) => t.user_id), me.id]);
    const rows: LeaderboardRow[] = top.map((t, i) => ({ rank: rankAt(i), user: users.get(t.user_id)!, score: t.score, games: t.games }));

    let mine: LeaderboardRow | null = null;
    let totalPlayers = all.length;
    const idx = all.findIndex((t) => t.user_id === me.id);
    if (idx >= 0) {
      mine = { rank: rankAt(idx), user: users.get(me.id)!, score: all[idx].score, games: all[idx].games };
    } else {
      // Not in a cached board yet (e.g. just finished): work out our own row live.
      const m = totals(ctx, from, day, [me.id])[0];
      if (m) {
        mine = { rank: all.filter((t) => t.score > m.score).length + 1, user: users.get(me.id)!, score: m.score, games: m.games };
        totalPlayers++;
      }
    }
    return { scope, period, day, rows, me: mine, totalPlayers };
  }));
  return r;
}

export function statsRoutes(ctx: Ctx): Router {
  const r = Router();

  r.get('/stats', json((req): Stats => {
    const me = currentUser(req);
    const today = dayQuery(ctx, req.query.day);
    const plays = ctx.db.all<{ day: string; score: number; words: string; total: number }>(
      `SELECT p.day, p.score, p.words, json_array_length(b.words) AS total
         FROM daily_plays p JOIN daily_boards b ON b.day = p.day
        WHERE p.user_id = ? AND p.finished_at IS NOT NULL ORDER BY p.day`,
      me.id,
    );
    let best = 0;
    let bestDay: string | null = null;
    let total = 0;
    let totalWords = 0;
    let longest: string | null = null;
    let longestDay: string | null = null;
    // Personal bests keep the first day they were set, so a tie isn't a new best.
    let share: PersonalBests['share'] = null;
    let mostWords: PersonalBests['words'] = null;
    let maxStreak = 0;
    let run = 0;
    let prev: string | null = null;
    const buckets = [
      { label: '0–9', min: 0 }, { label: '10–19', min: 10 }, { label: '20–29', min: 20 },
      { label: '30–39', min: 30 }, { label: '40–59', min: 40 }, { label: '60+', min: 60 },
    ];
    const distribution = buckets.map((b) => ({ label: b.label, count: 0 }));
    for (const p of plays) {
      total += p.score;
      if (p.score > best || bestDay === null) {
        best = p.score;
        bestDay = p.day;
      }
      const ws: string[] = JSON.parse(p.words);
      totalWords += ws.length;
      for (const w of ws) {
        if (!longest || w.length > longest.length) {
          longest = w;
          longestDay = p.day;
        }
      }
      const pct = p.total ? Math.round((ws.length / p.total) * 1000) / 10 : 0;
      if (!share || pct > share.value) share = { value: pct, found: ws.length, total: p.total, day: p.day };
      if (!mostWords || ws.length > mostWords.value) mostWords = { value: ws.length, day: p.day };
      run = prev && addDays(prev, 1) === p.day ? run + 1 : 1;
      maxStreak = Math.max(maxStreak, run);
      prev = p.day;
      let idx = 0;
      buckets.forEach((b, i) => { if (p.score >= b.min) idx = i; });
      distribution[idx].count++;
    }
    // The current streak is still alive if the last game was today or yesterday.
    let currentStreak = 0;
    const days = new Set(plays.map((p) => p.day));
    let d = days.has(today) ? today : addDays(today, -1);
    while (days.has(d)) {
      currentStreak++;
      d = addDays(d, -1);
    }
    const groupWins = ctx.db.one<{ n: number }>(`SELECT COUNT(*) AS n FROM matches WHERE winner_id = ? AND status = 'finished'`, me.id)!.n;

    // Your rarest find: the word the smallest share of players found, on a board others played too.
    const rare = ctx.db.one<{ word: string; n: number; players: number; day: string }>(
      `SELECT j.value AS word, c.n, b.players, p.day
         FROM daily_plays p
         JOIN daily_boards b ON b.day = p.day
         JOIN json_each(p.words) j
         JOIN daily_word_counts c ON c.day = p.day AND c.word = j.value
        WHERE p.user_id = ? AND p.finished_at IS NOT NULL AND b.players >= 2
        ORDER BY CAST(c.n AS REAL) / b.players, b.players DESC, length(j.value) DESC, p.day
        LIMIT 1`,
      me.id,
    );
    // A longer word found in a private match round counts too.
    for (const r of ctx.db.all<{ words: string }>('SELECT words FROM round_plays WHERE user_id = ? AND finished_at IS NOT NULL', me.id)) {
      for (const w of JSON.parse(r.words) as string[]) {
        if (!longest || w.length > longest.length) {
          longest = w;
          longestDay = null;
        }
      }
    }
    const round = ctx.db.one<{ score: number; round_id: number; name: string }>(
      `SELECT rp.score, rp.round_id, g.name
         FROM round_plays rp
         JOIN rounds r ON r.id = rp.round_id
         JOIN matches m ON m.id = r.match_id
         JOIN game_groups g ON g.id = m.group_id
        WHERE rp.user_id = ? AND r.status = 'resolved' AND rp.score > 0
        ORDER BY rp.score DESC, r.resolved_at LIMIT 1`,
      me.id,
    );
    const bests: PersonalBests = {
      score: bestDay ? { value: best, day: bestDay } : null,
      share,
      words: mostWords,
      rarest: rare ? { word: rare.word, pct: Math.round((rare.n / rare.players) * 1000) / 10, players: rare.players, day: rare.day } : null,
      longest: longest ? { word: longest, day: longestDay } : null,
      round: round ? { value: round.score, roundId: round.round_id, groupName: round.name } : null,
    };
    return {
      games: plays.length,
      totalScore: total,
      avgScore: plays.length ? Math.round((total / plays.length) * 10) / 10 : 0,
      bestScore: best,
      bestDay,
      currentStreak,
      maxStreak,
      totalWords,
      longestWord: longest,
      distribution,
      groupWins,
      bests,
      records: recordsFor(ctx, me.id),
    };
  }));

  r.get('/badges', json((req): { badges: Badge[]; sections: { id: string; name: string }[]; rules: number } => ({
    badges: badgesFor(ctx, currentUser(req).id),
    sections: sectionList,
    rules: RULES,
  })));

  r.post('/badges/reset', json((req) => {
    const me = currentUser(req);
    resetBadges(ctx, me.id);
    return { user: { ...me, card: null } };
  }));

  r.get('/card', json((req): Wardrobe => wardrobe(ctx, currentUser(req).id)));
  r.post('/card', json((req) => {
    const me = currentUser(req);
    return { user: { ...me, card: saveCard(ctx, me.id, req.body) } };
  }));

  r.get('/themes', json((req): { themes: ThemeUnlock[] } => ({ themes: themesFor(ctx, currentUser(req).id) })));

  // Random boards are made and scored on the phone; this only counts what they earned.
  // The board's words are worked out again here, so only real ones count.
  const randomLimit = rateLimit(120, 10 * 60_000, ctx.now);
  r.post('/random', randomLimit, json((req) => {
    const me = currentUser(req);
    const b = (req.body ?? {}) as { size?: unknown; seconds?: unknown; tiles?: unknown };
    const id = strField(req.body, 'id', { min: 4, max: 40 });
    const size = Number(b.size);
    const seconds = Number(b.seconds);
    if (size !== 4 && size !== 5) throw badRequest('Bad size');
    if (seconds !== 0 && seconds !== 90 && seconds !== 180) throw badRequest('Bad timer');
    const tiles = Array.isArray(b.tiles) ? b.tiles.map((t) => String(t).toUpperCase()) : [];
    const most = Math.max(0, ...tiles.map((t) => tiles.filter((x) => x === t).length));
    if (tiles.length !== size * size || most > 3 || !tiles.every((t) => /^([A-PR-Z]|QU)$/.test(t))) throw badRequest('Bad board');
    const board = { size, tiles, words: ctx.dict.solve(tiles, size), maxScore: 0 };
    const found = cleanWords(wordsField(req.body), new Set(board.words));
    const tries = cleanTries(triesField(req.body), board, []);
    const now = ctx.now();
    const at = Number((req.body as { at?: unknown }).at);
    const played = Number((req.body as { played?: unknown }).played ?? NaN);
    addRandomBoard(ctx, me.id, id, {
      // Boards can arrive late (played offline, or from before they were sent at all).
      at: at > now - 400 * 86_400_000 && at < now ? at : now,
      played: played >= 0 && played < seconds ? played : seconds,
    }, { kind: 'random', size, seconds, tiles, all: board.words, found, tries, times: cleanTimes(timesField(req.body), null, [...found, ...tries], seconds || 86_400) });
    return { ok: true, saved: seconds > 0 }; // saved: in the stats too
  }));

  r.get('/history', json((req) => {
    const me = currentUser(req);
    const today = dayQuery(ctx, req.query.day);
    const created = ctx.db.one<{ created_at: number }>('SELECT created_at FROM users WHERE id = ?', me.id)!.created_at;
    const first = ctx.db.one<{ day: string | null }>('SELECT MIN(day) AS day FROM daily_plays WHERE user_id = ?', me.id)!.day;
    let start = addDays(utcDay(created), -1);
    if (first && first < start) start = first;
    if (start < EPOCH_DAY) start = EPOCH_DAY;
    const end = today > addDays(utcDay(ctx.now()), 1) ? addDays(utcDay(ctx.now()), 1) : today;
    if (start < addDays(end, -365)) start = addDays(end, -365);

    const mine = new Map(
      ctx.db.all<{ day: string; score: number; words: string; finished_at: number | null }>(
        'SELECT day, score, words, finished_at FROM daily_plays WHERE user_id = ? AND day BETWEEN ? AND ?',
        me.id, start, end,
      ).map((p) => [p.day, p]),
    );
    const counts = new Map(
      ctx.db.all<{ day: string; n: number }>('SELECT day, players AS n FROM daily_boards WHERE day BETWEEN ? AND ?', start, end)
        .map((c) => [c.day, c.n]),
    );
    const days: HistoryDay[] = [];
    for (let d = end; d >= start; d = addDays(d, -1)) {
      const p = mine.get(d);
      const done = p && p.finished_at;
      days.push({
        day: d,
        number: dayNumber(d),
        score: done ? p.score : null,
        wordCount: done ? JSON.parse(p.words).length : null,
        players: counts.get(d) ?? 0,
      });
    }
    return { days };
  }));

  return r;
}
