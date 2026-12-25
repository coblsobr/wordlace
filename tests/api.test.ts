import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { createApp } from '../server/src/app.ts';
import { DEFAULT_THEME, THEMES } from '../app/src/theme.ts';
import { EMBLEMS } from '../app/src/cards/emblems.ts';
import { STYLES } from '../app/src/cards/styles.ts';
import { ACHIEVEMENTS, boardHits, type Facts, FREE_EMBLEMS, FREE_STYLES, type PlayedBoard } from '../server/src/achievements.ts';
import type { Ctx } from '../server/src/context.ts';
import { Db } from '../server/src/db.ts';
import { loadDictionary } from '../server/src/dictionary.ts';
import { isOffensiveName } from '../server/src/names.ts';
import type {
  AuthResponse, Badge, MeResponse, DailyResults, DailyStatus, FriendsList, GroupDetail, GroupSummary, Leaderboard, PlaySession, PlayerProfile, RoundReveal, Stats, ThemeUnlock, Wardrobe,
} from '../shared/api.ts';
import { couldBeBoard, generateBoard } from '../shared/boards.ts';
import { findPath, hashWord, wordScore } from '../shared/game.ts';

let server: Server;
let base = '';
let clock = Date.parse('2026-12-13T15:00:00Z');
const TODAY = '2026-12-13';
const dict = loadDictionary();

const ctx: Ctx = {
  db: new Db(':memory:'),
  dict,
  config: { secret: 'test-secret', roundDeadlineMs: 24 * 3600_000, finalizeGraceMs: 90_000 },
  now: () => clock,
};

before(async () => {
  server = createApp(ctx).listen(0);
  // Some tests keep the CPU busy for a while (rolling thousands of boards); don't drop idle connections meanwhile.
  server.keepAliveTimeout = 120_000;
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
after(() => server.close());

async function call<T = any>(token: string | null, method: string, path: string, body?: unknown): Promise<{ status: number; data: T }> {
  const res = await fetch(base + '/api' + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: res.status, data: (await res.json()) as T };
}

async function ok<T = any>(token: string | null, method: string, path: string, body?: unknown): Promise<T> {
  const r = await call<T>(token, method, path, body);
  assert.ok(r.status < 300, `${method} ${path} -> ${r.status} ${JSON.stringify(r.data)}`);
  return r.data;
}

async function signup(username: string) {
  return ok<AuthResponse>(null, 'POST', '/auth/register', { username });
}

test('accounts: just a username, tied to the phone', async () => {
  const a = await signup('Ada');
  assert.equal(a.user.username, 'Ada');
  assert.ok(a.token.length > 20);
  const twin = await signup('ada');
  assert.notEqual(twin.user.id, a.user.id, 'names can repeat: two players called Ada');
  assert.equal((await call(null, 'POST', '/auth/register', { username: 'x' })).status, 400);
  // ...but not slurs or profanity (more cases in the name check test below).
  assert.equal((await call(null, 'POST', '/auth/register', { username: 'xX_sh1t_Xx' })).status, 400);
  assert.equal((await call(null, 'GET', '/daily/' + TODAY)).status, 401);
  assert.equal((await call('not-a-real-token', 'GET', '/auth/me')).status, 401);
  assert.equal((await ok<MeResponse>(a.token, 'GET', '/auth/me')).user.id, a.user.id);
  // There's no way to sign in from elsewhere: no passwords, no codes.
  assert.equal((await call(null, 'POST', '/auth/recover', { code: 'AAAA-BBBB-CCCC-DDDD' })).status, 401);
  assert.equal((await call(null, 'POST', '/auth/login', { username: 'Ada' })).status, 401);

  // Renaming.
  await signup('Bob_taken');
  assert.equal((await ok<{ user: { username: string } }>(a.token, 'POST', '/auth/username', { username: 'bob_TAKEN' })).user.username, 'bob_TAKEN');
  assert.equal((await call(a.token, 'POST', '/auth/username', { username: 'shithead' })).status, 400);
  const renamed = await ok<{ user: { username: string } }>(a.token, 'POST', '/auth/username', { username: 'Ada_L' });
  assert.equal(renamed.user.username, 'Ada_L');
  assert.equal((await ok<MeResponse>(a.token, 'GET', '/auth/me')).user.username, 'Ada_L');
});

test('the name check blocks slurs and profanity, not innocent names', () => {
  for (const bad of ['fuck_it', 'xX_sh1t_Xx', 'BigDick', 'big_dick', 'dick99', 'd1ck', 'n1gg4', 'tits', 'a55', 'nazi_88']) {
    assert.ok(isOffensiveName(bad), bad);
  }
  for (const fine of ['Assassin', 'Dickens', 'Cockatoo', 'therapist', 'grapefruit', 'PawnStar', 'swanky', 'Fukuda', 'Nazim', 'Hancock', 'cumulus', 'analyst', 'sam1985']) {
    assert.ok(!isOffensiveName(fine), fine);
  }
});

test('names can repeat, so friends are added by #tag', async () => {
  const me = await signup('Seeker');
  const t1 = await signup('Twin');
  const t2 = await signup('twin');
  const found = await ok<{ users: { id: number }[] }>(me.token, 'GET', '/users/search?q=twin');
  assert.deepEqual(found.users.map((u) => u.id).sort(), [t1.user.id, t2.user.id].sort(), 'search shows both');
  const tagged = await ok<{ users: { id: number }[] }>(me.token, 'GET', `/users/search?q=Twin%23${t2.user.id}`);
  assert.deepEqual(tagged.users.map((u) => u.id), [t2.user.id]);
  assert.deepEqual((await ok<{ users: { id: number }[] }>(me.token, 'GET', `/users/search?q=%23${t1.user.id}`)).users.map((u) => u.id), [t1.user.id]);
  // Without a tag, search lists everyone with that name, exact matches first, then names that
  // start with it, then names that contain it.
  const t3 = await signup('Twinkle');
  const t4 = await signup('big_twin');
  const all = await ok<{ users: { id: number }[] }>(me.token, 'GET', '/users/search?q=TWIN');
  assert.deepEqual(all.users.map((u) => u.id).slice(0, 2).sort(), [t1.user.id, t2.user.id].sort(), 'exact names first');
  assert.deepEqual(all.users.map((u) => u.id).slice(2), [t3.user.id, t4.user.id]);
  assert.deepEqual((await ok<{ users: { id: number }[] }>(me.token, 'GET', '/users/search?q=winkl')).users.map((u) => u.id), [t3.user.id]);

  // A bare name that several players share is ambiguous.
  const r = await call(me.token, 'POST', '/friends/request', { username: 'Twin' });
  assert.equal(r.status, 409);
  // A tag or an id picks one.
  const byTag = await ok<{ user: { id: number } }>(me.token, 'POST', '/friends/request', { username: `twin#${t2.user.id}` });
  assert.equal(byTag.user.id, t2.user.id);
  const byId = await ok<{ user: { id: number } }>(me.token, 'POST', '/friends/request', { userId: t1.user.id });
  assert.equal(byId.user.id, t1.user.id);
  assert.equal((await call(me.token, 'POST', '/friends/request', { username: `Twin#${me.user.id}` })).status, 404, 'tag must match the name');
});

test('daily game, word stats, friends and leaderboards', async () => {
  const p1 = await signup('p_one');
  const p2 = await signup('p_two');
  const p3 = await signup('p_three');

  const status = await ok<DailyStatus>(p1.token, 'GET', `/daily/${TODAY}`);
  assert.equal(status.state, 'new');
  assert.equal(status.number, 13);

  // Results are hidden until you play.
  assert.equal((await call(p1.token, 'GET', `/daily/${TODAY}/results`)).status, 403);
  // Far-future and pre-launch days are refused.
  assert.equal((await call(p1.token, 'POST', `/daily/2027-01-20/start`)).status, 400);

  const s1 = await ok<PlaySession>(p1.token, 'POST', `/daily/${TODAY}/start`);
  assert.equal(s1.board.tiles.length, 16);
  assert.ok(s1.totalWords >= 50, `board has ${s1.totalWords} words`);
  const all = dict.solve(s1.board.tiles, 4);
  assert.equal(all.length, s1.totalWords);
  // The app can check words against the hashes without knowing the words.
  assert.ok(s1.hashes.includes(hashWord(s1.salt, all[0])));
  for (const w of all) assert.ok(findPath(s1.board.tiles, 4, w), `can trace ${w}`);

  // Everyone gets the same board.
  const s2 = await ok<PlaySession>(p2.token, 'POST', `/daily/${TODAY}/start`);
  assert.deepEqual(s2.board, s1.board);

  const [w0, w1, w2, w3] = all;
  // Invalid and duplicate words are dropped.
  const saved = await ok(p1.token, 'POST', `/daily/${TODAY}/words`, { words: [w0, 'zzzzqx', w0, w1] });
  assert.deepEqual(saved.words, [w0, w1]);
  // Resuming returns saved words.
  assert.deepEqual((await ok<PlaySession>(p1.token, 'POST', `/daily/${TODAY}/start`)).words, [w0, w1]);
  assert.equal((await ok<DailyStatus>(p1.token, 'GET', `/daily/${TODAY}`)).state, 'playing');

  await ok(p1.token, 'POST', `/daily/${TODAY}/finish`, { words: [w0, w1, w2] });
  await ok(p2.token, 'POST', `/daily/${TODAY}/finish`, { words: [w0, w3] });

  const raw = await fetch(`${base}/api/daily/${TODAY}/results`, { headers: { Authorization: `Bearer ${p1.token}` } });
  assert.equal(raw.headers.get('content-encoding'), 'gzip', 'responses are compressed');
  const res = await ok<DailyResults>(p1.token, 'GET', `/daily/${TODAY}/results`);
  assert.equal(res.players, 2);
  assert.equal(res.me.score, wordScore(w0) + wordScore(w1) + wordScore(w2));
  const stat = (w: string) => res.words.find((x) => x.word === w)!;
  assert.equal(stat(w0).pct, 100);
  assert.equal(stat(w1).pct, 50);
  assert.equal(stat(w3).pct, 50);
  assert.equal(stat(w3).mine, false);
  assert.equal(res.friends.length, 1, 'only yourself until you add friends');

  // Finishing again doesn't change anything.
  await ok(p1.token, 'POST', `/daily/${TODAY}/finish`, { words: all.slice(0, 50) });
  assert.equal((await ok<DailyResults>(p1.token, 'GET', `/daily/${TODAY}/results`)).me.words.length, 3);

  // p3 starts and walks away: the server closes the game after the timer + grace.
  await ok(p3.token, 'POST', `/daily/${TODAY}/start`);
  await ok(p3.token, 'POST', `/daily/${TODAY}/words`, { words: [w0] });
  clock += 4 * 60_000 + 31_000;
  assert.equal((await ok<DailyStatus>(p3.token, 'GET', `/daily/${TODAY}`)).state, 'done');
  // Words sent after it closed are ignored.
  await ok(p3.token, 'POST', `/daily/${TODAY}/words`, { words: [w1] });
  const res3 = await ok<DailyResults>(p3.token, 'GET', `/daily/${TODAY}/results`);
  assert.deepEqual(res3.me.words, [w0]);
  assert.equal(res3.players, 3);
  assert.equal(Math.round(res3.words.find((x) => x.word === w0)!.pct), 100);

  // Friends
  await ok(p1.token, 'POST', '/friends/request', { username: 'P_TWO' });
  assert.equal((await call(p1.token, 'POST', '/friends/request', { username: 'p_two' })).status, 409);
  const inbox = await ok<FriendsList>(p2.token, 'GET', `/friends?day=${TODAY}`);
  assert.equal(inbox.incoming[0].username, 'p_one');
  await ok(p2.token, 'POST', `/friends/${p1.user.id}/accept`);
  const list = await ok<FriendsList>(p1.token, 'GET', `/friends?day=${TODAY}`);
  assert.equal(list.friends.length, 1);
  assert.equal(list.friends[0].today?.wordCount, 2);
  // Asking someone who already asked you accepts straight away.
  await ok(p3.token, 'POST', '/friends/request', { username: 'p_one' });
  const back = await ok(p1.token, 'POST', '/friends/request', { username: 'p_three' });
  assert.equal(back.status, 'accepted');

  const withFriends = await ok<DailyResults>(p1.token, 'GET', `/daily/${TODAY}/results`);
  assert.equal(withFriends.friends.length, 3);

  const lb = await ok<Leaderboard>(p2.token, 'GET', `/leaderboard?scope=friends&period=today&day=${TODAY}`);
  assert.deepEqual(lb.rows.map((r) => r.user.username), ['p_one', 'p_two']);
  assert.equal(lb.me?.rank, 2);
  const global = await ok<Leaderboard>(p2.token, 'GET', `/leaderboard?scope=global&period=week&day=${TODAY}`);
  assert.equal(global.totalPlayers, 3);

  // The global board is cached, but you always see your own fresh row.
  const late = await signup('p_late');
  const ls = await ok<PlaySession>(late.token, 'POST', `/daily/${TODAY}/start`);
  await ok(late.token, 'POST', `/daily/${TODAY}/finish`, { words: dict.solve(ls.board.tiles, 4).slice(0, 40) });
  const lateBoard = await ok<Leaderboard>(late.token, 'GET', `/leaderboard?scope=global&period=week&day=${TODAY}`);
  assert.equal(lateBoard.me?.rank, 1);
  assert.equal(lateBoard.totalPlayers, 4);

    const search = await ok(p1.token, 'GET', '/users/search?q=p_t');
  assert.equal(search.users.length, 2);

  // Stats and history
  const stats = await ok<Stats>(p1.token, 'GET', `/me/stats?day=${TODAY}`);
  assert.equal(stats.games, 1);
  assert.equal(stats.currentStreak, 1);
  const hist = await ok(p1.token, 'GET', `/me/history?day=${TODAY}`);
  assert.equal(hist.days[0].day, TODAY);
  assert.equal(hist.days[0].score, res.me.score);
});

test('streaks across days', async () => {
  const u = await signup('streaker');
  const days = ['2026-12-10', '2026-12-11', '2026-12-12'];
  const saved = clock;
  for (const day of days) {
    clock = Date.parse(day + 'T12:00:00Z');
    const s = await ok<PlaySession>(u.token, 'POST', `/daily/${day}/start`);
    await ok(u.token, 'POST', `/daily/${day}/finish`, { words: dict.solve(s.board.tiles, 4).slice(0, 5) });
  }
  clock = saved;
  const stats = await ok<Stats>(u.token, 'GET', `/me/stats?day=${TODAY}`);
  assert.equal(stats.currentStreak, 3, 'streak survives until you miss a whole day');
  assert.equal(stats.maxStreak, 3);
  // Past days you missed can't be played but their results are open.
  assert.equal((await call(u.token, 'POST', `/daily/2026-12-05/start`)).status, 403);
  const old = await ok<DailyResults>(u.token, 'GET', `/daily/2026-12-05/results`);
  assert.equal(old.me.played, false);
  assert.ok(old.words.length > 0);
});

test('group match: shared words are crossed off, rounds advance, someone wins', async () => {
  const [a, b, c] = await Promise.all(['gAmy', 'gBen', 'gCat'].map(signup));
  const group = await ok<GroupDetail>(a.token, 'POST', '/groups', { name: 'Fam', targetScore: 25, boardSize: 4, roundSeconds: 120 });
  assert.equal(group.members.length, 1);
  // b joins with the code; c gets added as a friend.
  await ok(b.token, 'POST', '/groups/join', { code: group.inviteCode.toLowerCase() });
  assert.equal((await call(a.token, 'POST', `/groups/${group.id}/members`, { userId: c.user.id })).status, 403);
  await ok(a.token, 'POST', '/friends/request', { username: 'gCat' });
  await ok(c.token, 'POST', `/friends/${a.user.id}/accept`);
  await ok(a.token, 'POST', `/groups/${group.id}/members`, { userId: c.user.id });

  // Not a member: can't see it.
  const outsider = await signup('gOut');
  assert.equal((await call(outsider.token, 'GET', `/groups/${group.id}`)).status, 404);

  let g = await ok<GroupDetail>(a.token, 'POST', `/groups/${group.id}/matches`);
  assert.equal(g.match?.status, 'active');
  assert.equal(g.match?.current?.number, 1);
  assert.equal((await call(b.token, 'POST', `/groups/${group.id}/matches`)).status, 409);
  const round1 = g.match!.current!.id;

  const sa = await ok<PlaySession>(a.token, 'POST', `/rounds/${round1}/start`);
  assert.equal(sa.seconds, 120);
  const words = dict.solve(sa.board.tiles, 4);
  const [x1, x2, x3, x4, x5, x6] = words;

  // a: x1 x2 x3   b: x1 x4   c: x2 x5 x6
  // shared: x1 (a,b), x2 (a,c). a keeps x3, b keeps x4, c keeps x5 x6.
  // Non-words traced on the board: n1 tried by a and b, n2 by a only. "zzzq" isn't on the board.
  const nonWords: string[] = [];
  const tl = sa.board.tiles.map((t) => t.toLowerCase());
  for (let i = 0; i < 16 && nonWords.length < 2; i++) {
    for (const j of [i + 1, i + 4, i + 5]) {
      for (const k of [j + 1, j + 4, j - 1]) {
        if (j >= 16 || k >= 16 || k < 0 || k === i) continue;
        const w = tl[i] + tl[j] + tl[k];
        if (w.length === 3 && !dict.has(w) && findPath(sa.board.tiles, 4, w) && !nonWords.includes(w)) nonWords.push(w);
      }
    }
  }
  const [n1, n2] = nonWords;
  assert.ok(n1 && n2, 'found two non-words on the board');
  await ok(a.token, 'POST', `/rounds/${round1}/finish`, { words: [x1, x2, x3], tries: [n1, n2, 'zzzq', x4] });
  let list = await ok<{ groups: GroupSummary[] }>(a.token, 'GET', '/groups');
  assert.equal(list.groups[0].match?.myState, 'waiting');
  assert.equal(list.groups[0].match?.waitingOn, 2);
  list = await ok<{ groups: GroupSummary[] }>(b.token, 'GET', '/groups');
  assert.equal(list.groups[0].match?.myState, 'play');

  // Other players' words stay hidden until the round resolves.
  const early = await ok<RoundReveal>(b.token, 'GET', `/rounds/${round1}`);
  assert.equal(early.status, 'open');
  assert.equal(early.players.find((p) => p.user.id === a.user.id)!.words.length, 0);

  await ok(b.token, 'POST', `/rounds/${round1}/start`);
  await ok(b.token, 'POST', `/rounds/${round1}/words`, { words: [x1], tries: [n1] });
  assert.deepEqual((await ok<RoundReveal>(b.token, 'GET', `/rounds/${round1}`)).sharedTries, [], 'tries stay hidden until the round is scored');
  await ok(b.token, 'POST', `/rounds/${round1}/finish`, { words: [x1, x4] });
  await ok(c.token, 'POST', `/rounds/${round1}/start`);
  await ok(c.token, 'POST', `/rounds/${round1}/finish`, { words: [x2, x5, x6] });

  const rev = await ok<RoundReveal>(a.token, 'GET', `/rounds/${round1}`);
  assert.equal(rev.status, 'resolved');
  const pa = rev.players.find((p) => p.user.id === a.user.id)!;
  const pb = rev.players.find((p) => p.user.id === b.user.id)!;
  const pc = rev.players.find((p) => p.user.id === c.user.id)!;
  assert.deepEqual(pa.words.find((w) => w.word === x1)!.sharedWith, [b.user.id]);
  assert.deepEqual(pa.words.find((w) => w.word === x3)!.sharedWith, []);
  assert.equal(pa.score, wordScore(x3));
  assert.equal(pb.score, wordScore(x4));
  assert.equal(pc.score, wordScore(x5) + wordScore(x6));
  // Only the non-word both a and b tried shows up, with who tried it (real words and words off the board don't).
  assert.deepEqual(rev.sharedTries, [{ word: n1, by: [a.user.id, b.user.id].sort((p, q) => rev.players.findIndex((x) => x.user.id === p) - rev.players.findIndex((x) => x.user.id === q)) }]);
  assert.equal(pa.rawScore, wordScore(x1) + wordScore(x2) + wordScore(x3));
  assert.equal(pa.totalBefore, 0);
  assert.equal(pa.totalAfter, pa.score);
  assert.ok(rev.match.nextRoundId, 'next round was created');

  // Everyone has a new reveal to watch.
  list = await ok<{ groups: GroupSummary[] }>(c.token, 'GET', '/groups');
  assert.equal(list.groups[0].match?.myState, 'reveal');
  await ok(c.token, 'POST', `/rounds/${round1}/seen`);
  list = await ok<{ groups: GroupSummary[] }>(c.token, 'GET', '/groups');
  assert.equal(list.groups[0].match?.myState, 'play');

  // Round 2: c never plays; after the deadline the round resolves without them.
  const round2 = rev.match.nextRoundId!;
  const s2 = await ok<PlaySession>(a.token, 'POST', `/rounds/${round2}/start`);
  // Short words only, so nobody reaches the target by accident.
  const w2 = dict.solve(s2.board.tiles, 4).reverse();
  await ok(a.token, 'POST', `/rounds/${round2}/finish`, { words: w2.slice(0, 3) });
  await ok(b.token, 'POST', `/rounds/${round2}/start`);
  await ok(b.token, 'POST', `/rounds/${round2}/finish`, { words: w2.slice(2, 4) });
  g = await ok<GroupDetail>(a.token, 'GET', `/groups/${group.id}`);
  assert.equal(g.match?.current?.number, 2, 'still waiting on c');
  clock += 25 * 3600_000;
  g = await ok<GroupDetail>(a.token, 'GET', `/groups/${group.id}`);
  assert.equal(g.match?.current?.number, 3);
  const rev2 = await ok<RoundReveal>(b.token, 'GET', `/rounds/${round2}`);
  assert.equal(rev2.players.find((p) => p.user.id === c.user.id)!.missed, true);
  assert.equal(rev2.players.find((p) => p.user.id === a.user.id)!.score, wordScore(w2[0]) + wordScore(w2[1]));

  // Keep playing rounds where a scores big and alone until a wins.
  let guard = 0;
  while (g.match?.status === 'active' && guard++ < 20) {
    const rid = g.match.current!.id;
    const s = await ok<PlaySession>(a.token, 'POST', `/rounds/${rid}/start`);
    await ok(a.token, 'POST', `/rounds/${rid}/finish`, { words: dict.solve(s.board.tiles, 4).slice(0, 8) });
    for (const p of [b, c]) {
      await ok(p.token, 'POST', `/rounds/${rid}/start`);
      await ok(p.token, 'POST', `/rounds/${rid}/finish`, { words: [] });
    }
    g = await ok<GroupDetail>(a.token, 'GET', `/groups/${group.id}`);
  }
  assert.equal(g.match?.status, 'finished');
  assert.equal(g.match?.winnerId, a.user.id);
  assert.equal(g.members.find((m) => m.id === a.user.id)!.wins, 1);
  const stats = await ok<Stats>(a.token, 'GET', `/me/stats?day=${TODAY}`);
  assert.equal(stats.groupWins, 1);

  // A new match can start.
  g = await ok<GroupDetail>(b.token, 'POST', `/groups/${group.id}/matches`);
  assert.equal(g.match?.status, 'active');
  assert.equal(g.pastMatches.length, 1);
  assert.equal(g.pastMatches[0].winner?.id, a.user.id);

  // If players leave so only one is left, that player wins.
  await ok(b.token, 'DELETE', `/groups/${group.id}/members/${b.user.id}`);
  await ok(a.token, 'DELETE', `/groups/${group.id}/members/${c.user.id}`);
  g = await ok<GroupDetail>(a.token, 'GET', `/groups/${group.id}`);
  assert.equal(g.match?.status, 'finished');
  assert.equal(g.match?.winnerId, a.user.id);
  assert.equal(g.members.length, 1);
});

test('groups hold at most 8 players and ties keep the match going', async () => {
  const users = await Promise.all(Array.from({ length: 9 }, (_, i) => signup(`cap${i}`)));
  const g = await ok<GroupDetail>(users[0].token, 'POST', '/groups', { name: 'Big', targetScore: 25 });
  for (const u of users.slice(1, 8)) await ok(u.token, 'POST', '/groups/join', { code: g.inviteCode });
  const full = await call(users[8].token, 'POST', '/groups/join', { code: g.inviteCode });
  assert.equal(full.status, 409);

  // Tie at the top: two players with identical unique scores over the target.
  const [p, q] = await Promise.all([signup('tieP'), signup('tieQ')]);
  const tg = await ok<GroupDetail>(p.token, 'POST', '/groups', { name: 'Tie', targetScore: 25 });
  await ok(q.token, 'POST', '/groups/join', { code: tg.inviteCode });
  let d = await ok<GroupDetail>(p.token, 'POST', `/groups/${tg.id}/matches`);
  const rid = d.match!.current!.id;
  const s = await ok<PlaySession>(p.token, 'POST', `/rounds/${rid}/start`);
  const words = dict.solve(s.board.tiles, 4);
  // Split words so both get the same unique score of at least 25.
  const pw: string[] = [];
  const qw: string[] = [];
  let ps = 0;
  let qs = 0;
  for (const w of words) {
    if (ps < 25 || ps !== qs) {
      if (ps <= qs) { pw.push(w); ps += wordScore(w); } else { qw.push(w); qs += wordScore(w); }
    }
    if (ps >= 25 && ps === qs) break;
  }
  assert.equal(ps, qs);
  await ok(p.token, 'POST', `/rounds/${rid}/finish`, { words: pw });
  await ok(q.token, 'POST', `/rounds/${rid}/start`);
  await ok(q.token, 'POST', `/rounds/${rid}/finish`, { words: qw });
  d = await ok<GroupDetail>(p.token, 'GET', `/groups/${tg.id}`);
  assert.equal(d.match?.status, 'active', 'a tie at the top plays another round');
  assert.equal(d.match?.current?.number, 2);
});

test('badges: counted every time, from saved games, never counted down', async () => {
  type B = { badges: Badge[] };
  const get = async (token: string) => new Map((await ok<B>(token, 'GET', '/me/badges')).badges.map((b) => [b.id, b]));
  clock += 11 * 60_000; // past the sign-up limit the earlier tests used up
  const a = await signup('badge_a');
  const b = await signup('badge_b');

  let mine = await get(a.token);
  assert.equal(mine.size, ACHIEVEMENTS.length);
  assert.ok(!mine.has('first-board'), 'no badge just for finishing a board');
  assert.ok([...mine.values()].every((x) => x.earnedAt === null && x.count === 0), 'a new player has none yet');
  assert.deepEqual(mine.get('t-airmail')!.progress, { have: 0, need: 14 });

  // Play today's board, finding about a third of its words.
  const day = new Date(clock).toISOString().slice(0, 10);
  const s = await ok<PlaySession>(a.token, 'POST', `/daily/${day}/start`);
  const all = dict.solve(s.board.tiles, 4);
  const found = all.slice(0, Math.ceil(all.length / 3));
  await ok(a.token, 'POST', `/daily/${day}/finish`, { words: found });
  await ok(b.token, 'POST', `/daily/${day}/start`);
  await ok(b.token, 'POST', `/daily/${day}/finish`, { words: [] });

  mine = await get(a.token);
  assert.deepEqual([mine.get('quarter')!.count, mine.get('quarter')!.progress], [0, { have: 1, need: 4 }], 'a third of the words is more than a quarter');
  assert.equal(mine.get('t-terminal')!.count, 0, 'but not half');
  assert.equal(mine.get('nine')!.count, found.some((w) => w.length >= 9) ? 1 : 0);
  assert.equal(mine.get('only-you')!.count, 1, 'b found nothing, so every word was only a');
  assert.deepEqual(mine.get('regular')!.progress, { have: 1, need: 10 });

  // Friends, private matches and a win, each counted.
  await ok(a.token, 'POST', '/friends/request', { userId: b.user.id });
  await ok(b.token, 'POST', `/friends/${a.user.id}/accept`);
  const g = await ok<GroupDetail>(a.token, 'POST', '/groups', { name: 'Badge test', targetScore: 25 });
  await ok(a.token, 'POST', '/groups', { name: 'Another', targetScore: 25 });
  await ok(a.token, 'POST', `/groups/${g.id}/members`, { userId: b.user.id });
  const d = await ok<GroupDetail>(a.token, 'POST', `/groups/${g.id}/matches`);
  const rid = d.match!.current!.id;
  const rs = await ok<PlaySession>(a.token, 'POST', `/rounds/${rid}/start`);
  await ok(a.token, 'POST', `/rounds/${rid}/finish`, { words: dict.solve(rs.board.tiles, 4) });
  await ok(b.token, 'POST', `/rounds/${rid}/start`);
  await ok(b.token, 'POST', `/rounds/${rid}/finish`, { words: [] });
  mine = await get(a.token);
  assert.equal(mine.get('first-win')!.count, 1, 'won the game');
  assert.equal(mine.get('quarter')!.progress!.have, 2, 'the daily board and the round board');
  assert.equal(mine.get('t-terminal')!.count, 1, 'half of a 3:00 board');
  assert.equal(mine.get('whole')!.count, 1, 'and all of it');
  assert.deepEqual(mine.get('wins25')!.progress, { have: 1, need: 25 });
  assert.equal((await get(b.token)).get('first-win')!.count, 0);

  // Counts never go down, even if what earned them goes away.
  ctx.db.run('UPDATE matches SET winner_id = ? WHERE winner_id = ?', b.user.id, a.user.id);
  const after = await get(a.token);
  assert.equal(after.get('first-win')!.count, 1);
  assert.equal(after.get('first-win')!.earnedAt, mine.get('first-win')!.earnedAt);
  ctx.db.run('UPDATE matches SET winner_id = ? WHERE winner_id = ?', a.user.id, b.user.id);
  // Personal bests come from the same games.
  const st = await ok<Stats>(a.token, 'GET', `/me/stats?day=${day}`);
  assert.deepEqual(st.bests.score, { value: found.reduce((n, w) => n + wordScore(w), 0), day });
  assert.equal(st.bests.words?.value, found.length);
  assert.equal(st.bests.share?.found, found.length);
  assert.equal(st.bests.share?.total, all.length);
  assert.ok(Math.abs(st.bests.share!.value - (found.length / all.length) * 100) < 0.1);
  assert.ok(st.bests.rarest && found.includes(st.bests.rarest.word), 'the rarest find is one of your words');
  assert.equal(st.bests.rarest?.pct, 50, 'one of two players found it');
  const roundWords = dict.solve(rs.board.tiles, 4);
  const longestEver = [...found, ...roundWords].reduce((l, w) => (w.length > l.length ? w : l), '');
  assert.equal(st.bests.longest?.word.length, longestEver.length);
  assert.equal(st.bests.round?.groupName, 'Badge test');
  assert.equal(st.bests.round?.value, roundWords.reduce((n, w) => n + wordScore(w), 0), 'every word was only a');
});

test('achievements: ids, titles and card pieces are unique', () => {
  const unique = (xs: (string | undefined)[], what: string) => {
    const got = xs.filter(Boolean);
    assert.equal(new Set(got).size, got.length, what);
  };
  assert.ok(ACHIEVEMENTS.length < 100, 'few enough to look through');
  const pieces = (free: string[], of: (a: (typeof ACHIEVEMENTS)[number]) => string | undefined) => free.length + ACHIEVEMENTS.filter(of).length;
  for (const n of [pieces(FREE_EMBLEMS, (a) => a.emblem), pieces(FREE_STYLES, (a) => a.style)]) assert.ok(n >= 20 && n <= 40, `${n} emblems or backgrounds`);
  for (const a of ACHIEVEMENTS) assert.ok(a.theme || a.emblem || a.style, `${a.id} unlocks something to look at`);
  assert.deepEqual(Object.keys(EMBLEMS).sort(), [...FREE_EMBLEMS.filter((e) => e !== 'letter'), ...ACHIEVEMENTS.flatMap((a) => a.emblem ?? [])].sort(), 'every emblem is drawn, and none is left over');
  assert.deepEqual(Object.keys(STYLES).sort(), [...FREE_STYLES, ...ACHIEVEMENTS.flatMap((a) => a.style ?? [])].sort(), 'and every background');
  unique(ACHIEVEMENTS.map((a) => a.id), 'ids');
  unique(ACHIEVEMENTS.map((a) => a.title), 'titles');
  unique(ACHIEVEMENTS.map((a) => a.emblem), 'emblems');
  unique(ACHIEVEMENTS.map((a) => a.style), 'backgrounds');
  for (const a of ACHIEVEMENTS) assert.equal([a.board, a.count, a.collect].filter(Boolean).length, 1, `${a.id} has one way to earn it`);
});

test('themes: each one but the original has an achievement, and none needs other players', () => {
  const listed = THEMES.map((t) => t.id);
  const html = fs.readFileSync(new URL('../app/index.html', import.meta.url), 'utf8');
  assert.deepEqual([...html.match(/known = \[(.*?)\]/)![1].matchAll(/'(\w+)'/g)].map((m) => m[1]), listed, 'index.html lists the same themes');
  const locked = ACHIEVEMENTS.filter((a) => a.theme);
  assert.deepEqual(locked.map((a) => a.theme).sort(), listed.filter((id) => id !== DEFAULT_THEME).sort());
  for (const a of locked) assert.ok(a.name && a.description, `${a.theme} says how to unlock it`);
  // Someone who has only ever played alone can still get every one.
  const alone: Facts = {
    days: Array.from({ length: 14 }, (_, i) => ({ day: `2026-01-${String(i + 1).padStart(2, '0')}`, score: 20 })),
    runs: [14], onlyYouDays: 0, wins: 0, matches: [], rounds: [],
    words: 5000, points: 9000, randoms: 60, vocab: 900, letters: new Set('abc'),
    hits: new Map([['_random10', 50], ['_spooky', 13], ['_silent', 5], ['_seven', 5], ['_food', 20], ['_half', 1]]),
  };
  for (const a of locked) assert.ok(a.board || a.count!(alone) >= 1, a.id);
});

test('themes: what unlocks them', () => {
  const w = (n: number, letters: number) => Array.from({ length: n }, (_, i) => `${String.fromCharCode(97 + (i % 26))}${i}`.padEnd(letters, 'x'));
  const board = (found: string[], more: Partial<PlayedBoard> = {}): PlayedBoard => ({
    kind: 'random', size: 4, seconds: 90, tiles: Array(16).fill('A'), all: [...found, ...Array(200).fill('zzz')], found, tries: [],
    times: Object.fromEntries(found.map((x, i) => [x, 3 + i * 4])), ...more,
  });
  const earns = (id: string, b: PlayedBoard) => boardHits(b).includes(id);
  const std = { size: 4, seconds: 180 };
  const five = { size: 5, seconds: 180 };
  const at = (ws: string[], gap: number, from = 3) => ({ times: Object.fromEntries(ws.map((x, i) => [x, from + i * gap])) });

  // On a standard board.
  assert.ok(earns('t-groovy', board(w(15, 5), std)));
  assert.ok(!earns('t-groovy', board(w(14, 5), std)));
  assert.ok(earns('t-comic', board(w(12, 3), std)));
  assert.ok(!earns('t-comic', board([...w(12, 3), 'word'], std)), 'one longer word spoils it');
  assert.ok(!earns('t-comic', board(w(11, 3), std)));
  assert.ok(earns('t-deco', board(w(5, 5), std)));
  assert.ok(!earns('t-deco', board([...w(5, 5), 'word'], std)), 'one shorter word spoils it');
  assert.ok(earns('t-scrapbook', board(w(9, 3), std)));
  assert.ok(!earns('t-scrapbook', board([...w(9, 3), 'axx'], std)), 'two starting with A');
  assert.ok(earns('t-steampunk', board(w(12, 3), { ...std, ...at(w(12, 3), 15) })), '4, 4 and 4');
  assert.ok(!earns('t-steampunk', board(w(13, 3), { ...std, ...at(w(13, 3), 14) })));
  assert.ok(!earns('t-steampunk', board(w(6, 3), { ...std, ...at(w(6, 3), 30) })), 'only 2 a minute');
  assert.ok(earns('t-western', board(w(3, 3), { ...std, ...at(w(3, 3), 6) })));
  assert.ok(!earns('t-western', board(w(3, 3), { ...std, ...at(w(3, 3), 7) })));
  assert.ok(earns('_half', board(w(30, 3), { ...std, all: [...w(30, 3), ...Array(30).fill('zzz')] })), '30 of 60');
  assert.ok(!earns('_half', board(w(30, 3), { ...std, all: [...w(30, 3), ...Array(31).fill('zzz')] })), '30 of 61');
  assert.ok(!earns('_half', board(w(30, 3), { size: 4, seconds: 90, all: w(30, 3) })), 'only at 3:00');
  assert.ok(earns('_food', board(['pie'], std)));
  for (const x of ['knee', 'wrap', 'lamb', 'sigh', 'sign', 'talk', 'whole', 'thistle', 'gnat']) assert.ok(earns('_silent', board([x], std)), x);
  for (const x of ['cat', 'whoa', 'iamb', 'king', 'stale', 'insignia', 'realm']) assert.ok(!earns('_silent', board([x], std)), x);
  assert.ok(earns('_seven', board(w(1, 7), std)));
  for (const kind of [std, five, { size: 4, seconds: 90 }, { size: 4, seconds: 0 }]) assert.ok(earns('t-manuscript', board(w(1, 8), kind)), JSON.stringify(kind));
  assert.ok(!earns('t-manuscript', board(w(9, 7), five)));

  // The few that need something else.
  assert.ok(earns('bigboard', board(w(20, 4), five)));
  assert.ok(!earns('bigboard', board(w(20, 4), std)), 'only on a 5×5');
  assert.ok(earns('t-synthwave', board(w(12, 3))));
  assert.ok(!earns('t-synthwave', board(w(12, 3), std)), 'only at 1:30');

  // Some work with any timer. With none, they're all a board can earn, whatever else it has on it.
  assert.deepEqual(boardHits(board(w(50, 4), { size: 5, seconds: 0, tries: ['qqq'] })), ['t-tiki']);
  assert.deepEqual(boardHits(board(w(25, 4), { seconds: 0 })), ['t-retropc']);
  assert.ok(earns('t-tiki', board(w(50, 4), five)));
  assert.ok(!earns('t-tiki', board(w(49, 4), five)));
  assert.ok(earns('t-retropc', board(w(25, 4))));
  assert.ok(earns('t-retropc', board(w(25, 4), { kind: 'daily', seconds: 180 })));
  assert.ok(!earns('t-retropc', board(w(25, 4), { tries: ['qqq'] })));
});

test('boards: rolled with the real dice, so every letter comes up as often as in the box', () => {
  for (const [size, boards, least] of [[4, 1500, 30], [5, 400, 45]]) {
    const on = new Map<string, number>();
    for (let i = 0; i < boards; i++) {
      const b = generateBoard(`dice-${i}`, size, dict);
      assert.equal(b.tiles.length, size * size);
      assert.ok(couldBeBoard(b.tiles, size) && b.words.length >= least, b.tiles.join(' '));
      for (const t of new Set(b.tiles)) on.set(t, (on.get(t) ?? 0) + 1);
    }
    // On one die each: one board in six. (Four standard errors either way.)
    for (const t of ['Z', 'QU', 'J', 'X', 'K']) {
      const share = (on.get(t) ?? 0) / boards;
      assert.ok(Math.abs(share - 1 / 6) < 4 * Math.sqrt((1 / 6) * (5 / 6) / boards), `${t} on ${(share * 100).toFixed(1)}% of ${size}×${size} boards`);
    }
  }
  assert.deepEqual(generateBoard('same', 4, dict), generateBoard('same', 4, dict));
  assert.ok(couldBeBoard([...'EEEEEABCDFGHILMN'], 4), 'five Es can be rolled');
  assert.ok(!couldBeBoard([...'ZZZZABCDFGHILMNO'], 4), 'four Zs never could');
  assert.ok(!couldBeBoard(Array(25).fill('E'), 5));
});

test('achievements: one great game does not unlock a pile of them', () => {
  // 45 words at an even pace without a wrong try, on 30 different boards: mostly short words, in no special order.
  const piles = Array.from({ length: 30 }, (_, i) => {
    const b = generateBoard(`great-${i}`, 4, dict);
    const found = b.words
      .filter((w, k) => dict.isCommon(w) && (w.length <= 4 || k % (w.length === 5 ? 2 : 6) === 0))
      .sort((x, y) => (hashWord('order', x) < hashWord('order', y) ? -1 : 1))
      .slice(0, 45);
    const hits = boardHits({
      kind: 'daily', size: 4, seconds: 180, tiles: b.tiles, all: b.words, found, tries: [], times: Object.fromEntries(found.map((w, k) => [w, 2 + k * 3.9])),
    });
    return ACHIEVEMENTS.filter((a) => a.board && !a.need && hits.includes(a.id));
  });
  const average = (n: number[]) => n.reduce((x, y) => x + y, 0) / n.length;
  assert.ok(average(piles.map((p) => p.length)) <= 5, `${average(piles.map((p) => p.length))} achievements`);
  for (const p of piles) assert.ok(p.filter((a) => a.theme).length <= 2, p.map((a) => a.id).join(' '));
});

test('achievements: they keep coming one or two at a time, however well you play', () => {
  // 60 rounds of 25 to 45 words, a third of them without a wrong try.
  const sums = new Map<string, number>();
  const had = new Set<string>();
  const perRound = Array.from({ length: 60 }, (_, i) => {
    const b = generateBoard(`season-${i}`, 4, dict);
    const found = b.words
      .filter((w, k) => dict.isCommon(w) && (w.length <= 4 || k % (w.length === 5 ? 2 : 6) === 0))
      .sort((x, y) => (hashWord('order', x) < hashWord('order', y) ? -1 : 1))
      .slice(0, 25 + ((i * 7) % 21));
    const gap = 176 / found.length;
    const times: Record<string, number> = Object.fromEntries(found.map((w, k) => [w, 2 + k * gap + (k % 3) * 0.5]));
    const tries = i % 3 ? ['zzq'] : [];
    if (tries.length) times.zzq = 90;
    for (const h of boardHits({ kind: 'daily', size: 4, seconds: 180, tiles: b.tiles, all: b.words, found, tries, times })) sums.set(h, (sums.get(h) ?? 0) + 1);
    const fresh = ACHIEVEMENTS.filter((a) => a.board && !had.has(a.id) && (sums.get(a.id) ?? 0) >= (a.need ?? 1));
    fresh.forEach((a) => had.add(a.id));
    return fresh.map((a) => a.id);
  });
  const show = perRound.map((r, i) => `${i + 1}: ${r.join(' ')}`).filter((r) => r.split(' ').length > 4).join('\n');
  const later = perRound.slice(1);
  assert.ok(later.reduce((n, r) => n + r.length, 0) / later.length <= 1.3, show);
  assert.ok(later.filter((r) => r.length >= 4).length <= 3, show);
  assert.ok(later.every((r) => r.length <= 5), show);
});

test('achievements: starting over locks everything, and only later games count', async () => {
  const a = await signup('reset_a');
  const b = await signup('reset_b');
  const get = async (t = a.token) => (await ok<{ badges: Badge[] }>(t, 'GET', '/me/badges')).badges;
  const earned = async (t = a.token) => (await get(t)).filter((x) => x.count).map((x) => x.id);
  const day = new Date(clock).toISOString().slice(0, 10);
  let s!: PlaySession;
  for (const p of [a, b]) {
    s = await ok<PlaySession>(p.token, 'POST', `/daily/${day}/start`);
    const words = dict.solve(s.board.tiles, 4);
    await ok(p.token, 'POST', `/daily/${day}/finish`, { words, tries: [], times: Object.fromEntries(words.map((w, i) => [w, 1 + i])) });
  }
  const words = dict.solve(s.board.tiles, 4).slice(0, 40);
  const board = { size: 4, seconds: 180, tiles: s.board.tiles, words, tries: [], times: {} };
  await ok(a.token, 'POST', '/me/random', { ...board, id: 'reset-old' });
  assert.ok((await earned()).includes('whole') && (await earned()).includes('t-terminal'));
  await ok(a.token, 'POST', '/me/card', { title: 'whole', emblem: 'mask' });
  const before = await ok<Stats>(a.token, 'GET', '/me/stats');

  clock += 1000;
  const r = await ok<{ user: { card: unknown } }>(a.token, 'POST', '/me/badges/reset', {});
  assert.equal(r.user.card, null);
  assert.equal((await ok<MeResponse>(a.token, 'GET', '/auth/me')).user.card, null);
  assert.deepEqual(await earned(), []);
  assert.ok((await get()).every((x) => !x.progress?.have), 'no head start from old games');
  assert.ok((await ok<{ themes: ThemeUnlock[] }>(a.token, 'GET', '/me/themes')).themes.every((t) => !t.unlocked));
  assert.deepEqual(await ok<Stats>(a.token, 'GET', '/me/stats'), before, 'stats stay');
  assert.ok((await earned(b.token)).includes('whole'), 'nobody else is touched');

  // The old board again, one played before the reset but sent after it, and then a new one.
  await ok(a.token, 'POST', '/me/random', { ...board, id: 'reset-old' });
  await ok(a.token, 'POST', '/me/random', { ...board, id: 'reset-late', at: clock - 5000 });
  assert.deepEqual(await earned(), []);
  clock += 1000;
  await ok(a.token, 'POST', '/me/random', { ...board, id: 'reset-new' });
  assert.equal((await get()).find((x) => x.id === 'random250')!.progress!.have, 1);
  assert.ok((await earned()).length > 0, 'and they can be earned again');
});

test('achievements: ones that take several boards count up to it', async () => {
  const a = await signup('several_a');
  const day = new Date(clock).toISOString().slice(0, 10);
  const s = await ok<PlaySession>(a.token, 'POST', `/daily/${day}/start`);
  const every = dict.solve(s.board.tiles, 4);
  const words = every.slice(-Math.ceil(every.length / 4));
  const get = async () => (await ok<{ badges: Badge[] }>(a.token, 'GET', '/me/badges')).badges.find((b) => b.id === 'quarter')!;
  const send = (i: number) => ok(a.token, 'POST', '/me/random', { id: `several-${i}`, size: 4, seconds: 180, tiles: s.board.tiles, words, tries: [], times: {} });
  for (let i = 0; i < 3; i++) await send(i);
  await send(2);
  let b = await get();
  assert.deepEqual([b.count, b.progress], [0, { have: 3, need: 4 }], 'the same board sent twice counts once');
  await send(3);
  b = await get();
  assert.deepEqual([b.count, b.progress], [1, undefined]);
  for (let i = 4; i < 8; i++) await send(i);
  assert.equal((await get()).count, 2, 'and again after four more');
});

test('achievements: what one board earns', () => {
  const board = (found: string[], more: Partial<PlayedBoard> = {}): PlayedBoard => ({
    kind: 'random', size: 4, seconds: 180, tiles: Array(16).fill('A'), all: [...found, ...Array(200).fill('zzz')], found, tries: [],
    times: Object.fromEntries(found.map((w, i) => [w, 10 + i * 10])), ...more,
  });
  const earns = (id: string, b: PlayedBoard) => boardHits(b).includes(id);
  const ten = ['cat', 'dog', 'hen', 'ant', 'sun', 'moon', 'tap', 'pat', 'eat', 'tea'];

  // No mistakes: a wrong try spoils it, and so does not knowing (older app versions).
  assert.ok(earns('clean-quarter', board(ten, { all: [...ten, ...Array(30).fill('zzz')] })), '10 of 40');
  assert.ok(!earns('clean-quarter', board(ten, { all: [...ten, ...Array(31).fill('zzz')] })), '10 of 41');
  assert.ok(!earns('clean-quarter', board(ten, { all: ten, tries: ['dgo'] })));
  assert.ok(!earns('clean-quarter', board(ten, { all: ten, times: null })));
  const sixteen = Array.from({ length: 16 }, (_, i) => `w${i}`);
  const run = (dgo: number) => board(sixteen, { tries: ['dgo'], times: { ...Object.fromEntries(sixteen.map((w, i) => [w, i * 5])), dgo } });
  assert.ok(earns('row20', run(72)), 'fifteen, then a miss');
  assert.ok(!earns('row20', run(42)), 'a miss in the middle');

  assert.equal(boardHits(board(ten)).filter((h) => h === 'animals').length, 4, 'one for each animal');
  assert.ok(earns('opposites', board(ten)), 'sun and moon');
  assert.ok(earns('scramble4', board(['stop', 'pots', 'spot', 'tops'])));
  assert.ok(!earns('scramble4', board(['stop', 'pots', 'spot'])));
  assert.deepEqual(boardHits(board(['jinx', 'quiz'])).filter((h) => h.length === 1).sort(), ['j', 'q', 'x', 'z']);
  assert.ok(earns('growth', board(['art', 'tart', 'start', 'starts'])));
  assert.ok(!earns('growth', board(['art', 'tart', 'starts'])));
  assert.ok(earns('palindrome', board(['noon'])));
  assert.ok(earns('novowel', board(['shy'])));
  assert.ok(earns('ladder', board(['cat', 'cats', 'stare', 'stares', 'starers'])));
  assert.ok(earns('speechless', board([])));
  const tiles = [...'catsdoghwxyzlmno'].map((c) => c.toUpperCase());
  assert.ok(earns('tiles', board(['cats', 'dogh', 'wxyz', 'lmno'], { tiles })));
  assert.ok(!earns('tiles', board(['cats', 'dogh', 'wxyz'], { tiles })));

  // Timing.
  assert.ok(earns('buzzer', board(['cat'], { times: { cat: 178 } })));
  const five = (gap: number) => board(ten.slice(0, 5), { times: Object.fromEntries(ten.slice(0, 5).map((w, i) => [w, 50 + i * gap])) });
  assert.ok(earns('burst', five(3)), 'five words in 12 seconds');
  assert.ok(!earns('burst', five(3.2)));
  assert.ok(earns('steady', board(Array.from({ length: 9 }, (_, i) => `w${i}`), { times: Object.fromEntries(Array.from({ length: 9 }, (_, i) => [`w${i}`, 18 * (i + 1)])) })));
  const twenty = (gap: number) => { const ws = Array.from({ length: 20 }, (_, i) => `w${i}`); return board(ws, { times: Object.fromEntries(ws.map((w, i) => [w, 50 + i * gap])) }); };
  assert.ok(earns('minute20', twenty(3)), '57 seconds from first to last');
  assert.ok(!earns('minute20', twenty(3.2)));
});

test('stats: all time, the last 10 games and the last one, over every kind of timed game', async () => {
  const a = await signup('stats_a');
  const get = async () => (await ok<Stats>(a.token, 'GET', '/me/stats')).records;
  assert.deepEqual(await get(), { all: null, last10: null, last: null });
  const day = new Date(clock).toISOString().slice(0, 10);
  const s = await ok<PlaySession>(a.token, 'POST', `/daily/${day}/start`);
  const all = dict.solve(s.board.tiles, 4);
  const words = all.slice(-12);
  const times = Object.fromEntries(words.map((w, i) => [w, i * 10]));
  const start = clock;
  clock += 120_000;
  await ok(a.token, 'POST', `/daily/${day}/finish`, { words, tries: ['zzq', 'zqz', 'qzz'], times });
  let r = await get();
  assert.equal(r.all!.games, 1);
  assert.equal(r.last!.words.best, 12);
  assert.equal(r.last!.wpm.best, 6, '12 words in the 2 minutes before it was ended');
  assert.equal(r.last!.minute!.best, 7, '0 to 60 seconds, both included');
  assert.equal(r.last!.share.best, Math.round((12 / all.length) * 1000) / 10);
  assert.equal(r.last!.last.kind, 'daily');

  // Ten random boards, one word each, then an old one that was the best, sent in late with no timings.
  const board = { size: 4, seconds: 90, tiles: s.board.tiles, tries: [] };
  for (let i = 0; i < 10; i++) {
    clock += 100_000;
    await ok(a.token, 'POST', '/me/random', { ...board, id: `stat-${i}`, words: [words[i]], times: { [words[i]]: 5 }, played: 20 });
  }
  const old = { size: 4, seconds: 180, tiles: s.board.tiles, id: 'stat-old', words: all.slice(0, 30), at: start - 86_400_000 };
  assert.equal((await ok<{ saved: boolean }>(a.token, 'POST', '/me/random', old)).saved, true);
  await ok(a.token, 'POST', '/me/random', old);
  r = await get();
  assert.equal(r.all!.games, 12);
  assert.deepEqual([r.all!.words.best, r.all!.words.game.id], [30, 'stat-old']);
  assert.equal(r.all!.totalWords, 52);
  assert.equal(r.all!.word!.word, all[0]);
  assert.equal(r.last10!.games, 10);
  assert.equal(r.last10!.words.best, 1);
  assert.equal(r.last10!.wpm.best, 1, 'never faster than its words over a whole minute');
  assert.equal(r.last!.last.id, 'stat-9');

  // No timer, and boards with nothing found, don't count.
  await ok(a.token, 'POST', '/me/random', { ...board, id: 'stat-slow', seconds: 0, words: all.slice(0, 60), times: {} });
  await ok(a.token, 'POST', '/me/random', { ...board, id: 'stat-none', words: [], times: {} });
  assert.equal((await get()).all!.games, 12);
});

test('player cards: unlocked by achievements, shown to other players', async () => {
  const a = await signup('card_a');
  const b = await signup('card_b');
  const get = async () => new Map((await ok<{ badges: Badge[] }>(a.token, 'GET', '/me/badges')).badges.map((x) => [x.id, x]));
  const w = await ok<Wardrobe>(a.token, 'GET', '/me/card');
  assert.equal(w.titles.filter((t) => t.unlocked).length, 3, 'a few to start with');
  assert.equal((await call(a.token, 'POST', '/me/card', { title: 'clean-quarter' })).status, 400, 'still locked');
  assert.equal((await call(a.token, 'POST', '/me/card', { emblem: 'halo' })).status, 400);
  assert.equal((await call(a.token, 'POST', '/me/card', { style: 'nonsense' })).status, 400);

  // A quarter of a daily board's words with no wrong tries (and one word the server knows isn't a word).
  const day = new Date(clock).toISOString().slice(0, 10);
  const s = await ok<PlaySession>(a.token, 'POST', `/daily/${day}/start`);
  const every = dict.solve(s.board.tiles, 4);
  const words = every.slice(-Math.ceil(every.length / 4));
  const times = Object.fromEntries(words.map((x, i) => [x, i * 2 + 3]));
  await ok(a.token, 'POST', `/daily/${day}/words`, { words: words.slice(0, 5), tries: [], times });
  await ok(a.token, 'POST', `/daily/${day}/finish`, { words, tries: [], times });
  let mine = await get();
  assert.equal(mine.get('clean-quarter')!.count, 1);
  for (let i = 0; i < 4; i++) await ok(a.token, 'POST', '/me/random', { id: `card-${i}`, size: 4, seconds: 180, tiles: s.board.tiles, words, tries: [], times });
  mine = await get();
  assert.equal(mine.get('clean-quarter')!.count, 5);
  assert.equal(mine.get('clean-quarter')!.unlocks.title, 'Flawless');

  const saved = await ok<{ user: { card: { title: string; emblem: string } } }>(a.token, 'POST', '/me/card', { title: 'clean-quarter', emblem: 'halo' });
  assert.deepEqual(saved.user.card, { title: 'Flawless', emblem: 'halo', style: 'felt' });
  const seen = await ok<PlayerProfile>(b.token, 'GET', `/users/${a.user.id}/card`);
  assert.equal(seen.user.card?.title, 'Flawless');
  assert.equal(seen.stats.games, 1);
  assert.equal(seen.stats.earned, [...mine.values()].filter((x) => x.count).length);
  assert.equal((await ok<MeResponse>(a.token, 'GET', '/auth/me')).user.card?.emblem, 'halo');

  // A card made with a title and emblem that have since been taken out gets the plain ones, and can still be changed.
  ctx.db.run('UPDATE users SET card = ? WHERE id = ?', JSON.stringify({ title: 'half', emblem: 'soap', style: 'tape' }), a.user.id);
  assert.deepEqual((await ok<MeResponse>(a.token, 'GET', '/auth/me')).user.card, { title: 'Word Hunter', emblem: 'letter', style: 'tape' });
  const changed = await ok<{ user: { card: unknown } }>(a.token, 'POST', '/me/card', { style: 'navy' });
  assert.deepEqual(changed.user.card, { title: 'Word Hunter', emblem: 'letter', style: 'navy' });
  assert.equal((await call(a.token, 'POST', '/me/card', { emblem: 'soap' })).status, 400, 'gone');

  // The same words from an app that doesn't send timings can't count as flawless.
  await ok(b.token, 'POST', `/daily/${day}/start`);
  await ok(b.token, 'POST', `/daily/${day}/finish`, { words });
  assert.equal((await ok<{ badges: Badge[] }>(b.token, 'GET', '/me/badges')).badges.find((x) => x.id === 'clean-quarter')!.count, 0);

  // Timed random boards count too, once each, and only their real words do.
  const board = { id: 'random-1', size: 4, seconds: 180, tiles: s.board.tiles, words: [...words, 'notaword'], tries: [], times };
  await ok(a.token, 'POST', '/me/random', board);
  await ok(a.token, 'POST', '/me/random', board);
  mine = await get();
  assert.equal(mine.get('random250')!.progress!.have, 5, 'sent twice, counted once');
  assert.equal(mine.get('words10k')!.progress!.have, words.length * 6);

  // With no timer, a board counts for the achievements that allow it and nothing else.
  assert.equal((await call(a.token, 'POST', '/me/random', { ...board, id: 'random-x', seconds: 60 })).status, 400);
  const lock = async (id: string) => (await ok<{ themes: ThemeUnlock[] }>(a.token, 'GET', '/me/themes')).themes.find((t) => t.id === id)!;
  assert.equal((await lock('retropc')).unlocked, false);
  assert.equal((await lock('pocket')).progress!.have, 5, '10 or more words on a random board');
  const slow = dict.solve(s.board.tiles, 4).slice(-25);
  for (let i = 0; i < 3; i++) {
    assert.equal((await lock('retropc')).progress!.have, i);
    await ok(a.token, 'POST', '/me/random', { ...board, id: `random-slow-${i}`, seconds: 0, words: slow, times: Object.fromEntries(slow.map((x, k) => [x, k * 60])) });
  }
  const retro = await lock('retropc');
  assert.equal(retro.unlocked, true);
  assert.equal(retro.by.name, 'No error messages');
  assert.ok(retro.at! > 0, 'and when');
  mine = await get();
  assert.equal(mine.get('t-retropc')!.unlocks.theme, 'retropc');
  assert.equal(mine.get('random250')!.progress!.have, 5, 'not a board with no timer');
  assert.equal(mine.get('words10k')!.progress!.have, words.length * 6, 'nor toward totals');
  assert.equal((await call(a.token, 'POST', '/me/random', { ...board, id: 'random-3', tiles: Array(16).fill('E') })).status, 400);
});
