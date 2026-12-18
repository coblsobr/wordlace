// Random boards you've played, kept on this phone (newest first) so you can look back at them
// from Settings. Random boards never touch the server.

export interface RandomGame {
  id: string;
  /** When it ended (ms). */
  at: number;
  size: number;
  /** The timer it was played with (0 = none). */
  seconds: number;
  tiles: string[];
  /** Every word on the board, longest first. */
  all: string[];
  found: string[];
  score: number;
  maxScore: number;
}

const KEY = 'wl.random.history';
const KEEP = 60;

export function randomGames(): RandomGame[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}

export function randomGame(id: string): RandomGame | null {
  return randomGames().find((g) => g.id === id) ?? null;
}

export function saveRandomGame(game: RandomGame) {
  let list = [game, ...randomGames().filter((g) => g.id !== game.id)].slice(0, KEEP);
  // If the phone's storage is full, keep fewer old games rather than none.
  while (list.length) {
    try {
      localStorage.setItem(KEY, JSON.stringify(list));
      return;
    } catch {
      list = list.slice(0, Math.floor(list.length / 2));
    }
  }
}
