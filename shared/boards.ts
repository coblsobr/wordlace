import type { Dictionary } from './dictionary.ts';
import { cyrb53, seededRandom } from './game.ts';

// The real dice, one string of six faces each (Q is the "Qu" face): the 16 in Boggle since 1987,
// and the 25 in Big Boggle. Every letter on a board is one face of one die, so each letter turns
// up exactly as often as it does in the box: Z, Qu, J, X and K are each on one die, so each is on
// about one 4×4 board in six.
const DICE: Record<number, string[]> = {
  4: `AAEEGN ABBJOO ACHOPS AFFKPS AOOTTW CIMOTU DEILRX DELRVY
      DISTTY EEGHNW EEINSU EHRTVW EIOSST ELRTTY HIMNUQ HLNNRZ`.split(/\s+/),
  5: `AAAFRS AAEEEE AAFIRS ADENNN AEEEEM AEEGMU AEGMNN AFIRSY BJKQXZ
      CCENST CEIILT CEILPT CEIPST DDHNOT DHHLOR DHLNOR DHLNOR EIIITT
      EMOTTT ENSSSU FIPRSY GORRVW IPRRRY NOOTUW OOOTTU`.split(/\s+/),
};
const face = (c: string) => (c === 'Q' ? 'QU' : c);

/** A board with fewer words than `good` is shaken again: the same letters, in new places. */
const WORDS: Record<number, { good: number; least: number }> = { 4: { good: 60, least: 30 }, 5: { good: 90, least: 45 } };
const SHAKES = 40;

export interface GeneratedBoard {
  size: number;
  tiles: string[];
  words: string[];
}

function shuffle<T>(list: T[], rand: () => number): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/**
 * Makes a board from a seed string by rolling the dice. The same seed always gives the same board
 * (as long as the word list and this code don't change, which is why boards are saved to the
 * database once made).
 *
 * Poor boards are only ever improved by moving the letters that were rolled, never by rolling
 * others, which would make rare letters rarer. The one exception is a roll that can't make a
 * playable board however it's shaken (nearly all consonants, say): a few in a thousand.
 */
export function generateBoard(seed: string, size: number, dict: Dictionary): GeneratedBoard {
  const { good, least } = WORDS[size];
  for (let roll = 0; ; roll++) {
    const rand = seededRandom(cyrb53(`${seed}#${size}#${roll}`));
    const letters = DICE[size].map((die) => face(die[Math.floor(rand() * 6)]));
    let best: GeneratedBoard | null = null;
    for (let i = 0; i < SHAKES && (best?.words.length ?? 0) < good; i++) {
      const tiles = shuffle(letters, rand);
      const words = dict.solve(tiles.map((t) => t.toLowerCase()), size);
      if (!best || words.length > best.words.length) best = { size, tiles, words };
    }
    if (best!.words.length >= least || roll >= 20) return best!;
  }
}

/** Could these letters have come up on a board? (Up to three of a letter always could, on boards
    from before the game used real dice.) */
export function couldBeBoard(tiles: string[], size: number): boolean {
  return (
    tiles.length === size * size &&
    tiles.every((t) => /^([A-PR-Z]|QU)$/.test(t)) &&
    [...new Set(tiles)].every((t) => tiles.filter((x) => x === t).length <= Math.max(3, DICE[size].filter((die) => die.includes(t[0])).length))
  );
}
