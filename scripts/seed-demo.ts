// Fills a database with demo players, daily games, friendships and a group
// match, so you can click around without needing real friends yet.
//
//   DB_PATH=wordlace.sqlite npm run seed
//
// To see it as the demo player "amy", it prints a line to paste into the
// browser console on the app's page (players are tied to the device, so there
// is no other way to "log in" as someone).
import type { AddressInfo } from 'node:net';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { createApp } from '../server/src/app.ts';
import type { Ctx } from '../server/src/context.ts';
import { Db } from '../server/src/db.ts';
import { loadDictionary } from '../server/src/dictionary.ts';
import { addDays, localDay, seededRandom } from '../shared/game.ts';
import type { AuthResponse, GroupDetail, PlaySession } from '../shared/api.ts';

const dbPath = process.env.DB_PATH ?? path.resolve('wordlace.sqlite');
const secretFile = dbPath + '.secret';
if (!fs.existsSync(secretFile)) fs.writeFileSync(secretFile, crypto.randomBytes(24).toString('hex'));

const realNow = Date.now();
let clock = realNow;
const dict = loadDictionary();
const ctx: Ctx = {
  db: new Db(dbPath),
  dict,
  config: { secret: fs.readFileSync(secretFile, 'utf8').trim(), roundDeadlineMs: 24 * 3600_000, finalizeGraceMs: 90_000 },
  now: () => clock,
};
const server = createApp(ctx).listen(0);
await new Promise((r) => server.once('listening', r));
const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;

async function call<T = any>(token: string | null, method: string, p: string, body?: unknown): Promise<T> {
  const res = await fetch(base + p, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(`${method} ${p}: ${data.error}`);
  return data as T;
}

const rand = seededRandom(42);
/** A bot "finds" mostly common words, with a few longer or rarer ones by skill. */
function botWords(all: string[], skill: number): string[] {
  const out: string[] = [];
  for (const w of all) {
    const common = dict.isCommon(w);
    const p = (common ? 0.38 : 0.05) * skill * (w.length <= 4 ? 1.1 : w.length <= 6 ? 0.8 : 0.45);
    if (rand() < p) out.push(w);
  }
  return out;
}

const PEOPLE: [string, number][] = [
  ['amy', 1.0], ['ben', 0.8], ['cara', 1.25], ['dev', 0.6], ['eli', 0.95], ['fran', 1.1], ['gus', 0.7],
];

const users: Record<string, AuthResponse> = {};
for (const [name] of PEOPLE) {
  try {
    users[name] = await call<AuthResponse>(null, 'POST', '/auth/register', { username: name });
  } catch {
    // Already there from an earlier run: give this script its own login for them.
    const row = ctx.db.one<{ id: number; username: string; color: string }>('SELECT id, username, color FROM users WHERE username = ?', name)!;
    const token = crypto.randomBytes(24).toString('base64url');
    ctx.db.run('INSERT INTO sessions (token, user_id, created_at, last_seen) VALUES (?, ?, ?, ?)', token, row.id, realNow, realNow);
    users[name] = { token, user: { id: row.id, username: row.username, color: row.color } };
  }
}
const tok = (n: string) => users[n].token;

// Friends: amy knows everyone; a few others know each other.
const pairs = [['amy', 'ben'], ['amy', 'cara'], ['amy', 'dev'], ['amy', 'eli'], ['amy', 'fran'], ['ben', 'cara'], ['cara', 'eli']];
for (const [a, b] of pairs) {
  try {
    await call(tok(a), 'POST', '/friends/request', { username: b });
    await call(tok(b), 'POST', `/friends/${users[a].user.id}/accept`);
  } catch {
    // Already friends.
  }
}
// One pending request for amy to accept.
await call(tok('gus'), 'POST', '/friends/request', { username: 'amy' }).catch(() => {});

// Daily games for the last week. Amy skips today so you can play it yourself.
const today = localDay(new Date(realNow));
for (let back = 6; back >= 0; back--) {
  const day = addDays(today, -back);
  clock = Date.parse(day + 'T18:00:00Z');
  for (const [name, skill] of PEOPLE) {
    if (name === 'amy' && back === 0) continue;
    if (rand() < 0.15 && name !== 'amy') continue;
    try {
      const s = await call<PlaySession>(tok(name), 'POST', `/daily/${day}/start`);
      if (s.finished) continue;
      const all = dict.solve(s.board.tiles, s.board.size);
      await call(tok(name), 'POST', `/daily/${day}/finish`, { words: botWords(all, skill) });
    } catch (e) {
      console.warn((e as Error).message);
    }
  }
}

// A group match with two rounds played and a third waiting on amy.
clock = realNow - 3 * 3600_000;
const g = await call<GroupDetail>(tok('amy'), 'POST', '/groups', { name: 'Family Word Night', targetScore: 50, boardSize: 4, roundSeconds: 180 });
for (const n of ['ben', 'cara', 'eli']) await call(tok(n), 'POST', '/groups/join', { code: g.inviteCode });
let detail = await call<GroupDetail>(tok('amy'), 'POST', `/groups/${g.id}/matches`);
const players: [string, number][] = [['amy', 1.0], ['ben', 0.8], ['cara', 1.25], ['eli', 0.95]];
for (let round = 1; round <= 2; round++) {
  const rid = detail.match!.current!.id;
  for (const [name, skill] of players) {
    clock += 20 * 60_000;
    const s = await call<PlaySession>(tok(name), 'POST', `/rounds/${rid}/start`);
    const all = dict.solve(s.board.tiles, s.board.size);
    await call(tok(name), 'POST', `/rounds/${rid}/finish`, { words: botWords(all, skill * 1.3) });
  }
  // Everyone but amy has watched the reveal.
  for (const n of ['ben', 'cara', 'eli']) await call(tok(n), 'POST', `/rounds/${rid}/seen`);
  if (round === 1) await call(tok('amy'), 'POST', `/rounds/${rid}/seen`);
  detail = await call<GroupDetail>(tok('amy'), 'GET', `/groups/${g.id}`);
}
// In round 3, ben and cara have already played.
const r3 = detail.match?.current?.id;
if (r3) {
  for (const [name, skill] of [['ben', 0.8], ['cara', 1.25]] as const) {
    const s = await call<PlaySession>(tok(name), 'POST', `/rounds/${r3}/start`);
    await call(tok(name), 'POST', `/rounds/${r3}/finish`, { words: botWords(dict.solve(s.board.tiles, s.board.size), skill * 1.3) });
  }
}

// A second, smaller group with nothing started yet.
await call(tok('ben'), 'POST', '/groups', { name: 'Lunch Break', targetScore: 25, boardSize: 5, roundSeconds: 120 }).then((x: GroupDetail) =>
  call(tok('amy'), 'POST', '/groups/join', { code: x.inviteCode }),
);

clock = realNow;
if (process.env.SEED_TOKENS_FILE) {
  fs.writeFileSync(process.env.SEED_TOKENS_FILE, JSON.stringify(Object.fromEntries(Object.entries(users).map(([k, v]) => [k, v]))));
}
server.close();
ctx.db.close();
console.log(`Seeded ${dbPath}.`);
console.log('To play as "amy", open the app in a browser, paste this into the console, then reload:');
console.log(`localStorage.setItem('wl.token', '${tok('amy')}'); localStorage.setItem('wl.user', '${JSON.stringify(users.amy.user)}');`);
