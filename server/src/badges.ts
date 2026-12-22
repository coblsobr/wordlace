// Works out each player's achievements from the games already saved (daily boards and private
// matches) whenever someone asks for them, plus a small running tally for random boards,
// which aren't saved in full. What's stored is a high-water mark: an achievement is never taken away or
// counted down (e.g. if someone else later finds your "only you" word).
import type { Badge, PlayerCard, PlayerProfile, ThemeUnlock, Wardrobe } from '../../shared/api.ts';
import { addDays, totalScore } from '../../shared/game.ts';
import {
  ACHIEVEMENTS, BY_ID, boardHits, DEFAULT_CARD, type Facts, FREE_EMBLEMS, FREE_STYLES, FREE_TITLES, type MatchFact, type PlayedBoard,
  type RoundFact, type SavedCard, SECTIONS, titleText,
} from './achievements.ts';
import { type Ctx, friendIds, readCard } from './context.ts';
import { badRequest } from './http.ts';
import { saveRandomGame } from './records.ts';

// ------------------------------------------------------------------ facts

/** Timed random boards: how many, their totals, and how often each achievement was earned on one. */
interface RandomTally {
  games: number;
  words: number;
  points: number;
  letters: string;
  hits: Record<string, number>;
  /** Ids of the latest boards counted, so one sent twice only counts once. */
  recent: string[];
}

function randomTally(ctx: Ctx, userId: number): RandomTally {
  const row = ctx.db.one<{ data: string }>('SELECT data FROM random_tallies WHERE user_id = ?', userId);
  return { games: 0, words: 0, points: 0, letters: '', hits: {}, recent: [], ...(row ? JSON.parse(row.data) : {}) };
}

/** When this player last reset their achievements: only what they've done since counts. */
const badgesFrom = (ctx: Ctx, userId: number) => ctx.db.one<{ badges_from: number }>('SELECT badges_from FROM users WHERE id = ?', userId)?.badges_from ?? 0;

/** Counts a finished random board (already checked against its real words). One with no timer
    only counts for the achievements that allow it, not toward any totals. */
export function addRandomBoard(ctx: Ctx, userId: number, id: string, when: { at: number; played: number }, board: PlayedBoard) {
  ctx.db.tx(() => {
    if (board.seconds) saveRandomGame(ctx, userId, id, when.at, when.played, board);
    const t = randomTally(ctx, userId);
    if (t.recent.includes(id) || when.at < badgesFrom(ctx, userId)) return;
    if (board.seconds) {
      t.games++;
      t.words += board.found.length;
      t.points += totalScore(board.found);
      t.letters = [...new Set([...t.letters, ...board.found.map((w) => w[0])])].join('');
    }
    for (const h of boardHits(board)) t.hits[h] = (t.hits[h] ?? 0) + 1;
    t.recent = [id, ...t.recent].slice(0, 100);
    ctx.db.run('INSERT INTO random_tallies (user_id, data) VALUES (?, ?) ON CONFLICT (user_id) DO UPDATE SET data = excluded.data', userId, JSON.stringify(t));
  });
}

// Finished boards never change, so what each one earned is worked out once per server run.
const hitCache = new Map<string, string[]>();
function cachedHits(ctx: Ctx, key: string, board: () => PlayedBoard): string[] {
  const k = `${ctx.config.secret.slice(0, 8)}|${key}`;
  let hits = hitCache.get(k);
  if (!hits) {
    hits = boardHits(board());
    if (hitCache.size > 20_000) hitCache.clear();
    hitCache.set(k, hits);
  }
  return hits;
}

/** Everything the achievement checks need to know, and how often each per-board one was earned. */
function gather(ctx: Ctx, userId: number): { facts: Facts; hits: Map<string, number> } {
  const hits = new Map<string, number>();
  const add = (ids: string[]) => ids.forEach((id) => hits.set(id, (hits.get(id) ?? 0) + 1));
  const vocab = new Set<string>();
  const random = randomTally(ctx, userId);
  const from = badgesFrom(ctx, userId);
  const letters = new Set(random.letters);
  let words = random.words;
  let points = random.points;
  const tally = (found: string[]) => {
    words += found.length;
    points += totalScore(found);
    for (const w of found) {
      vocab.add(w);
      letters.add(w[0]);
    }
  };
  for (const [id, n] of Object.entries(random.hits)) hits.set(id, n);

  // Daily boards.
  const plays = ctx.db.all<{ day: string; score: number; words: string; tries: string; times: string | null; size: number; tiles: string; all_words: string }>(
    `SELECT p.day, p.score, p.words, p.tries, p.times, b.size, b.tiles, b.words AS all_words
       FROM daily_plays p JOIN daily_boards b ON b.day = p.day
      WHERE p.user_id = ? AND p.finished_at >= ? ORDER BY p.day`,
    userId, from,
  );
  const runs: number[] = [];
  let prev: string | null = null;
  for (const p of plays) {
    if (prev && addDays(prev, 1) === p.day) runs[runs.length - 1]++;
    else runs.push(1);
    prev = p.day;
    const found: string[] = JSON.parse(p.words);
    tally(found);
    add(cachedHits(ctx, `d|${userId}|${p.day}`, () => ({
      kind: 'daily', size: p.size, seconds: 180, tiles: JSON.parse(p.tiles), all: JSON.parse(p.all_words), found,
      tries: JSON.parse(p.tries), times: p.times ? JSON.parse(p.times) : null,
    })));
  }

  // Private match rounds, with everyone's words so crossed-off ones can be counted.
  const roundPlays = ctx.db.all<{
    round_id: number; match_id: number; user_id: number; words: string; tries: string; times: string | null; score: number;
    size: number; seconds: number; tiles: string; all_words: string; status: string; started_at: number | null; finished_at: number | null;
  }>(
    `SELECT rp.round_id, r.match_id, rp.user_id, rp.words, rp.tries, rp.times, rp.score, r.size, m.round_seconds AS seconds, r.tiles,
            r.words AS all_words, r.status, rp.started_at, rp.finished_at
       FROM round_plays rp JOIN rounds r ON r.id = rp.round_id JOIN matches m ON m.id = r.match_id
      WHERE r.id IN (SELECT round_id FROM round_plays WHERE user_id = ? AND started_at IS NOT NULL AND finished_at >= ?)
      ORDER BY r.match_id, r.number`,
    userId, from,
  );
  const byRound = new Map<number, typeof roundPlays>();
  for (const p of roundPlays) byRound.set(p.round_id, [...(byRound.get(p.round_id) ?? []), p]);
  const rounds: RoundFact[] = [];
  for (const [id, all] of byRound) {
    const mine = all.find((p) => p.user_id === userId)!;
    const found: string[] = JSON.parse(mine.words);
    const tries: string[] = JSON.parse(mine.tries);
    tally(found);
    add(cachedHits(ctx, `r|${userId}|${id}`, () => ({
      kind: 'match', size: mine.size, seconds: mine.seconds, tiles: JSON.parse(mine.tiles), all: JSON.parse(mine.all_words), found, tries,
      times: mine.times ? JSON.parse(mine.times) : null,
    })));
    if (mine.status !== 'resolved') continue;
    const others = all.filter((p) => p.user_id !== userId).map((p) => ({ words: new Set(JSON.parse(p.words) as string[]), tries: new Set(JSON.parse(p.tries) as string[]) }));
    rounds.push({
      score: mine.score,
      words: found.length,
      crossed: found.filter((w) => others.some((o) => o.words.has(w))).length,
      others: Math.max(0, ...others.map((o) => o.words.size)),
      sharedTry: tries.some((w) => others.some((o) => o.tries.has(w))),
    });
  }

  // Finished games.
  const mine = `SELECT match_id FROM match_players WHERE user_id = ? AND active = 1`;
  const totals = ctx.db.all<{ match_id: number; user_id: number; total: number; winner_id: number | null; target: number }>(
    `SELECT mp.match_id, mp.user_id, mp.total, m.winner_id, m.target_score AS target
       FROM match_players mp JOIN matches m ON m.id = mp.match_id
      WHERE m.status = 'finished' AND m.finished_at >= ? AND mp.match_id IN (${mine}) ORDER BY mp.match_id, mp.user_id = ? DESC, mp.user_id`,
    from, userId, userId,
  );
  const scores = new Map(
    ctx.db.all<{ match_id: number; number: number; user_id: number; score: number }>(
      `SELECT r.match_id, r.number, rp.user_id, rp.score FROM round_plays rp JOIN rounds r ON r.id = rp.round_id
        WHERE r.status = 'resolved' AND r.match_id IN (${mine})`,
      userId,
    ).map((s) => [`${s.match_id}|${s.number}|${s.user_id}`, s.score]),
  );
  const byMatch = new Map<number, typeof totals>();
  for (const t of totals) byMatch.set(t.match_id, [...(byMatch.get(t.match_id) ?? []), t]);
  const matches: MatchFact[] = [...byMatch].map(([id, players]) => {
    const perRound: number[][] = [];
    for (let n = 1; players.some((p) => scores.has(`${id}|${n}|${p.user_id}`)); n++) perRound.push(players.map((p) => scores.get(`${id}|${n}|${p.user_id}`) ?? 0));
    return { won: players[0].winner_id === userId, totals: players.map((p) => p.total), target: players[0].target, rounds: perRound };
  });

  // Words only you found, on daily boards someone else finished too.
  const only = ctx.db.all<{ n: number; players: number }>(
    `SELECT COUNT(*) AS n, b.players FROM daily_plays p
       JOIN daily_boards b ON b.day = p.day
       JOIN json_each(p.words) j
       JOIN daily_word_counts c ON c.day = p.day AND c.word = j.value AND c.n = 1
      WHERE p.user_id = ? AND p.finished_at >= ? AND b.players >= 2 GROUP BY p.day`,
    userId, from,
  );
  const friends = friendIds(ctx.db, userId);
  const topDays = friends.length
    ? ctx.db.one<{ n: number }>(
        `SELECT COUNT(*) AS n FROM daily_plays p
          WHERE p.user_id = ? AND p.finished_at >= ?
            AND p.score > (SELECT MAX(q.score) FROM daily_plays q
                            WHERE q.day = p.day AND q.finished_at IS NOT NULL AND q.user_id IN (SELECT value FROM json_each(?)))`,
        userId, from, JSON.stringify(friends),
      )!.n
    : 0;

  return {
    hits,
    facts: {
      days: plays.map((p) => ({ day: p.day, score: p.score })),
      runs,
      onlyYouDays: only.length,
      onlyFiveDays: only.filter((o) => o.n >= 5 && o.players >= 3).length,
      topDays,
      friends: ctx.db.one<{ n: number }>(`SELECT COUNT(*) AS n FROM friendships WHERE (a = ? OR b = ?) AND status = 'accepted' AND created_at >= ?`, userId, userId, from)!.n,
      hosted: ctx.db.one<{ n: number }>('SELECT COUNT(*) AS n FROM game_groups WHERE owner_id = ? AND created_at >= ?', userId, from)!.n,
      wins: ctx.db.one<{ n: number }>(`SELECT COUNT(*) AS n FROM matches WHERE winner_id = ? AND status = 'finished' AND finished_at >= ?`, userId, from)!.n,
      matches,
      rounds,
      words,
      points,
      randoms: random.games,
      vocab: vocab.size,
      letters,
      hits,
    },
  };
}

/** Every achievement, earned or not, with how many times; saves any new or higher counts. */
export function badgesFor(ctx: Ctx, userId: number): Badge[] {
  const stored = new Map(
    ctx.db.all<{ badge: string; earned_at: number; count: number }>('SELECT badge, earned_at, count FROM user_badges WHERE user_id = ?', userId)
      .map((r) => [r.badge, r]),
  );
  const { facts, hits } = gather(ctx, userId);
  const now = ctx.now();
  let earned = 0;
  const out: Badge[] = [];
  ctx.db.tx(() => {
    for (const a of ACHIEVEMENTS) {
      const row = stored.get(a.id);
      const counted = a.collect ? (earned >= a.collect ? 1 : 0) : a.count ? a.count(facts) : Math.floor((hits.get(a.id) ?? 0) / (a.need ?? 1));
      let count = row?.count ?? 0;
      let at = row?.earned_at ?? null;
      if (counted > count) {
        if (row) ctx.db.run('UPDATE user_badges SET count = ? WHERE user_id = ? AND badge = ?', counted, userId, a.id);
        else ctx.db.run('INSERT OR IGNORE INTO user_badges (user_id, badge, earned_at, count) VALUES (?, ?, ?, ?)', userId, a.id, now, counted);
        count = counted;
        at ??= now;
      }
      if (count > 0 && !a.collect) earned++;
      const badge: Badge = {
        id: a.id, section: a.section, name: a.name, description: a.description, mark: a.mark, earnedAt: count > 0 ? at : null, count,
        unlocks: { title: a.title, ...(a.emblem && { emblem: a.emblem }), ...(a.style && { style: a.style }), ...(a.theme && { theme: a.theme }) },
      };
      if (count === 0) {
        if (a.collect) badge.progress = { have: Math.min(earned, a.collect), need: a.collect };
        else if (a.progress) badge.progress = a.progress(facts);
        else if (a.need) badge.progress = { have: hits.get(a.id) ?? 0, need: a.need };
      }
      out.push(badge);
    }
  });
  return out;
}

export const sectionList = SECTIONS;

/** Starts this player's achievements over: everything they unlock is locked again, and only games
    from now on count. Their games, stats and history stay as they are. */
export function resetBadges(ctx: Ctx, userId: number) {
  ctx.db.tx(() => {
    const now = ctx.now();
    const tally = randomTally(ctx, userId);
    ctx.db.run(
      'INSERT INTO badge_resets (user_id, at, data) VALUES (?, ?, ?) ON CONFLICT (user_id, at) DO NOTHING', userId, now,
      JSON.stringify({
        badges: ctx.db.all('SELECT badge, earned_at, count FROM user_badges WHERE user_id = ?', userId),
        tally, card: savedCard(ctx, userId), from: badgesFrom(ctx, userId),
      }),
    );
    ctx.db.run('DELETE FROM user_badges WHERE user_id = ?', userId);
    // (Still remembering the latest boards, so one sent again doesn't count as new.)
    ctx.db.run('UPDATE random_tallies SET data = ? WHERE user_id = ?', JSON.stringify({ recent: tally.recent }), userId);
    ctx.db.run('UPDATE users SET badges_from = ?, card = NULL WHERE id = ?', now, userId);
  });
}

/** The themes that have to be unlocked: whether you have each, and how to get it. */
export function themesFor(ctx: Ctx, userId: number): ThemeUnlock[] {
  return badgesFor(ctx, userId)
    .filter((b) => b.unlocks.theme)
    .map((b) => ({ id: b.unlocks.theme!, unlocked: b.count > 0, by: { name: b.name, description: b.description }, ...(b.progress && { progress: b.progress }), ...(b.earnedAt && { at: b.earnedAt }) }));
}

// ------------------------------------------------------------------ player cards

function earnedIds(ctx: Ctx, userId: number): Set<string> {
  return new Set(ctx.db.all<{ badge: string }>('SELECT badge FROM user_badges WHERE user_id = ? AND count > 0', userId).map((r) => r.badge));
}

function savedCard(ctx: Ctx, userId: number): SavedCard {
  const row = ctx.db.one<{ card: string | null }>('SELECT card FROM users WHERE id = ?', userId);
  const card: SavedCard = { ...DEFAULT_CARD, ...(row?.card ? JSON.parse(row.card) : {}) };
  return titleText(card.title) ? card : { ...card, title: DEFAULT_CARD.title };
}

/** Every title, emblem and background, whether you have it, and how to get it. */
export function wardrobe(ctx: Ctx, userId: number): Wardrobe {
  badgesFor(ctx, userId); // anything just earned is ready to use
  const mine = earnedIds(ctx, userId);
  const from = (a: (typeof ACHIEVEMENTS)[number]) => ({ unlocked: mine.has(a.id), by: { name: a.name, description: a.description } });
  const free = { unlocked: true, by: null };
  return {
    card: savedCard(ctx, userId),
    titles: [...Object.entries(FREE_TITLES).map(([id, text]) => ({ id, text, ...free })), ...ACHIEVEMENTS.map((a) => ({ id: a.id, text: a.title, ...from(a) }))],
    emblems: [...FREE_EMBLEMS.map((id) => ({ id, ...free })), ...ACHIEVEMENTS.filter((a) => a.emblem).map((a) => ({ id: a.emblem!, ...from(a) }))],
    styles: [...FREE_STYLES.map((id) => ({ id, ...free })), ...ACHIEVEMENTS.filter((a) => a.style).map((a) => ({ id: a.style!, ...from(a) }))],
  };
}

/** Saves a card made only of pieces this player has unlocked. */
export function saveCard(ctx: Ctx, userId: number, body: unknown): PlayerCard {
  const next = { ...savedCard(ctx, userId) };
  const b = (body ?? {}) as Record<string, unknown>;
  for (const k of ['title', 'emblem', 'style'] as const) if (typeof b[k] === 'string') next[k] = b[k];
  const mine = earnedIds(ctx, userId);
  const has = (ok: (a: (typeof ACHIEVEMENTS)[number]) => boolean) => ACHIEVEMENTS.some((a) => ok(a) && mine.has(a.id));
  // (Only what's being changed: a piece already on the card stays, even if its achievement has since been replaced.)
  if ('title' in b && !(next.title in FREE_TITLES) && !(BY_ID.has(next.title) && mine.has(next.title))) throw badRequest("You haven't unlocked that title yet");
  if ('emblem' in b && !FREE_EMBLEMS.includes(next.emblem) && !has((a) => a.emblem === next.emblem)) throw badRequest("You haven't unlocked that emblem yet");
  if ('style' in b && !FREE_STYLES.includes(next.style) && !has((a) => a.style === next.style)) throw badRequest("You haven't unlocked that background yet");
  const json = JSON.stringify({ title: next.title, emblem: next.emblem, style: next.style });
  ctx.db.run('UPDATE users SET card = ? WHERE id = ?', json, userId);
  return readCard(json)!;
}

/** The numbers along the bottom of a player's card. */
export function profileStats(ctx: Ctx, userId: number): PlayerProfile['stats'] {
  badgesFor(ctx, userId); // count anything earned since they last looked
  const days = ctx.db.all<{ day: string; score: number }>('SELECT day, score FROM daily_plays WHERE user_id = ? AND finished_at IS NOT NULL ORDER BY day', userId);
  let run = 0;
  let streak = 0;
  days.forEach((d, i) => {
    run = i && addDays(days[i - 1].day, 1) === d.day ? run + 1 : 1;
    streak = Math.max(streak, run);
  });
  return {
    games: days.length,
    best: Math.max(0, ...days.map((d) => d.score)),
    streak,
    wins: ctx.db.one<{ n: number }>(`SELECT COUNT(*) AS n FROM matches WHERE winner_id = ? AND status = 'finished'`, userId)!.n,
    earned: [...earnedIds(ctx, userId)].filter((id) => BY_ID.has(id)).length,
    of: ACHIEVEMENTS.length,
  };
}
