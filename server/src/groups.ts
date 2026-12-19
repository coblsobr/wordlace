import { Router } from 'express';
import crypto from 'node:crypto';
import type {
  CurrentRound, GroupDetail, GroupSettings, GroupSummary, MatchDetail, MatchStatus, MyRoundState, PlaySession,
  RevealPlayer, RoundReveal, RoundSummary,
} from '../../shared/api.ts';
import {
  findPath, GROUP_SECONDS, GROUP_SIZES, GROUP_TARGETS, MAX_GROUP_MEMBERS, minWordLength, wordScore,
} from '../../shared/game.ts';
import { generateBoard } from './boards.ts';
import { areFriends, type Ctx, currentUser, usersById } from './context.ts';
import { maxScoreOf } from './dictionary.ts';
import { badRequest, conflict, forbidden, intParam, json, notFound, strField, triesField, wordsField } from './http.ts';
import { boardWordSet, cleanWords, makeSession, parseBoardRow, scoreOf, type StoredBoard } from './play.ts';

interface GroupRow {
  id: number;
  name: string;
  owner_id: number;
  invite_code: string;
  target_score: number;
  board_size: number;
  round_seconds: number;
  created_at: number;
}

interface MatchRow {
  id: number;
  group_id: number;
  status: MatchStatus;
  target_score: number;
  board_size: number;
  round_seconds: number;
  winner_id: number | null;
  created_at: number;
  finished_at: number | null;
}

interface RoundRow {
  id: number;
  match_id: number;
  number: number;
  size: number;
  tiles: string;
  words: string;
  max_score: number;
  status: 'open' | 'resolved';
  created_at: number;
  deadline_at: number;
  resolved_at: number | null;
}

interface PlayRow {
  round_id: number;
  user_id: number;
  started_at: number | null;
  finished_at: number | null;
  words: string;
  tries: string;
  raw_score: number;
  score: number;
  seen: number;
}

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function newInviteCode(ctx: Ctx): string {
  for (;;) {
    let code = '';
    for (let i = 0; i < 6; i++) code += CODE_CHARS[crypto.randomInt(CODE_CHARS.length)];
    if (!ctx.db.one('SELECT 1 FROM game_groups WHERE invite_code = ?', code)) return code;
  }
}

function readSettings(body: unknown, fallback?: GroupSettings): GroupSettings {
  const b = (body ?? {}) as Record<string, unknown>;
  const pickNum = <T extends readonly number[]>(v: unknown, allowed: T, def: number | undefined, name: string) => {
    if (v === undefined && def !== undefined) return def;
    const n = Number(v);
    if (!(allowed as readonly number[]).includes(n)) throw badRequest(`Bad ${name}`);
    return n;
  };
  return {
    targetScore: pickNum(b.targetScore, GROUP_TARGETS, fallback?.targetScore ?? 50, 'target score'),
    boardSize: pickNum(b.boardSize, GROUP_SIZES, fallback?.boardSize ?? 4, 'board size'),
    roundSeconds: pickNum(b.roundSeconds, GROUP_SECONDS, fallback?.roundSeconds ?? 180, 'round time'),
  };
}

function groupSettings(g: GroupRow): GroupSettings {
  return { targetScore: g.target_score, boardSize: g.board_size, roundSeconds: g.round_seconds };
}

function memberIds(ctx: Ctx, groupId: number): number[] {
  return ctx.db.all<{ user_id: number }>('SELECT user_id FROM group_members WHERE group_id = ? ORDER BY joined_at, user_id', groupId)
    .map((r) => r.user_id);
}

function getGroupFor(ctx: Ctx, groupId: number, userId: number): GroupRow {
  const g = ctx.db.one<GroupRow>(
    `SELECT g.* FROM game_groups g JOIN group_members m ON m.group_id = g.id WHERE g.id = ? AND m.user_id = ?`,
    groupId, userId,
  );
  if (!g) throw notFound('Private match not found');
  return g;
}

function activeMatch(ctx: Ctx, groupId: number): MatchRow | undefined {
  return ctx.db.one<MatchRow>(`SELECT * FROM matches WHERE group_id = ? AND status = 'active'`, groupId);
}

function latestMatch(ctx: Ctx, groupId: number): MatchRow | undefined {
  return activeMatch(ctx, groupId) ?? ctx.db.one<MatchRow>('SELECT * FROM matches WHERE group_id = ? ORDER BY id DESC LIMIT 1', groupId);
}

function currentRound(ctx: Ctx, matchId: number): RoundRow | undefined {
  return ctx.db.one<RoundRow>(`SELECT * FROM rounds WHERE match_id = ? AND status = 'open' ORDER BY number DESC LIMIT 1`, matchId);
}

function matchPlayers(ctx: Ctx, matchId: number) {
  return ctx.db.all<{ user_id: number; total: number; active: number }>(
    'SELECT user_id, total, active FROM match_players WHERE match_id = ? ORDER BY rowid',
    matchId,
  );
}

function roundBoard(r: RoundRow): StoredBoard {
  return parseBoardRow(r);
}

function createRound(ctx: Ctx, match: MatchRow, number: number): number {
  const seed = crypto.randomBytes(8).toString('hex');
  const b = generateBoard(`round|${seed}`, match.board_size, ctx.dict);
  const now = ctx.now();
  return ctx.db.run(
    `INSERT INTO rounds (match_id, number, size, tiles, words, max_score, status, created_at, deadline_at)
     VALUES (?, ?, ?, ?, ?, ?, 'open', ?, ?)`,
    match.id, number, b.size, JSON.stringify(b.tiles), JSON.stringify(b.words), maxScoreOf(b.words), now,
    now + ctx.config.roundDeadlineMs,
  ).lastId;
}

function getPlay(ctx: Ctx, roundId: number, userId: number): PlayRow | undefined {
  return ctx.db.one<PlayRow>('SELECT * FROM round_plays WHERE round_id = ? AND user_id = ?', roundId, userId);
}

function finalizePlay(ctx: Ctx, play: PlayRow) {
  if (play.finished_at) return;
  const words: string[] = JSON.parse(play.words);
  ctx.db.run(
    'UPDATE round_plays SET finished_at = ?, raw_score = ? WHERE round_id = ? AND user_id = ? AND finished_at IS NULL',
    ctx.now(), scoreOf(words), play.round_id, play.user_id,
  );
}

/**
 * Scores a round: any word found by two or more players is crossed off for
 * everyone, and each player keeps the points for the words only they found.
 */
function resolveRound(ctx: Ctx, round: RoundRow) {
  ctx.db.tx(() => {
    const fresh = ctx.db.one<RoundRow>('SELECT * FROM rounds WHERE id = ?', round.id)!;
    if (fresh.status !== 'open') return;
    const match = ctx.db.one<MatchRow>('SELECT * FROM matches WHERE id = ?', round.match_id)!;
    const players = matchPlayers(ctx, match.id).filter((p) => p.active);
    const now = ctx.now();

    for (const p of players) {
      const play = getPlay(ctx, round.id, p.user_id);
      if (!play) {
        ctx.db.run('INSERT INTO round_plays (round_id, user_id, finished_at) VALUES (?, ?, ?)', round.id, p.user_id, now);
      } else if (!play.finished_at) {
        finalizePlay(ctx, play);
      }
    }

    const plays = players.map((p) => getPlay(ctx, round.id, p.user_id)!);
    const counts = new Map<string, number>();
    for (const play of plays) for (const w of JSON.parse(play.words) as string[]) counts.set(w, (counts.get(w) ?? 0) + 1);

    for (const play of plays) {
      const words: string[] = JSON.parse(play.words);
      const score = words.filter((w) => counts.get(w) === 1).reduce((s, w) => s + wordScore(w), 0);
      ctx.db.run('UPDATE round_plays SET score = ?, raw_score = ? WHERE round_id = ? AND user_id = ?', score, scoreOf(words), round.id, play.user_id);
      ctx.db.run('UPDATE match_players SET total = total + ? WHERE match_id = ? AND user_id = ?', score, match.id, play.user_id);
    }
    ctx.db.run(`UPDATE rounds SET status = 'resolved', resolved_at = ? WHERE id = ?`, now, round.id);

    const standings = matchPlayers(ctx, match.id).filter((p) => p.active).sort((a, b) => b.total - a.total);
    const top = standings[0];
    const reached = top && top.total >= match.target_score && (standings.length < 2 || standings[1].total < top.total);
    if (reached) {
      ctx.db.run(`UPDATE matches SET status = 'finished', winner_id = ?, finished_at = ? WHERE id = ?`, top.user_id, now, match.id);
    } else {
      // Nobody has reached the target yet (or it's a tie at the top): keep going.
      createRound(ctx, match, fresh.number + 1);
    }
  });
}

/** Closes plays whose time ran out and resolves the round once everyone is done or the deadline passed. */
function refreshRound(ctx: Ctx, round: RoundRow): void {
  if (round.status !== 'open') return;
  const match = ctx.db.one<MatchRow>('SELECT * FROM matches WHERE id = ?', round.match_id)!;
  if (match.status !== 'active') return;
  const now = ctx.now();
  const players = matchPlayers(ctx, match.id).filter((p) => p.active);
  let allDone = true;
  for (const p of players) {
    const play = getPlay(ctx, round.id, p.user_id);
    if (play && !play.finished_at && play.started_at && now > play.started_at + match.round_seconds * 1000 + ctx.config.finalizeGraceMs) {
      finalizePlay(ctx, play);
      continue;
    }
    if (!play?.finished_at) allDone = false;
  }
  if (allDone || now > round.deadline_at) resolveRound(ctx, round);
}

function refreshMatch(ctx: Ctx, match: MatchRow | undefined) {
  if (!match || match.status !== 'active') return;
  const r = currentRound(ctx, match.id);
  if (r) refreshRound(ctx, r);
}

/** Finishes a match early if fewer than two players are left in it. */
function checkPlayersLeft(ctx: Ctx, matchId: number) {
  const match = ctx.db.one<MatchRow>('SELECT * FROM matches WHERE id = ?', matchId)!;
  if (match.status !== 'active') return;
  const active = matchPlayers(ctx, matchId).filter((p) => p.active);
  if (active.length >= 2) return refreshMatch(ctx, match);
  if (active.length === 1) {
    ctx.db.run(`UPDATE matches SET status = 'finished', winner_id = ?, finished_at = ? WHERE id = ?`, active[0].user_id, ctx.now(), matchId);
  } else {
    ctx.db.run(`UPDATE matches SET status = 'abandoned', finished_at = ? WHERE id = ?`, ctx.now(), matchId);
  }
}

/** Periodic job: resolves rounds whose deadline passed or whose players all timed out. */
export function sweepRounds(ctx: Ctx) {
  const rows = ctx.db.all<RoundRow>(
    `SELECT r.* FROM rounds r JOIN matches m ON m.id = r.match_id WHERE r.status = 'open' AND m.status = 'active' LIMIT 1000`,
  );
  for (const r of rows) refreshRound(ctx, r);
}

function unseenRound(ctx: Ctx, matchId: number, userId: number): number | null {
  const row = ctx.db.one<{ id: number }>(
    `SELECT r.id FROM rounds r JOIN round_plays p ON p.round_id = r.id
     WHERE r.match_id = ? AND r.status = 'resolved' AND p.user_id = ? AND p.seen = 0
     ORDER BY r.number DESC LIMIT 1`,
    matchId, userId,
  );
  return row?.id ?? null;
}

function myState(ctx: Ctx, match: MatchRow | undefined, userId: number): { state: MyRoundState; waitingOn: number; round: number } {
  if (!match) return { state: 'none', waitingOn: 0, round: 0 };
  if (unseenRound(ctx, match.id, userId)) {
    const last = ctx.db.one<{ number: number }>('SELECT MAX(number) AS number FROM rounds WHERE match_id = ?', match.id)!;
    return { state: 'reveal', waitingOn: 0, round: last.number };
  }
  const r = match.status === 'active' ? currentRound(ctx, match.id) : undefined;
  if (!r) return { state: 'none', waitingOn: 0, round: 0 };
  const players = matchPlayers(ctx, match.id).filter((p) => p.active);
  const plays = new Map(ctx.db.all<PlayRow>('SELECT * FROM round_plays WHERE round_id = ?', r.id).map((p) => [p.user_id, p]));
  const waitingOn = players.filter((p) => !plays.get(p.user_id)?.finished_at).length;
  if (!players.some((p) => p.user_id === userId)) return { state: 'none', waitingOn, round: r.number };
  const mine = plays.get(userId);
  const state: MyRoundState = !mine ? 'play' : mine.finished_at ? 'waiting' : 'playing';
  return { state, waitingOn, round: r.number };
}

function matchDetail(ctx: Ctx, match: MatchRow, userId: number): MatchDetail {
  const players = matchPlayers(ctx, match.id);
  const users = usersById(ctx.db, players.map((p) => p.user_id));
  const rounds = ctx.db.all<RoundRow>('SELECT * FROM rounds WHERE match_id = ? ORDER BY number', match.id);
  const allPlays = ctx.db.all<PlayRow>(
    'SELECT p.* FROM round_plays p JOIN rounds r ON r.id = p.round_id WHERE r.match_id = ?',
    match.id,
  );
  const summaries: RoundSummary[] = rounds.map((r) => ({
    id: r.id,
    number: r.number,
    status: r.status,
    scores: r.status === 'resolved'
      ? allPlays.filter((p) => p.round_id === r.id).map((p) => ({ userId: p.user_id, score: p.score }))
      : [],
  }));

  let current: CurrentRound | null = null;
  const open = match.status === 'active' ? rounds.find((r) => r.status === 'open') : undefined;
  if (open) {
    const plays = new Map(allPlays.filter((p) => p.round_id === open.id).map((p) => [p.user_id, p]));
    const active = players.filter((p) => p.active);
    const stateOf = (id: number) => {
      const p = plays.get(id);
      return !p ? 'waiting' as const : p.finished_at ? 'done' as const : 'playing' as const;
    };
    const inMatch = active.some((p) => p.user_id === userId);
    const mine = stateOf(userId);
    current = {
      id: open.id,
      number: open.number,
      deadlineAt: open.deadline_at,
      players: active.map((p) => ({ userId: p.user_id, state: stateOf(p.user_id) })),
      myState: !inMatch ? 'spectating' : mine === 'waiting' ? 'play' : mine === 'playing' ? 'playing' : 'waiting',
    };
  }

  return {
    id: match.id,
    status: match.status,
    settings: { targetScore: match.target_score, boardSize: match.board_size, roundSeconds: match.round_seconds },
    createdAt: match.created_at,
    finishedAt: match.finished_at,
    winnerId: match.winner_id,
    players: players.map((p) => ({ user: users.get(p.user_id)!, total: p.total, active: !!p.active })),
    rounds: summaries,
    current,
    unseenRoundId: unseenRound(ctx, match.id, userId),
  };
}

function groupSummary(ctx: Ctx, g: GroupRow, userId: number): GroupSummary {
  const ids = memberIds(ctx, g.id);
  const users = usersById(ctx.db, ids);
  const match = latestMatch(ctx, g.id);
  let m: GroupSummary['match'] = null;
  if (match) {
    const s = myState(ctx, match, userId);
    const players = matchPlayers(ctx, match.id).filter((p) => p.active).sort((a, b) => b.total - a.total);
    const leaderUsers = usersById(ctx.db, players.slice(0, 1).map((p) => p.user_id));
    m = {
      id: match.id,
      status: match.status,
      round: s.round,
      myState: s.state,
      waitingOn: s.waitingOn,
      leader: players[0] ? { user: leaderUsers.get(players[0].user_id)!, total: players[0].total } : null,
      targetScore: match.target_score,
    };
  }
  return { id: g.id, name: g.name, ownerId: g.owner_id, members: ids.map((id) => users.get(id)!), match: m };
}

function groupDetail(ctx: Ctx, g: GroupRow, userId: number): GroupDetail {
  const ids = memberIds(ctx, g.id);
  const users = usersById(ctx.db, ids);
  const wins = new Map(
    ctx.db.all<{ winner_id: number; n: number }>(
      `SELECT winner_id, COUNT(*) AS n FROM matches WHERE group_id = ? AND status = 'finished' GROUP BY winner_id`,
      g.id,
    ).map((r) => [r.winner_id, r.n]),
  );
  const match = latestMatch(ctx, g.id);
  const past = ctx.db.all<MatchRow & { rounds: number }>(
    `SELECT m.*, (SELECT COUNT(*) FROM rounds r WHERE r.match_id = m.id AND r.status = 'resolved') AS rounds
     FROM matches m WHERE m.group_id = ? AND m.status != 'active' ORDER BY m.id DESC LIMIT 20`,
    g.id,
  );
  const pastPlayers = past.map((m) => matchPlayers(ctx, m.id));
  const pastUsers = usersById(ctx.db, [...pastPlayers.flat().map((p) => p.user_id), ...past.map((m) => m.winner_id ?? 0)]);
  return {
    id: g.id,
    name: g.name,
    ownerId: g.owner_id,
    inviteCode: g.invite_code,
    settings: groupSettings(g),
    members: ids.map((id) => ({ ...users.get(id)!, wins: wins.get(id) ?? 0 })),
    match: match ? matchDetail(ctx, match, userId) : null,
    pastMatches: past.map((m, i) => ({
      id: m.id,
      status: m.status,
      winner: m.winner_id ? pastUsers.get(m.winner_id) ?? null : null,
      finishedAt: m.finished_at,
      rounds: m.rounds,
      standings: pastPlayers[i]
        .filter((p) => pastUsers.has(p.user_id))
        .sort((a, b) => b.total - a.total)
        .map((p) => ({ user: pastUsers.get(p.user_id)!, total: p.total })),
    })),
  };
}

function removeMember(ctx: Ctx, g: GroupRow, targetId: number) {
  ctx.db.tx(() => {
    ctx.db.run('DELETE FROM group_members WHERE group_id = ? AND user_id = ?', g.id, targetId);
    const match = activeMatch(ctx, g.id);
    if (match) {
      ctx.db.run('UPDATE match_players SET active = 0 WHERE match_id = ? AND user_id = ?', match.id, targetId);
      // Words from a round they hadn't finished scoring for no longer count against anyone.
      ctx.db.run(
        `DELETE FROM round_plays WHERE user_id = ? AND round_id IN (SELECT id FROM rounds WHERE match_id = ? AND status = 'open')`,
        targetId, match.id,
      );
      checkPlayersLeft(ctx, match.id);
    }
    const left = memberIds(ctx, g.id);
    if (left.length === 0) {
      ctx.db.run('DELETE FROM game_groups WHERE id = ?', g.id);
    } else if (g.owner_id === targetId) {
      ctx.db.run('UPDATE game_groups SET owner_id = ? WHERE id = ?', left[0], g.id);
    }
  });
}

function roundForPlayer(ctx: Ctx, roundId: number, userId: number) {
  const round = ctx.db.one<RoundRow>('SELECT * FROM rounds WHERE id = ?', roundId);
  if (!round) throw notFound('Round not found');
  const match = ctx.db.one<MatchRow>('SELECT * FROM matches WHERE id = ?', round.match_id)!;
  const group = ctx.db.one<GroupRow>('SELECT * FROM game_groups WHERE id = ?', match.group_id)!;
  const player = ctx.db.one<{ active: number }>('SELECT active FROM match_players WHERE match_id = ? AND user_id = ?', match.id, userId);
  const member = !!ctx.db.one('SELECT 1 FROM group_members WHERE group_id = ? AND user_id = ?', group.id, userId);
  if (!player && !member) throw notFound('Round not found');
  return { round, match, group, player };
}

function roundSession(ctx: Ctx, round: RoundRow, match: MatchRow, play: PlayRow): PlaySession {
  return makeSession({
    key: `round:${round.id}`,
    secret: ctx.config.secret,
    board: roundBoard(round),
    seconds: match.round_seconds,
    startedAt: play.started_at!,
    now: ctx.now(),
    words: JSON.parse(play.words),
    finished: !!play.finished_at,
  });
}

/** Non-words a player tried: traceable on the board, long enough, not real words; at most 60 kept. */
function cleanTries(sent: string[], board: StoredBoard, already: string[]): string[] {
  const valid = new Set(board.words);
  const min = minWordLength(board.size);
  const out = [...already];
  const seen = new Set(already);
  for (const w of sent) {
    if (out.length >= 60) break;
    if (seen.has(w) || valid.has(w) || w.length < min || w.length > 16 || !findPath(board.tiles, board.size, w)) continue;
    seen.add(w);
    out.push(w);
  }
  return out;
}

function saveRoundWords(ctx: Ctx, round: RoundRow, userId: number, sent: string[], sentTries: string[] = []): PlayRow {
  const play = getPlay(ctx, round.id, userId);
  if (!play || !play.started_at) throw conflict('Start the round first');
  if (play.finished_at || round.status !== 'open') return play;
  const board = roundBoard(round);
  const words = cleanWords(sent, boardWordSet(`round:${round.id}`, board), JSON.parse(play.words));
  const tries = cleanTries(sentTries, board, JSON.parse(play.tries ?? '[]'));
  ctx.db.run('UPDATE round_plays SET words = ?, tries = ? WHERE round_id = ? AND user_id = ?', JSON.stringify(words), JSON.stringify(tries), round.id, userId);
  return { ...play, words: JSON.stringify(words), tries: JSON.stringify(tries) };
}

export function groupRoutes(ctx: Ctx): Router {
  const r = Router();

  r.get('/', json((req) => {
    const me = currentUser(req);
    const groups = ctx.db.all<GroupRow>(
      `SELECT g.* FROM game_groups g JOIN group_members m ON m.group_id = g.id WHERE m.user_id = ? ORDER BY g.created_at DESC`,
      me.id,
    );
    for (const g of groups) refreshMatch(ctx, activeMatch(ctx, g.id));
    return { groups: groups.map((g) => groupSummary(ctx, g, me.id)) };
  }));

  r.post('/', json((req) => {
    const me = currentUser(req);
    const name = strField(req.body, 'name', { min: 1, max: 40 });
    const s = readSettings(req.body);
    const id = ctx.db.tx(() => {
      const gid = ctx.db.run(
        `INSERT INTO game_groups (name, owner_id, invite_code, target_score, board_size, round_seconds, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        name, me.id, newInviteCode(ctx), s.targetScore, s.boardSize, s.roundSeconds, ctx.now(),
      ).lastId;
      ctx.db.run('INSERT INTO group_members (group_id, user_id, joined_at) VALUES (?, ?, ?)', gid, me.id, ctx.now());
      return gid;
    });
    return groupDetail(ctx, ctx.db.one<GroupRow>('SELECT * FROM game_groups WHERE id = ?', id)!, me.id);
  }));

  r.post('/join', json((req) => {
    const me = currentUser(req);
    const code = strField(req.body, 'code').toUpperCase().replace(/[^A-Z0-9]/g, '');
    const g = ctx.db.one<GroupRow>('SELECT * FROM game_groups WHERE invite_code = ?', code);
    if (!g) throw notFound('No private match with that code');
    if (ctx.db.one('SELECT 1 FROM group_members WHERE group_id = ? AND user_id = ?', g.id, me.id)) return { id: g.id };
    if (memberIds(ctx, g.id).length >= MAX_GROUP_MEMBERS) throw conflict(`That private match is full (max ${MAX_GROUP_MEMBERS} players)`);
    ctx.db.run('INSERT INTO group_members (group_id, user_id, joined_at) VALUES (?, ?, ?)', g.id, me.id, ctx.now());
    return { id: g.id };
  }));

  r.get('/:id', json((req) => {
    const me = currentUser(req);
    const g = getGroupFor(ctx, intParam(req, 'id'), me.id);
    refreshMatch(ctx, activeMatch(ctx, g.id));
    return groupDetail(ctx, g, me.id);
  }));

  r.patch('/:id', json((req) => {
    const me = currentUser(req);
    const g = getGroupFor(ctx, intParam(req, 'id'), me.id);
    if (g.owner_id !== me.id) throw forbidden('Only the host can change settings');
    const body = req.body ?? {};
    const name = body.name !== undefined ? strField(body, 'name', { min: 1, max: 40 }) : g.name;
    const s = readSettings(body, groupSettings(g));
    ctx.db.run(
      'UPDATE game_groups SET name = ?, target_score = ?, board_size = ?, round_seconds = ? WHERE id = ?',
      name, s.targetScore, s.boardSize, s.roundSeconds, g.id,
    );
    return groupDetail(ctx, ctx.db.one<GroupRow>('SELECT * FROM game_groups WHERE id = ?', g.id)!, me.id);
  }));

  r.post('/:id/members', json((req) => {
    const me = currentUser(req);
    const g = getGroupFor(ctx, intParam(req, 'id'), me.id);
    const userId = Number((req.body ?? {}).userId);
    if (!Number.isInteger(userId)) throw badRequest('Bad userId');
    if (!areFriends(ctx.db, me.id, userId)) throw forbidden('You can only add your friends');
    if (ctx.db.one('SELECT 1 FROM group_members WHERE group_id = ? AND user_id = ?', g.id, userId)) return groupDetail(ctx, g, me.id);
    if (memberIds(ctx, g.id).length >= MAX_GROUP_MEMBERS) throw conflict(`Private matches can have up to ${MAX_GROUP_MEMBERS} players`);
    ctx.db.run('INSERT INTO group_members (group_id, user_id, joined_at) VALUES (?, ?, ?)', g.id, userId, ctx.now());
    return groupDetail(ctx, g, me.id);
  }));

  r.delete('/:id/members/:userId', json((req) => {
    const me = currentUser(req);
    const g = getGroupFor(ctx, intParam(req, 'id'), me.id);
    const target = intParam(req, 'userId');
    if (target !== me.id && g.owner_id !== me.id) throw forbidden('Only the host can remove players');
    removeMember(ctx, g, target);
    return { ok: true };
  }));

  r.post('/:id/matches', json((req) => {
    const me = currentUser(req);
    const g = getGroupFor(ctx, intParam(req, 'id'), me.id);
    const ids = memberIds(ctx, g.id);
    if (ids.length < 2) throw conflict('You need at least 2 players to start a game');
    ctx.db.tx(() => {
      if (activeMatch(ctx, g.id)) throw conflict('A game is already going');
      const now = ctx.now();
      const matchId = ctx.db.run(
        `INSERT INTO matches (group_id, status, target_score, board_size, round_seconds, created_at) VALUES (?, 'active', ?, ?, ?, ?)`,
        g.id, g.target_score, g.board_size, g.round_seconds, now,
      ).lastId;
      for (const id of ids) ctx.db.run('INSERT INTO match_players (match_id, user_id) VALUES (?, ?)', matchId, id);
      createRound(ctx, ctx.db.one<MatchRow>('SELECT * FROM matches WHERE id = ?', matchId)!, 1);
    });
    return groupDetail(ctx, g, me.id);
  }));

  r.post('/:id/matches/end', json((req) => {
    const me = currentUser(req);
    const g = getGroupFor(ctx, intParam(req, 'id'), me.id);
    if (g.owner_id !== me.id) throw forbidden('Only the host can end a game');
    const match = activeMatch(ctx, g.id);
    if (!match) throw conflict('No game is going');
    ctx.db.run(`UPDATE matches SET status = 'abandoned', finished_at = ? WHERE id = ?`, ctx.now(), match.id);
    return groupDetail(ctx, g, me.id);
  }));

  return r;
}

export function roundRoutes(ctx: Ctx): Router {
  const r = Router();

  r.post('/:id/start', json((req): PlaySession => {
    const me = currentUser(req);
    const { round, match, player } = roundForPlayer(ctx, intParam(req, 'id'), me.id);
    if (!player?.active) throw forbidden("You're not playing in this game");
    let play = getPlay(ctx, round.id, me.id);
    if (!play) {
      if (round.status !== 'open' || match.status !== 'active') throw conflict('This round is over');
      ctx.db.run('INSERT OR IGNORE INTO round_plays (round_id, user_id, started_at) VALUES (?, ?, ?)', round.id, me.id, ctx.now());
      play = getPlay(ctx, round.id, me.id)!;
    } else if (!play.started_at) {
      throw conflict('This round is over');
    }
    return roundSession(ctx, round, match, play);
  }));

  r.post('/:id/words', json((req) => {
    const me = currentUser(req);
    const { round } = roundForPlayer(ctx, intParam(req, 'id'), me.id);
    const play = saveRoundWords(ctx, round, me.id, wordsField(req.body), triesField(req.body));
    return { words: JSON.parse(play.words) as string[], finished: !!play.finished_at };
  }));

  r.post('/:id/finish', json((req) => {
    const me = currentUser(req);
    const { round } = roundForPlayer(ctx, intParam(req, 'id'), me.id);
    const play = saveRoundWords(ctx, round, me.id, wordsField(req.body), triesField(req.body));
    finalizePlay(ctx, play);
    refreshRound(ctx, ctx.db.one<RoundRow>('SELECT * FROM rounds WHERE id = ?', round.id)!);
    return { ok: true };
  }));

  r.post('/:id/seen', json((req) => {
    const me = currentUser(req);
    const id = intParam(req, 'id');
    roundForPlayer(ctx, id, me.id);
    const rnd = ctx.db.one<RoundRow>('SELECT * FROM rounds WHERE id = ?', id)!;
    // Watching a round's reveal also counts as seeing every earlier round.
    ctx.db.run(
      `UPDATE round_plays SET seen = 1 WHERE user_id = ? AND round_id IN (SELECT id FROM rounds WHERE match_id = ? AND number <= ?)`,
      me.id, rnd.match_id, rnd.number,
    );
    return { ok: true };
  }));

  r.get('/:id', json((req): RoundReveal => {
    const me = currentUser(req);
    let { round, match, group } = roundForPlayer(ctx, intParam(req, 'id'), me.id);
    refreshRound(ctx, round);
    round = ctx.db.one<RoundRow>('SELECT * FROM rounds WHERE id = ?', round.id)!;
    match = ctx.db.one<MatchRow>('SELECT * FROM matches WHERE id = ?', match.id)!;

    const resolved = round.status === 'resolved';
    const mp = matchPlayers(ctx, match.id);
    const plays = new Map(ctx.db.all<PlayRow>('SELECT * FROM round_plays WHERE round_id = ?', round.id).map((p) => [p.user_id, p]));
    // Running totals up to and including this round.
    const totals = new Map(
      ctx.db.all<{ user_id: number; total: number }>(
        `SELECT p.user_id, SUM(p.score) AS total FROM round_plays p JOIN rounds r ON r.id = p.round_id
         WHERE r.match_id = ? AND r.number <= ? AND r.status = 'resolved' GROUP BY p.user_id`,
        match.id, round.number,
      ).map((t) => [t.user_id, t.total]),
    );
    // Once resolved, show exactly the players who were scored; before that, everyone still in the match.
    const shown = resolved ? mp.filter((p) => plays.has(p.user_id)) : mp.filter((p) => p.active);
    const users = usersById(ctx.db, shown.map((p) => p.user_id));
    const wordsOf = (id: number): string[] => JSON.parse(plays.get(id)?.words ?? '[]');
    const finders = new Map<string, number[]>();
    if (resolved) for (const p of shown) for (const w of wordsOf(p.user_id)) finders.set(w, [...(finders.get(w) ?? []), p.user_id]);

    const players: RevealPlayer[] = shown.map((p) => {
      const play = plays.get(p.user_id);
      const visible = resolved || p.user_id === me.id;
      const words = visible ? wordsOf(p.user_id) : [];
      const score = resolved ? play?.score ?? 0 : 0;
      const after = totals.get(p.user_id) ?? 0;
      return {
        user: users.get(p.user_id)!,
        missed: resolved && !play?.started_at,
        words: words.map((w) => ({
          word: w,
          points: wordScore(w),
          sharedWith: (finders.get(w) ?? []).filter((id) => id !== p.user_id),
        })),
        rawScore: visible ? scoreOf(words) : 0,
        score,
        totalBefore: resolved ? after - score : after,
        totalAfter: after,
      };
    });
    const next = ctx.db.one<{ id: number }>('SELECT id FROM rounds WHERE match_id = ? AND number = ?', match.id, round.number + 1);
    const board = roundBoard(round);
    // Non-words two or more players tried (only once everyone's played).
    const triedBy = new Map<string, number[]>();
    if (resolved) {
      for (const p of shown) {
        for (const w of JSON.parse(plays.get(p.user_id)?.tries ?? '[]') as string[]) triedBy.set(w, [...(triedBy.get(w) ?? []), p.user_id]);
      }
    }
    const sharedTries = [...triedBy]
      .filter(([, by]) => by.length >= 2)
      .sort(([a, x], [b, y]) => y.length - x.length || b.length - a.length || a.localeCompare(b))
      .map(([word, by]) => ({ word, by }));
    return {
      id: round.id,
      number: round.number,
      groupId: group.id,
      groupName: group.name,
      matchId: match.id,
      status: round.status,
      board: { size: board.size, tiles: board.tiles },
      minLength: minWordLength(board.size),
      totalWords: board.words.length,
      maxScore: board.maxScore,
      players,
      sharedTries,
      match: { status: match.status, targetScore: match.target_score, winnerId: match.winner_id, nextRoundId: next?.id ?? null },
    };
  }));

  return r;
}
