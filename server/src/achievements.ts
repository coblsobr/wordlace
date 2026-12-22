// Every achievement: what it's called, how it's earned, and what it unlocks: always a title for
// your player card, often an emblem or a background, and for some a theme for the whole app.
// The app draws emblems and backgrounds by id (app/src/cards) and themes too (app/src/theme.ts).
//
// `board` checks look at one finished board, so they count on daily boards, private matches and
// timed random boards alike, once per board. `count` checks look at everything you've played.
// Random boards with no timer only count for the few marked `untimed`, which count with any timer.
import { addDays, areAdjacent, totalScore } from '../../shared/game.ts';
import { THEME_UNLOCKS } from '../../shared/themeUnlocks.ts';
import { OPPOSITES, RUDE, THEMES } from './themes.ts';

/** One finished board. */
export interface PlayedBoard {
  kind: 'daily' | 'match' | 'random';
  size: number;
  /** The timer it was played with; 0 for none (random boards only). */
  seconds: number;
  tiles: string[];
  /** Every word on it, longest first. */
  all: string[];
  found: string[];
  /** Non-words traced on it. */
  tries: string[];
  /** Seconds into the game for each word and try; null if it was played on an app version that didn't send them. */
  times: Record<string, number> | null;
}

export interface DailyFact {
  day: string;
  score: number;
}

export interface MatchFact {
  won: boolean;
  /** Everyone's final totals, yours first. */
  totals: number[];
  target: number;
  /** Scores for each round, yours first (same order as totals). */
  rounds: number[][];
}

export interface RoundFact {
  /** Your points once shared words were crossed off. */
  score: number;
  words: number;
  crossed: number;
  /** Most words any other player found. */
  others: number;
  /** You and someone else tried the same non-word. */
  sharedTry: boolean;
}

export interface Facts {
  /** Finished daily boards, oldest first. */
  days: DailyFact[];
  /** Lengths of each run of daily boards played on consecutive days. */
  runs: number[];
  /** Daily boards where you found a word nobody else did, and where you found five of them. */
  onlyYouDays: number;
  onlyFiveDays: number;
  /** Daily boards where you beat every friend who played. */
  topDays: number;
  friends: number;
  hosted: number;
  wins: number;
  matches: MatchFact[];
  rounds: RoundFact[];
  /** Totals over every board, timed random boards included. */
  words: number;
  points: number;
  randoms: number;
  /** Different words found on daily boards and in matches. */
  vocab: number;
  /** First letters of every word you've ever found. */
  letters: Set<string>;
  /** On how many boards each per-board check (and each of COUNTERS) came true. */
  hits: Map<string, number>;
}

export interface Achievement {
  id: string;
  section: string;
  /** A few characters for the medal. */
  mark: string;
  name: string;
  description: string;
  title: string;
  emblem?: string;
  style?: string;
  /** A theme for the app. Never on anything that needs other players: with nobody to play, it'd stay locked. */
  theme?: string;
  /** What one board adds: true for 1, or how many words of some kind it had. */
  board?: (b: PlayedBoard) => boolean | number;
  /** How much the `board` check has to add up to, over any number of boards (1 if not given). */
  need?: number;
  /** This `board` check also counts on random boards with no timer, where most would be too easy. */
  untimed?: true;
  count?: (f: Facts) => number;
  /** While locked: how far along you are, for ones that take a while. */
  progress?: (f: Facts) => { have: number; need: number };
  /** Earned by having this many other achievements. */
  collect?: number;
}

export const SECTIONS: { id: string; name: string }[] = [
  { id: 'themes', name: 'Themes' },
  { id: 'share', name: 'Share of the board' },
  { id: 'clean', name: 'No mistakes' },
  { id: 'words', name: 'Big words' },
  { id: 'letters', name: 'Letter tricks' },
  { id: 'groups', name: 'Word groups' },
  { id: 'speed', name: 'Against the clock' },
  { id: 'score', name: 'Scores and totals' },
  { id: 'days', name: 'Day by day' },
  { id: 'match', name: 'Friends and matches' },
  { id: 'odd', name: 'Odds and ends' },
  { id: 'all', name: 'Collecting' },
];

// ------------------------------------------------------------------ helpers

const share = (b: PlayedBoard) => (b.all.length ? b.found.length / b.all.length : 0);
const long = (b: PlayedBoard, n: number) => b.found.filter((w) => w.length >= n).length;
const matching = (b: PlayedBoard, re: RegExp) => b.found.filter((w) => re.test(w)).length;
const has = (b: PlayedBoard, re: RegExp, n = 1) => matching(b, re) >= n;
const most = (keys: string[]) => {
  const n = new Map<string, number>();
  let top = 0;
  for (const k of keys) {
    n.set(k, (n.get(k) ?? 0) + 1);
    top = Math.max(top, n.get(k)!);
  }
  return top;
};
const reversed = (w: string) => [...w].reverse().join('');

/** No wrong tries, and at least this many words (only known when the app sent its timings). */
const clean = (b: PlayedBoard, words: number) => !!b.times && b.tries.length === 0 && b.found.length >= words;

/** When each word was found, in order. */
const findTimes = (b: Pick<PlayedBoard, 'found' | 'times'>) =>
  b.found.map((w) => b.times?.[w]).filter((t): t is number => t !== undefined).sort((x, y) => x - y);

/** Longest run of words with no wrong try in between. */
function rightInARow(b: PlayedBoard): number {
  if (!b.times) return 0;
  const wrong = new Set(b.tries);
  const seq = [...b.found, ...b.tries].filter((w) => b.times![w] !== undefined).sort((x, y) => b.times![x] - b.times![y]);
  let run = 0;
  let top = 0;
  for (const w of seq) {
    run = wrong.has(w) ? 0 : run + 1;
    top = Math.max(top, run);
  }
  return top;
}

/** The most words found within any `secs` seconds. */
export function mostWithin(b: Pick<PlayedBoard, 'found' | 'times'>, secs: number): number {
  const at = findTimes(b);
  let top = 0;
  for (let from = 0, i = 0; i < at.length; i++) {
    while (at[i] - at[from] > secs) from++;
    top = Math.max(top, i - from + 1);
  }
  return top;
}

/** Were n words found within any `secs` seconds? */
const burst = (b: PlayedBoard, n: number, secs: number) => mostWithin(b, secs) >= n;

/** Longest chain that adds one letter at a time to the front or back: ART, TART, START, STARTS. */
function growth(words: string[]): number {
  const set = new Set(words);
  const depth = new Map<string, number>();
  const of = (w: string): number => {
    const known = depth.get(w);
    if (known) return known;
    let d = 0;
    for (const x of [w.slice(1), w.slice(0, -1)]) if (set.has(x)) d = Math.max(d, of(x));
    depth.set(w, d + 1);
    return d + 1;
  };
  return Math.max(0, ...words.map(of));
}

/** Can the found words be traced so that, between them, they touch every tile? */
function usesEveryTile(b: PlayedBoard): boolean {
  const tiles = b.tiles.map((t) => t.toLowerCase());
  const touched = new Set<number>();
  for (const w of b.found) {
    const path: number[] = [];
    const walk = (i: number, pos: number): boolean => {
      if (!w.startsWith(tiles[i], pos)) return false;
      path.push(i);
      const next = pos + tiles[i].length;
      let ok = next === w.length;
      if (!ok) for (let n = 0; n < tiles.length; n++) if (!path.includes(n) && areAdjacent(b.size, i, n) && walk(n, next)) ok = true;
      if (ok) touched.add(i);
      path.pop();
      return ok;
    };
    for (let i = 0; i < tiles.length; i++) walk(i, 0);
    if (touched.size === tiles.length) return true;
  }
  return false;
}

const best = (runs: number[]) => Math.max(0, ...runs);
const streak = (n: number): Pick<Achievement, 'count' | 'progress'> => ({
  count: (f) => f.runs.reduce((sum, r) => sum + Math.floor(r / n), 0),
  progress: (f) => ({ have: Math.min(n, best(f.runs)), need: n }),
});
/** Earned once, when a running total gets there. */
const reach = (n: number, of: (f: Facts) => number): Pick<Achievement, 'count' | 'progress'> => ({
  count: (f) => (of(f) >= n ? 1 : 0),
  progress: (f) => ({ have: Math.min(n, of(f)), need: n }),
});
/** Earned every n. */
const every = (n: number, of: (f: Facts) => number): Pick<Achievement, 'count' | 'progress'> => ({
  count: (f) => Math.floor(of(f) / n),
  progress: (f) => ({ have: Math.min(n, of(f)), need: n }),
});
const onDate = (monthDay: string) => (f: Facts) => f.days.filter((d) => d.day.endsWith(monthDay)).length;
const weekday = (day: string) => new Date(`${day}T00:00:00Z`).getUTCDay();
const won = (f: Facts, ok: (m: MatchFact) => boolean) => f.matches.filter((m) => m.won && m.totals.length > 1 && m.totals[0] >= m.target && ok(m)).length;
const margin = (m: MatchFact) => m.totals[0] - Math.max(...m.totals.slice(1));
/** How many words from one of the word groups a board had. */
const group = (id: keyof typeof THEMES) => (b: PlayedBoard) => b.found.filter((w) => (THEMES[id] as Set<string>).has(w)).length;

/** Was the same number of words found in each minute of a 3:00 game (and at least 4)? */
function sameEveryMinute(b: PlayedBoard): boolean {
  if (b.seconds !== 180) return false;
  const n = [0, 0, 0];
  for (const t of findTimes(b)) n[Math.min(2, Math.floor(t / 60))]++;
  return n[0] >= 4 && n[0] === n[1] && n[1] === n[2];
}

/** Words with a letter you don't say, like KNEE, WRAP, LAMB or SIGH. */
const SILENT = /^(kn|wr|gn|ps|rh|who(?![ao])|heir|hour|hon(est|or)|alms|isle|two)|((?<!i)a|i|o|u)mbs?$|igns?$|igned$|igh|(t|w|b|ch|st)alk|^(be)?half|^calf|^(b|c|p|ps)alm|sword|answer|debt|doubt|subtle|island|aisle|st(le|en)s?$|ghost/;

const big = (b: PlayedBoard) => b.size === 5;

/** Things counted per board for the `count` checks to use (kept with the other hits, never shown). */
const COUNTERS: Record<string, (b: PlayedBoard) => boolean> = {
  _random10: (b) => b.kind === 'random' && b.found.length >= 10,
  _spooky: (b) => group('spooky')(b) > 0,
  _silent: (b) => has(b, SILENT),
  _seven: (b) => long(b, 7) > 0,
  _eight: (b) => long(b, 8) > 0,
  _half: (b) => b.seconds === 180 && share(b) >= 0.5,
  _food: (b) => group('food')(b) > 0,
};

/** Was this player ever this far behind the leader after a round? */
function trailedBy(m: MatchFact, n: number): boolean {
  const sums = m.totals.map(() => 0);
  return m.rounds.some((r) => {
    r.forEach((s, i) => (sums[i] += s));
    return Math.max(...sums) - sums[0] >= n;
  });
}

function personalBests(f: Facts): number {
  let top = 0;
  let n = 0;
  f.days.forEach((d, i) => {
    if (i >= 3 && d.score > top) n++;
    top = Math.max(top, d.score);
  });
  return n;
}

function risingRuns(f: Facts): number {
  let run = 0;
  let n = 0;
  f.days.forEach((d, i) => {
    const prev = f.days[i - 1];
    run = prev && addDays(prev.day, 1) === d.day && d.score > prev.score ? run + 1 : 0;
    if (run === 3) {
      n++;
      run = 0;
    }
  });
  return n;
}

// ------------------------------------------------------------------ the list

type Rest = Omit<Achievement, 'id' | 'section' | 'mark' | 'name' | 'description' | 'title'>;
const inSection = (section: string, rows: [id: string, mark: string, name: string, description: string, title: string, rest: Rest][]): Achievement[] =>
  rows.map(([id, mark, name, description, title, rest]) => ({ id, section, mark, name, description, title, ...rest }));

/** Goes up whenever the rules change, so the app knows that anything your past games have just
    earned under the new ones isn't news from the game you happened to finish next. */
export const RULES = 3;

/** In the order they're shown. Ids are saved with each player, so never change or reuse one. */
export const ACHIEVEMENTS: Achievement[] = [
  // One for every theme but the original. All can be earned alone, and all but the last three on
  // standard boards (4×4 at 3:00, like the daily one). One great game mustn't unlock a pile of
  // them, so only Groovy (a high score) and Terminal (half the board) are simply for playing well. The rest take a way of playing that rules the
  // others out, build up over many games, or come down to a rare word.
  ...([
    ['t-groovy', '40', 'groovy', 'Far Out', { board: (b) => totalScore(b.found) >= 40 }],
    // ('half' is what random boards were counted under when this was a different achievement.)
    ['t-terminal', '50%', 'terminal', 'Elite Hacker', { count: (f) => (f.hits.get('_half') ?? 0) + (f.hits.get('half') ?? 0) }],
    ['t-comic', '3·3·3', 'comic', 'KAPOW!', { board: (b) => b.found.length >= 15 && b.found.every((w) => w.length === 3) }],
    ['t-deco', '5+', 'deco', "The Bee's Knees", { board: (b) => b.found.length >= 7 && b.found.every((w) => w.length >= 5) }],
    ['t-scrapbook', 'A B C', 'scrapbook', 'Bits and Pieces', { board: (b) => b.found.length >= 10 && most(b.found.map((w) => w[0])) === 1 }],
    ['t-steampunk', '=', 'steampunk', 'Well-Oiled Machine', { board: sameEveryMinute }],
    ['t-western', '4/15', 'western', 'Fastest in the West', { need: 5, board: (b) => (findTimes(b)[3] ?? Infinity) <= 15 }],
    ['t-retropc', '30', 'retropc', 'Turn It Off and On Again', { untimed: true, need: 3, board: (b) => clean(b, 30) }],
    ['t-arcade', '2.5K', 'arcade', 'High Score', { ...reach(2500, (f) => f.points) }],
    ['t-diner', 'PIE', 'diner', 'Order Up', { ...reach(20, (f) => f.hits.get('_food') ?? 0) }],
    ['t-silent', 'KN', 'silent', 'Strong, Silent Type', { ...reach(5, (f) => f.hits.get('_silent') ?? 0) }],
    ['t-chalk', '7+', 'chalk', 'Extra Credit', { ...reach(5, (f) => f.hits.get('_seven') ?? 0) }],
    ['t-haunted', '13', 'haunted', 'Thirteenth Floor', { ...reach(13, (f) => f.hits.get('_spooky') ?? 0) }],
    ['t-pocket', '50', 'pocket', 'Low Battery', { ...reach(50, (f) => f.hits.get('_random10') ?? 0) }],
    ['t-airmail', '14', 'airmail', 'Neither Rain nor Snow', { ...streak(14) }],
    ['t-manuscript', '8+', 'manuscript', 'Master Scribe', { untimed: true, board: (b) => long(b, 8) > 0 }],
    ['bigboard', '5×5', 'circus', 'Go Big or Go Home', { board: (b) => big(b) && b.found.length >= 25 }],
    ['t-tiki', '60', 'tiki', 'On Island Time', { untimed: true, board: (b) => big(b) && b.found.length >= 60 }],
    ['t-synthwave', '15', 'synthwave', 'Outrun', { board: (b) => b.seconds === 90 && b.found.length >= 15 }],
  ] satisfies [id: string, mark: string, theme: string, title: string, rest: Rest][]).map(([id, mark, theme, title, rest]): Achievement => ({
    id, section: 'themes', mark, ...THEME_UNLOCKS[theme], title, theme, ...rest,
  })),
  // (Half a board's words in 3:00 unlocks a theme, above.)
  ...inSection('share', [
    ['tenth', '10%', 'Foot in the door', "Find 10% of a board's words, 3 times.", "Beginner's Luck", { need: 3, board: (b) => share(b) >= 0.1 }],
    ['s15', '15%', 'Warming up', "Find 15% of a board's words, 15 times.", 'Warming Up', { emblem: 'campfire', need: 15, board: (b) => share(b) >= 0.15 }],
    ['s20', '20%', 'One in five', "Find 20% of a board's words, 50 times.", 'Treasure Hunter', { emblem: 'map', style: 'map', need: 50, board: (b) => share(b) >= 0.2 }],
    ['quarter', '25%', 'Quarter hoard', "Find 25% of a board's words, 4 times.", 'Quartermaster', { emblem: 'chest', need: 4, board: (b) => share(b) >= 0.25 }],
    ['s30', '30%', 'Deep pockets', "Find 30% of a board's words, 50 times.", 'Deep Pockets', { style: 'coins', need: 50, board: (b) => share(b) >= 0.3 }],
    ['s40', '40%', "Dragon's share", "Find 40% of a board's words.", 'The Dragon', { emblem: 'dragon', style: 'scales', board: (b) => share(b) >= 0.4 }],
    ['whole', '100%', 'Are you cheating?', 'Find every word on a board, with any timer or none. Honestly, how?', 'Definitely Cheating', { emblem: 'mask', style: 'tape', untimed: true, board: (b) => share(b) >= 1 }],
  ]),
  ...inSection('clean', [
    ['clean10', '10', 'Clean sheet', 'Find 10 words on a board without a single wrong try, 10 times.', 'Squeaky Clean', { emblem: 'soap', need: 10, board: (b) => clean(b, 10) }],
    ['clean20', '20', 'Steady hands', 'Find 20 words on a board without a single wrong try, 20 times.', 'Steady Hands', { style: 'marble', need: 20, board: (b) => clean(b, 20) }],
    ['clean-quarter', '25%', 'Flawless quarter', "Find 25% of a board's words without a single wrong try.", 'Flawless', { emblem: 'halo', style: 'holo', board: (b) => clean(b, 1) && share(b) >= 0.25 }],
    ['clean35', '35', 'Perfectionist', 'Find 35 words on a board without a single wrong try, 5 times.', 'Perfectionist', { need: 5, board: (b) => clean(b, 35) }],
    ['clean-long', '7+', 'No guesses', 'Find a word of 7+ letters on a board with 10 or more words and no wrong tries, 3 times.', 'Calculated', { need: 3, board: (b) => clean(b, 10) && long(b, 7) > 0 }],
    ['row10', '×10', 'On a roll', 'Get 10 words right in a row, on 10 boards.', 'On a Roll', { need: 10, board: (b) => rightInARow(b) >= 10 }],
    ['row20', '×20', 'Hot hand', 'Get 20 words right in a row, on 25 boards.', 'Hot Hand', { emblem: 'flame', style: 'flames', need: 25, board: (b) => rightInARow(b) >= 20 }],
    ['row30', '×30', "Can't miss", 'Get 30 words right in a row, on 50 boards.', "Can't Miss", { emblem: 'bullseye', need: 50, board: (b) => rightInARow(b) >= 30 }],
  ]),
  ...inSection('words', [
    ['six', '6', 'Stretching out', 'Find a 6-letter word.', 'Wordy', { board: (b) => b.found.some((w) => w.length === 6) }],
    ['long', '7+', 'Long word', 'Find a word with 7 or more letters.', 'Big Talker', { emblem: 'megaphone', board: (b) => long(b, 7) > 0 }],
    ['eight', '8×3', 'Great eights', 'Find a word of 8+ letters on 3 boards.', 'Heavyweight', { emblem: 'weight', ...reach(3, (f) => f.hits.get('_eight') ?? 0) }],
    ['nine', '9+', 'Dressed to the nines', 'Find a word with 9 or more letters.', 'Sesquipedalian', { emblem: 'crown', style: 'velvet', board: (b) => long(b, 9) > 0 }],
    ['six3', '6×3', 'Long game', 'Find three words of 6+ letters on one board, 10 times.', 'Playing the Long Game', { need: 10, board: (b) => long(b, 6) >= 3 }],
    ['six5', '6×5', 'Heavy lifting', 'Find five words of 6+ letters on one board.', 'Heavy Lifter', { board: (b) => long(b, 6) >= 5 }],
    ['seven2', '7×2', 'Double decker', 'Find two words of 7+ letters on one board.', 'Double Decker', { board: (b) => long(b, 7) >= 2 }],
    ['fives', '500', 'High five', 'Find 500 five-letter words in all.', 'High Fiver', { emblem: 'hand', need: 500, board: (b) => b.found.filter((w) => w.length === 5).length }],
    ['snob', '4+', 'Word snob', 'Find 10 or more words on a 4×4 board, none of them 3 letters.', 'Word Snob', { emblem: 'monocle', style: 'argyle', board: (b) => b.size === 4 && b.found.length >= 10 && b.found.every((w) => w.length > 3) }],
    ['ladder', '3–7', 'Up the ladder', 'Find words of 3, 4, 5, 6 and 7 letters on one board.', 'Social Climber', { emblem: 'ladder', board: (b) => [3, 4, 5, 6, 7].every((n) => b.found.some((w) => w.length === n)) }],
    ['longest', 'TOP', 'Top of the pile', 'Find the longest word on a board, 5 times.', 'Top of the Pile', { emblem: 'mountain', need: 5, board: (b) => b.all.length > 0 && b.found.some((w) => w.length === b.all[0].length) }],
    ['threes', 'ABC', 'Three-letter sweep', 'Find every 3-letter word on a board.', 'Clean Sweep', {
      emblem: 'broom',
      board: (b) => {
        const threes = b.all.filter((w) => w.length === 3);
        const mine = new Set(b.found);
        return threes.length >= 5 && threes.every((w) => mine.has(w));
      },
    }],
  ]),
  ...inSection('letters', [
    ['q', 'Q', 'Cue the Q', 'Find a word with a Q in it.', 'Behind the 8 Ball', { emblem: 'eightball', board: (b) => has(b, /q/) }],
    ['z', 'Z', "Catching Z's", 'Find a word with a Z in it.', "Catching Z's", { emblem: 'moon', board: (b) => has(b, /z/) }],
    ['x', 'X', 'X marks the spot', 'Find a word with an X in it.', 'Marks the Spot', { board: (b) => has(b, /x/) }],
    ['j', 'J', 'Jackpot', 'Find a word with a J in it.', 'Jackpot', { emblem: 'slots', board: (b) => has(b, /j/) }],
    ['doubles', 'OO', 'Seeing double', 'Find 200 words with a double letter in all.', 'Seeing Double', { emblem: 'glasses', need: 200, board: (b) => matching(b, /(.)\1/) }],
    ['novowel', 'BRR', 'Who needs vowels?', 'Find a word with no A, E, I, O or U.', 'Vowel Thief', { board: (b) => has(b, /^[^aeiou]+$/) }],
    ['vowel4', 'EIEIO', 'Vowel movement', 'Find a word with four or more vowels.', 'Vowel Movement', { emblem: 'tproll', board: (b) => has(b, /([aeiou].*){4}/) }],
    ['palindrome', 'EVE', 'Same both ways', 'Find 10 words that read the same backwards, like EVE or NOON.', 'Racecar', { emblem: 'butterfly', need: 10, board: (b) => b.found.filter((w) => w === reversed(w)).length }],
    ['mirror', '⇄', 'There and back', 'Find three words and their reverses on one board, like TAP and PAT.', 'Backwards', {
      style: 'chrome',
      board: (b) => {
        const mine = new Set(b.found);
        return b.found.filter((w) => w < reversed(w) && mine.has(reversed(w))).length >= 3;
      },
    }],
    ['scramble3', '×3', 'Scrambled', 'Find three words made of the same letters, like EAT, TEA and ATE, on 5 boards.', 'Scrambled', { emblem: 'egg', need: 5, board: (b) => most(b.found.map((w) => [...w].sort().join(''))) >= 3 }],
    ['scramble4', '×4', 'Extra scrambled', 'Find four words made of the same letters.', 'Extra Scrambled', { board: (b) => most(b.found.map((w) => [...w].sort().join(''))) >= 4 }],
    ['plurals', 'S', 'S is for more', 'Find 500 words ending in S in all.', 'Plural Offender', { emblem: 'snake', need: 500, board: (b) => matching(b, /[^s]s$/) }],
    ['past', 'ED', 'Past tense', 'Find 100 words ending in ED in all.', 'Living in the Past', { emblem: 'dino', need: 100, board: (b) => matching(b, /ed$/) }],
    ['er', 'ER', 'Um, er…', 'Find five words ending in ER on one board.', 'Um, Er…', { board: (b) => has(b, /er$/, 5) }],
    ['ing', 'ING', 'Doing things', 'Find three words ending in ING on one board.', 'Doing Things', { board: (b) => has(b, /.ing$/, 3) }],
    ['twister', 'T T', 'Tongue twister', 'Find 10 words starting with the same letter on one board, 10 times.', 'Tongue Twister', { emblem: 'tornado', need: 10, board: (b) => most(b.found.map((w) => w[0])) >= 10 }],
    ['rhyme', '~', 'Poet', 'Find five words of 4+ letters that end in the same three letters.', "Didn't Know It", { emblem: 'rose', board: (b) => most(b.found.filter((w) => w.length > 3).map((w) => w.slice(-3))) >= 5 }],
    ['growth', '+1', 'Growth spurt', 'Grow a word one letter at a time, four words long: ART, TART, START, STARTS.', 'Growth Spurt', { emblem: 'sprout', board: (b) => growth(b.found) >= 4 }],
    ['inorder', 'A–Z', 'In order', 'Find a word of 5+ letters whose letters are in ABC order, like BEGIN.', 'Alphabetical', { board: (b) => b.found.some((w) => w.length >= 5 && [...w].every((c, i) => !i || w[i - 1] <= c)) }],
    ['tiles', '16', 'Every last tile', 'Use every tile on the board in at least one of your words, 25 times.', 'No Tile Left Behind', { emblem: 'puzzle', style: 'tiles', need: 25, board: usesEveryTile }],
    ['alphabet', 'ABC', 'A to Z, nearly', 'Find words that start with 22 different letters, over as many boards as it takes.', 'Walking Alphabet', { style: 'crossword', ...reach(22, (f) => f.letters.size) }],
  ]),
  ...inSection('groups', [
    ['animals', '100', 'Zookeeper', 'Find 100 animals in all.', 'Zookeeper', { emblem: 'cat', style: 'leopard', need: 100, board: group('animals') }],
    ['food', '150', 'Snack attack', 'Find 150 foods and drinks in all.', 'Snack Attack', { emblem: 'pizza', style: 'gingham', need: 150, board: group('food') }],
    ['body', '50', 'Body language', 'Find 50 body parts in all.', 'Some Body', { emblem: 'skull', need: 50, board: group('body') }],
    ['colors', '20', 'Paint box', 'Find 20 colors in all.', 'Colorful Character', { emblem: 'palette', style: 'paint', need: 20, board: group('colors') }],
    ['family', '20', 'Family reunion', 'Find 20 relatives in all.', 'Black Sheep', { need: 20, board: group('family') }],
    ['weather', '25', 'Under the weather', 'Find 25 weather words in all.', 'Under the Weather', { emblem: 'cloud', style: 'storm', need: 25, board: group('weather') }],
    ['sea', '100', 'Shipshape', 'Find 100 words from the sea in all.', 'Old Salt', { emblem: 'anchor', style: 'waves', need: 100, board: group('sea') }],
    ['clothes', '50', 'Dress code', 'Find 50 things you can wear in all.', 'Best Dressed', { emblem: 'tophat', style: 'tartan', need: 50, board: group('clothes') }],
    ['money', '100', 'Cash in', 'Find 100 money words in all.', 'Money Bags', { emblem: 'moneybag', style: 'banknote', need: 100, board: group('money') }],
    ['music', '75', 'Band practice', 'Find 75 music words in all.', 'One-Hit Wonder', { emblem: 'note', style: 'staff', need: 75, board: group('music') }],
    ['home', '75', 'Home sweet home', "Find 75 things you'd find around a house in all.", 'Homebody', { emblem: 'house', need: 75, board: group('home') }],
    ['tools', '25', 'Handy', 'Find 25 tools in all.', 'Such a Tool', { emblem: 'hammer', style: 'wood', need: 25, board: group('tools') }],
    ['space', '10', 'Stargazer', 'Find 10 space words in all.', 'Space Cadet', { emblem: 'planet', style: 'stars', need: 10, board: group('space') }],
    ['time', '60', 'About time', 'Find 60 time words in all.', 'About Time', { emblem: 'hourglass', need: 60, board: group('time') }],
    ['numbers', '20', 'Count on it', 'Find 20 numbers in all.', 'Count Me In', { need: 20, board: group('numbers') }],
    ['plants', '100', 'Green thumb', 'Find 100 plants in all.', 'Green Thumb', { emblem: 'cactus', style: 'leaves', need: 100, board: group('plants') }],
    ['tales', '75', 'Once upon a time', 'Find 75 fairy tale words in all.', 'Once Upon a Time', { emblem: 'castle', style: 'brocade', need: 75, board: group('tales') }],
    ['spooky', '31', 'Things that go bump', 'Find 31 spooky words in all.', 'Boo!', { emblem: 'ghost', style: 'haunted', need: 31, board: group('spooky') }],
    ['sport', '150', 'Good sport', 'Find 150 sports words in all.', 'Good Sport', { emblem: 'football', need: 150, board: group('sport') }],
    ['jobs', '9', 'Day job', 'Find 9 jobs in all.', "Don't Quit Your Day Job", { emblem: 'briefcase', need: 9, board: group('jobs') }],
    ['feelings', '50', 'All the feels', 'Find 50 feelings in all.', 'All the Feels', { emblem: 'heart', style: 'hearts', need: 50, board: group('feelings') }],
    ['school', '40', 'Back to school', 'Find 40 school words in all.', "Teacher's Pet", { emblem: 'apple', style: 'ruled', need: 40, board: group('school') }],
    ['opposites', '↔', 'Opposites attract', 'Find a pair of opposites on one board, like HOT and COLD.', 'Opposites Attract', {
      emblem: 'yinyang',
      style: 'split',
      board: (b) => {
        const mine = new Set(b.found);
        return OPPOSITES.some(([x, y]) => mine.has(x) && mine.has(y));
      },
    }],
    ['rude', '#!@', 'Potty mouth', "Find a word you wouldn't say in front of your gran.", 'Potty Mouth', { emblem: 'bubble', board: (b) => b.found.some((w) => RUDE.has(w)) }],
  ]),
  ...inSection('speed', [
    ['quick', '6s', 'Quick draw', 'Find a word in the first 6 seconds, 50 times.', 'Quick Draw', { emblem: 'bolt', need: 50, board: (b) => findTimes(b)[0] <= 6 }],
    ['rapid', '3/6s', 'Rapid fire', 'Find three words within 6 seconds, on 25 boards.', 'Rapid Fire', { need: 25, board: (b) => burst(b, 3, 6) }],
    ['burst', '5/12s', 'Speed demon', 'Find five words within 12 seconds, on 100 boards.', 'Speed Demon', { emblem: 'rocket', style: 'speed', need: 100, board: (b) => burst(b, 5, 12) }],
    ['faststart', '10/45', 'Fast start', 'Find 10 words in the first 45 seconds, 10 times.', 'Fast Start', { emblem: 'stopwatch', need: 10, board: (b) => (findTimes(b)[9] ?? Infinity) <= 45 }],
    ['minute15', '15', 'Fast talker', 'Find 15 words within one minute, on 15 boards.', 'Fast Talker', { need: 15, board: (b) => burst(b, 15, 60) }],
    ['minute20', '20', 'Twenty a minute', 'Find 20 words within one minute.', 'Auctioneer', { emblem: 'gavel', style: 'warp', board: (b) => burst(b, 20, 60) }],
    ['steady', '20s', 'No dry spells', 'Play the whole clock and never go 20 seconds without a new word, 15 times.', 'Slow and Steady', {
      emblem: 'tortoise',
      need: 15, board: (b) => {
        const t = [0, ...findTimes(b), b.seconds];
        return t.length > 7 && t.every((x, i) => !i || x - t[i - 1] <= 20);
      },
    }],
    ['buzzer', '0:03', 'Buzzer beater', 'Find a word in the last 3 seconds, 10 times.', 'Buzzer Beater', { emblem: 'bell', style: 'bulbs', need: 10, board: (b) => findTimes(b).some((t) => t >= b.seconds - 3) }],
    ['late', '0:20', 'Late bloomer', 'Find a word of 6+ letters in the last 20 seconds, 5 times.', 'Late Bloomer', { need: 5, board: (b) => b.found.some((w) => w.length >= 6 && (b.times?.[w] ?? -1) >= b.seconds - 20) }],
    ['opener', '1st', 'Big opener', 'Make your first word 6 letters or longer.', 'Big Opener', { board: (b) => !!b.times && b.found.some((w) => w.length >= 6 && b.times![w] === findTimes(b)[0]) }],
  ]),
  ...inSection('score', [
    ['p20', '20', 'On the board', 'Score 20 points on a board, 5 times.', 'On the Board', { need: 5, board: (b) => totalScore(b.found) >= 20 }],
    ['p35', '35', 'Good haul', 'Score 35 points on a board, 50 times.', 'Good Haul', { need: 50, board: (b) => totalScore(b.found) >= 35 }],
    ['big-haul', '50+', 'Big haul', 'Score 50 points on a board, 15 times.', 'Long Hauler', { emblem: 'truck', style: 'gold', need: 15, board: (b) => totalScore(b.found) >= 50 }],
    ['w20', '20', 'Chatterbox', 'Find 20 words on one board, 100 times.', 'Chatterbox', { emblem: 'parrot', need: 100, board: (b) => b.found.length >= 20 }],
    ['w30', '30', 'Motormouth', 'Find 30 words on one board, 50 times.', 'Motormouth', { need: 50, board: (b) => b.found.length >= 30 }],
    ['w40', '40', 'Never shuts up', 'Find 40 words on one board, 10 times.', 'Never Shuts Up', { style: 'neon', need: 10, board: (b) => b.found.length >= 40 }],
    ['words500', '500', 'Bookworm', 'Find 500 words in all.', 'Bookworm', { emblem: 'worm', ...reach(500, (f) => f.words) }],
    ['words2500', '2.5K', 'Librarian', 'Find 2,500 words in all.', 'The Librarian', { style: 'shelf', ...reach(2500, (f) => f.words) }],
    ['words10k', '10K', 'Walking dictionary', 'Find 10,000 words in all.', 'Walking Dictionary', { style: 'dictionary', ...reach(10000, (f) => f.words) }],
    ['points1k', '1K', 'Point taken', 'Score 1,000 points in all.', 'Point Taken', { ...reach(1000, (f) => f.points) }],
    ['points10k', '10K', 'High roller', 'Score 10,000 points in all.', 'High Roller', { emblem: 'spade', ...reach(10000, (f) => f.points) }],
    ['vocab', '1K', 'Big vocabulary', 'Find 1,000 different words on daily boards and in matches.', 'Galaxy Brain', { emblem: 'brain', ...reach(1000, (f) => f.vocab) }],
  ]),
  ...inSection('days', [
    ['streak3', '3', 'Three in a row', 'Play the daily board 3 days in a row.', 'Getting Hooked', streak(3)],
    ['week', '7', 'Week streak', 'Play the daily board 7 days in a row.', 'Creature of Habit', streak(7)],
    ['month', '30', 'Month streak', 'Play the daily board 30 days in a row.', 'Unstoppable', { style: 'lava', ...streak(30) }],
    ['hundred', '100', 'Hundred-day streak', 'Play the daily board 100 days in a row.', 'Dedicated', { style: 'aurora', ...streak(100) }],
    ['regular', '25', 'Regular', 'Finish 25 daily boards.', 'The Usual, Please', { emblem: 'coffee', ...every(25, (f) => f.days.length) }],
    ['daily100', '100', 'Centurion', 'Finish 100 daily boards.', 'Centurion', { emblem: 'shield', ...reach(100, (f) => f.days.length) }],
    ['daily365', '365', 'A year of boards', 'Finish 365 daily boards.', 'Veteran', { emblem: 'medal', ...reach(365, (f) => f.days.length) }],
    ['weekend', 'S+S', 'Weekend warrior', 'Play the daily board on a Saturday and the Sunday after it.', 'Weekend Warrior', {
      count: (f) => {
        const days = new Set(f.days.map((d) => d.day));
        return f.days.filter((d) => weekday(d.day) === 6 && days.has(addDays(d.day, 1))).length;
      },
    }],
    ['newbest', 'PB', 'Personal best', 'Beat your best daily score (once you have three to your name).', 'Personal Best', { count: personalBests }],
    ['rising', '↗', 'On the up', 'Beat the score from the day before, three days running.', 'On the Up', { count: risingRuns }],
    ['christmas', '25', 'Merry wordsmas', 'Play the daily board on Christmas Day.', 'Merry Wordsmas', { emblem: 'tree', style: 'snow', count: onDate('-12-25') }],
    ['newyear', '1/1', 'New year, new words', "Play the daily board on New Year's Day.", 'New Year, New Words', { style: 'fireworks', count: onDate('-01-01') }],
    ['valentine', 'XOXO', 'Love letters', "Play the daily board on Valentine's Day.", 'Hopeless Romantic', { count: onDate('-02-14') }],
    ['halloween', '31', 'Trick or tile', 'Play the daily board on Halloween.', 'Trick or Tile', { emblem: 'pumpkin', count: onDate('-10-31') }],
    ['friday13', '13', 'Unlucky for some', 'Play the daily board on a Friday the 13th.', 'Unlucky for Some', { emblem: 'blackcat', count: (f) => f.days.filter((d) => d.day.endsWith('-13') && weekday(d.day) === 5).length }],
  ]),
  ...inSection('match', [
    ['friend', '+1', 'Good company', 'Add a friend.', 'Good Company', { count: (f) => f.friends }],
    ['friends5', '+5', 'Popular', 'Have five friends.', 'Popular', { ...reach(5, (f) => f.friends) }],
    ['host', 'VS', 'Host', 'Start a private match.', 'The Host', { emblem: 'partyhat', count: (f) => f.hosted }],
    ['only-you', 'Solo', 'Only you', 'Find a word nobody else found on a daily board.', 'One of a Kind', { emblem: 'unicorn', count: (f) => f.onlyYouDays }],
    ['only-five', '×5', 'Hidden gems', 'Find five words nobody else found on a daily board that three or more people played.', 'Hidden Gem', { emblem: 'gem', count: (f) => f.onlyFiveDays }],
    ['topday', '1st', 'Top of the table', 'Beat every friend who played on a daily board.', 'Top of the Table', { count: (f) => f.topDays }],
    ['first-win', 'W', 'Winner', 'Win a private match game.', 'Winner Winner', { emblem: 'glove', count: (f) => f.wins }],
    ['champion', '5W', 'Champion', 'Win 5 private match games.', 'Champion', { emblem: 'trophy', ...every(5, (f) => f.wins) }],
    ['wins25', '25W', 'Undisputed', 'Win 25 private match games.', 'Undisputed', { style: 'belt', ...reach(25, (f) => f.wins) }],
    ['games25', '25', 'Old rivals', 'Finish 25 private match games.', 'Old Rival', { ...reach(25, (f) => f.matches.length) }],
    ['untouchable', '0', 'Untouchable', 'Find 10 or more words in a round and have none crossed off, against someone who found 5 or more.', 'Untouchable', { emblem: 'ninja', style: 'stealth', count: (f) => f.rounds.filter((r) => r.words >= 10 && !r.crossed && r.others >= 5).length }],
    ['minds', '×10', 'Great minds', 'Have 10 or more words crossed off in one round.', 'Great Minds Think Alike', { count: (f) => f.rounds.filter((r) => r.crossed >= 10).length }],
    ['wrongtogether', '✗✗', 'Wrong together', 'Try the same made-up word as someone else in a round.', 'Partner in Crime', { count: (f) => f.rounds.filter((r) => r.sharedTry).length }],
    ['monster', '25', 'Monster round', 'Score 25 points in one round, after the crossing off.', 'Absolute Monster', { emblem: 'monster', style: 'slime', count: (f) => f.rounds.filter((r) => r.score >= 25 && r.others > 0).length }],
    ['photo', '≤3', 'Photo finish', 'Win a game by 3 points or fewer.', 'Photo Finish', { style: 'checkered', count: (f) => won(f, (m) => margin(m) <= 3) }],
    ['runaway', '25+', 'Runaway', 'Win a game by 25 points or more.', 'Runaway Train', { count: (f) => won(f, (m) => margin(m) >= 25) }],
    ['comeback', '-10', 'Comeback kid', 'Win a game after being 10 or more points behind.', 'Comeback Kid', { emblem: 'phoenix', count: (f) => won(f, (m) => trailedBy(m, 10)) }],
    ['domination', '100%', 'Total domination', 'Win a game of two or more rounds by winning every round.', 'Total Domination', { count: (f) => won(f, (m) => m.rounds.length >= 2 && m.rounds.every((r) => r.slice(1).every((s) => r[0] > s))) }],
    ['crowd', '5+', 'Full house', 'Finish a game with five or more players.', 'Life of the Party', { style: 'confetti', count: (f) => f.matches.filter((m) => m.totals.length >= 5).length }],
  ]),
  ...inSection('odd', [
    ['madeup', '12?', 'Making it up', "Try 12 things that aren't words on one board.", 'Making It Up', { emblem: 'clown', board: (b) => b.tries.length >= 12 }],
    ['speechless', '…', 'Speechless', 'Finish a board without finding a word.', 'Speechless', { emblem: 'tumbleweed', board: (b) => b.found.length === 0 }],
    ['blackjack', '21', 'Blackjack', 'Score exactly 21 points on a board.', 'Blackjack', { board: (b) => totalScore(b.found) === 21 }],
    ['answer', '42', 'The answer', 'Score exactly 42 points on a board.', 'The Answer to Everything', { emblem: 'alien', board: (b) => totalScore(b.found) === 42 }],
    ['dejavu', '=', 'Déjà vu', 'Get the same score on two daily boards in a row.', 'Déjà Vu', { count: (f) => f.days.filter((d, i) => i > 0 && d.score > 0 && d.score === f.days[i - 1].score).length }],
    ['meta', 'WORD', 'A word about words', 'Find 5 words about words, like WORD, SPELL, READ or TILE.', 'Word Nerd', { need: 5, board: (b) => matching(b, /^(words?|letters?|spells?|spelled|speller|spelling|reads?|reader|tiles?|hoards?|vowels?|nouns?|verbs?|texts?|poems?|rhymes?|puns?|slang|adverb|syllable|sentence|prose|write[sr]?|wrote|written|dialect)$/) }],
    ['random25', '25', 'Dice roller', 'Finish 25 timed random boards.', 'Dice Roller', { emblem: 'dice', ...every(25, (f) => f.randoms) }],
    ['random250', '250', 'Just one more', 'Finish 250 timed random boards.', 'Just One More', { style: 'dice', ...reach(250, (f) => f.randoms) }],
  ]),
  ...inSection('all', [
    ['got10', '10', 'Collector', 'Earn 10 different achievements.', 'Collector', { style: 'bronze', collect: 10 }],
    ['got25', '25', 'Show-off', 'Earn 25 different achievements.', 'Show-Off', { style: 'silver', collect: 25 }],
    ['got50', '50', 'Trophy hunter', 'Earn 50 different achievements.', 'Trophy Hunter', { style: 'rainbow', collect: 50 }],
    ['got75', '75', 'Overachiever', 'Earn 75 different achievements.', 'Overachiever', { emblem: 'star', style: 'diamond', collect: 75 }],
    ['got100', '100', 'The Hoarder', 'Earn 100 different achievements.', 'The Hoarder', { emblem: 'hoarder', style: 'hoard', collect: 100 }],
  ]),
];

export const BY_ID = new Map(ACHIEVEMENTS.map((a) => [a.id, a]));

const BOARD_CHECKS = ACHIEVEMENTS.filter((a) => a.board);

/** What one finished board counts toward, among the `board` checks and COUNTERS. An id is there
    more than once if the board adds more than 1 to it (say, three animals). */
export function boardHits(b: PlayedBoard): string[] {
  const add = (id: string, check: (b: PlayedBoard) => boolean | number) => Array<string>(Number(check(b))).fill(id);
  if (!b.seconds) return BOARD_CHECKS.filter((a) => a.untimed).flatMap((a) => add(a.id, a.board!));
  return [...BOARD_CHECKS.flatMap((a) => add(a.id, a.board!)), ...Object.entries(COUNTERS).flatMap(([id, check]) => add(id, check))];
}

// ------------------------------------------------------------------ player cards

/** Card pieces everyone has from the start. */
export const FREE_TITLES: Record<string, string> = { 'free-hunter': 'Word Hunter', 'free-new': 'New Here', 'free-looking': 'Just Looking' };
export const FREE_EMBLEMS = ['letter', 'quill', 'book', 'pencil'];
export const FREE_STYLES = ['felt', 'cream', 'slate', 'navy'];

/** What a player picked, as saved. */
export interface SavedCard {
  title: string;
  emblem: string;
  style: string;
}

export const DEFAULT_CARD: SavedCard = { title: 'free-hunter', emblem: 'letter', style: 'felt' };

export const titleText = (id: string): string | null => FREE_TITLES[id] ?? BY_ID.get(id)?.title ?? null;

