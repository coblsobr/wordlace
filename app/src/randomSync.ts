// Random boards can earn achievements, so when you're signed in each one is sent to the
// server once it's finished. Offline, they wait on the phone and go the next time it can.
import { ApiError, getToken, post } from './api';

export interface FinishedBoard {
  id: string;
  size: number;
  /** 0 with no timer. */
  seconds: number;
  tiles: string[];
  words: string[];
  tries: string[];
  times: Record<string, number>;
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
