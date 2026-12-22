// Random boards can earn achievements, so when you're signed in each one is sent to the
// server once it's finished, to count for achievements and stats. Offline, they wait on the phone
// and go the next time it can.
import { ApiError, getToken, post } from './api';
import { randomGames } from './randomHistory';

export interface FinishedBoard {
  id: string;
  size: number;
  /** 0 with no timer. */
  seconds: number;
  tiles: string[];
  words: string[];
  tries: string[];
  times: Record<string, number>;
  /** When it ended (ms), and how many seconds were played. */
  at: number;
  played: number;
}

const KEY = 'wl.random.unsent';
const KEEP = 40;

function unsent(): FinishedBoard[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}

function keep(list: FinishedBoard[]) {
  try {
    if (list.length) localStorage.setItem(KEY, JSON.stringify(list.slice(-KEEP)));
    else localStorage.removeItem(KEY);
  } catch {
    // no room: these just won't count
  }
}

let sending: Promise<void> | null = null;

/** Sends the boards that are waiting, oldest first; stops at the first that can't get through. */
export function sendRandomBoards(): Promise<void> {
  sending ??= (async () => {
    for (let next = unsent()[0]; next && getToken(); next = unsent()[0]) {
      try {
        await post('/me/random', next);
      } catch (e) {
        // One the server says is no good is dropped; anything else is worth another try later.
        if (!(e instanceof ApiError) || e.status !== 400) return;
      }
      const sent = next.id;
      keep(unsent().filter((b) => b.id !== sent));
    }
  })().finally(() => {
    sending = null;
  });
  return sending;
}

/** Counts a finished board: resolves once it (and any before it) has been sent, or can't be for now. */
export async function countRandomBoard(board: FinishedBoard): Promise<void> {
  if (!getToken()) return;
  keep([...unsent(), board]);
  await sending;
  await sendRandomBoards();
}

const OLD_SENT = 'wl.random.old-sent';

/** Once per phone: sends the timed boards in its history, so ones played before boards were sent
    in are in your stats too. (The server ignores any it already has.) */
export async function sendOldBoards(): Promise<void> {
  if (!getToken() || localStorage.getItem(OLD_SENT)) return;
  // Boards still waiting go first: they have their timings, and the history doesn't.
  await sendRandomBoards();
  if (unsent().length) return;
  for (const g of randomGames().reverse()) {
    if (!g.seconds) continue;
    try {
      const res = await post<{ saved?: boolean }>('/me/random', { id: g.id, size: g.size, seconds: g.seconds, tiles: g.tiles, words: g.found, at: g.at });
      // A server from before stats takes the board but doesn't keep it: wait for it to update.
      if (!res.saved) return;
    } catch (e) {
      if (!(e instanceof ApiError) || e.status !== 400) return; // try them all again next time
    }
  }
  localStorage.setItem(OLD_SENT, '1');
}
