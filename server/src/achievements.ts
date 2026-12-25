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
  /** Daily boards where you found a word nobody else did. */
  onlyYouDays: number;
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
  { id: 'skill', name: 'Showing off' },
  { id: 'letters', name: 'Letter tricks' },
  { id: 'groups', name: 'Word groups' },
  { id: 'speed', name: 'Against the clock' },
  { id: 'days', name: 'Day by day' },
  { id: 'match', name: 'Against others' },
  { id: 'odd', name: 'Odds and ends' },
  { id: 'totals', name: 'The long haul' },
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
const onDate = (monthDay: string) => (f: Facts) => f.days.filter((d) => d.day.endsWith(monthDay)).length;
const weekday = (day: string) => new Date(`${day}T00:00:00Z`).getUTCDay();
const won = (f: Facts, ok: (m: MatchFact) => boolean) => f.matches.filter((m) => m.won && m.totals.length > 1 && m.totals[0] >= m.target && ok(m)).length;
const margin = (m: MatchFact) => m.totals[0] - Math.max(...m.totals.slice(1));
/** How many words from one of the word groups a board had. */
const group = (id: keyof typeof THEMES) => (b: PlayedBoard) => b.found.filter((w) => (THEMES[id] as Set<string>).has(w)).length;

/** Was the same number of words found in each minute of a 3:00 game (and at least 3)? */
function sameEveryMinute(b: PlayedBoard): boolean {
  if (b.seconds !== 180) return false;
  const n = [0, 0, 0];
  for (const t of findTimes(b)) n[Math.min(2, Math.floor(t / 60))]++;
  return n[0] >= 3 && n[0] === n[1] && n[1] === n[2];
}

/** Words with a letter you don't say, like KNEE, WRAP, LAMB or SIGH. */
const SILENT = /^(kn|wr|gn|ps|rh|who(?![ao])|heir|hour|hon(est|or)|alms|isle|two)|((?<!i)a|i|o|u)mbs?$|igns?$|igned$|igh|(t|w|b|ch|st)alk|^(be)?half|^calf|^(b|c|p|ps)alm|sword|answer|debt|doubt|subtle|island|aisle|st(le|en)s?$|ghost/;

const big = (b: PlayedBoard) => b.size === 5;

/** The letters hardest to find. (Counted under these names since before they were one achievement.) */
const RARE = ['j', 'q', 'x', 'z'];

/** Things counted per board for the `count` checks to use (kept with the other hits, never shown). */
const COUNTERS: Record<string, (b: PlayedBoard) => boolean> = {
  ...Object.fromEntries(RARE.map((c) => [c, (b: PlayedBoard) => b.found.some((w) => w.includes(c))])),
  _random10: (b) => b.kind === 'random' && b.found.length >= 8, // (it was 10 before boards were rolled with real dice)
  _spooky: (b) => group('spooky')(b) > 0,
  _silent: (b) => has(b, SILENT),
  _seven: (b) => long(b, 7) > 0,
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
export const RULES = 5;

/** In the order they're shown. Ids are saved with each player, so never change or reuse one. */
export const ACHIEVEMENTS: Achievement[] = [
  // One for every theme but the original. All can be earned alone, and all but the last three on
  // standard boards (4×4 at 3:00, like the daily one). One great game mustn't unlock a pile of
  // them, so only Groovy (a high score) and Terminal (half the board) are simply for playing well. The rest take a way of playing that rules the
  // others out, build up over many games, or come down to a rare word.
  ...([
    ['t-groovy', '30', 'groovy', 'Far Out', { board: (b) => totalScore(b.found) >= 30 }],
    // ('half' is what random boards were counted under when this was a different achievement.)
    ['t-terminal', '50%', 'terminal', 'Elite Hacker', { count: (f) => (f.hits.get('_half') ?? 0) + (f.hits.get('half') ?? 0) }],
    ['t-comic', '3·3·3', 'comic', 'KAPOW!', { board: (b) => b.found.length >= 12 && b.found.every((w) => w.length === 3) }],
    ['t-deco', '5+', 'deco', "The Bee's Knees", { board: (b) => b.found.length >= 5 && b.found.every((w) => w.length >= 5) }],
    ['t-scrapbook', 'A B C', 'scrapbook', 'Bits and Pieces', { board: (b) => b.found.length >= 9 && most(b.found.map((w) => w[0])) === 1 }],
    ['t-steampunk', '=', 'steampunk', 'Well-Oiled Machine', { board: sameEveryMinute }],
    ['t-western', '3/15', 'western', 'Fastest in the West', { need: 5, board: (b) => (findTimes(b)[2] ?? Infinity) <= 15 }],
    ['t-retropc', '25', 'retropc', 'Turn It Off and On Again', { untimed: true, need: 3, board: (b) => clean(b, 25) }],
    ['t-arcade', '1.5K', 'arcade', 'High Score', { ...reach(1500, (f) => f.points) }],
    ['t-diner', 'PIE', 'diner', 'Order Up', { ...reach(15, (f) => f.hits.get('_food') ?? 0) }],
    ['t-silent', 'KN', 'silent', 'Strong, Silent Type', { ...reach(5, (f) => f.hits.get('_silent') ?? 0) }],
    ['t-chalk', '7+', 'chalk', 'Extra Credit', { ...reach(3, (f) => f.hits.get('_seven') ?? 0) }],
    ['t-haunted', '13', 'haunted', 'Thirteenth Floor', { ...reach(13, (f) => f.hits.get('_spooky') ?? 0) }],
    ['t-pocket', '50', 'pocket', 'Low Battery', { ...reach(50, (f) => f.hits.get('_random10') ?? 0) }],
    ['t-airmail', '14', 'airmail', 'Neither Rain nor Snow', { ...streak(14) }],
    ['t-manuscript', '8+', 'manuscript', 'Master Scribe', { untimed: true, board: (b) => long(b, 8) > 0 }],
    ['bigboard', '5×5', 'circus', 'Go Big or Go Home', { board: (b) => big(b) && b.found.length >= 20 }],
    ['t-tiki', '50', 'tiki', 'On Island Time', { untimed: true, board: (b) => big(b) && b.found.length >= 50 }],
    ['t-synthwave', '12', 'synthwave', 'Outrun', { board: (b) => b.seconds === 90 && b.found.length >= 12 }],
  ] satisfies [id: string, mark: string, theme: string, title: string, rest: Rest][]).map(([id, mark, theme, title, rest]): Achievement => ({
    id, section: 'themes', mark, ...THEME_UNLOCKS[theme], title, theme, ...rest,
  })),
  // Each of the rest unlocks an emblem, a background or both, and no two are the same feat with a
  // bigger number. (Half a board's words in 3:00 unlocks a theme, above.)
  ...inSection('skill', [
    ['quarter', '25%', 'Quarter hoard', "Find 25% of a board's words, 4 times.", 'Quartermaster', { emblem: 'chest', style: 'coins', need: 4, board: (b) => share(b) >= 0.25 }],
    ['s40', '40%', "Dragon's share", "Find 40% of a board's words.", 'The Dragon', { emblem: 'dragon', style: 'scales', board: (b) => share(b) >= 0.4 }],
    ['whole', '100%', 'Are you cheating?', 'Find every word on a board, with any timer or none. Honestly, how?', 'Definitely Cheating', { emblem: 'mask', untimed: true, board: (b) => share(b) >= 1 }],
    ['clean-quarter', '25%', 'Flawless quarter', "Find 25% of a board's words without a single wrong try.", 'Flawless', { emblem: 'halo', style: 'holo', board: (b) => clean(b, 1) && share(b) >= 0.25 }],
    ['row20', '×15', 'Hot hand', 'Get 15 words right in a row, on 10 boards.', 'Hot Hand', { style: 'flames', need: 10, board: (b) => rightInARow(b) >= 15 }],
    ['w40', '30', 'Never shuts up', 'Find 30 words on one board, 3 times.', 'Never Shuts Up', { emblem: 'parrot', style: 'neon', need: 3, board: (b) => b.found.length >= 30 }],
    ['nine', '9+', 'Dressed to the nines', 'Find a word with 9 or more letters. Any timer or none.', 'Sesquipedalian', { emblem: 'crown', untimed: true, board: (b) => long(b, 9) > 0 }],
    ['longest', 'TOP', 'Top of the pile', 'Find the longest word on a board, 3 times.', 'Top of the Pile', { emblem: 'mountain', need: 3, board: (b) => b.all.length > 0 && b.found.some((w) => w.length === b.all[0].length) }],
    ['ladder', '3–7', 'Up the ladder', 'Find words of 3, 4, 5, 6 and 7 letters on one board.', 'Social Climber', { style: 'velvet', board: (b) => [3, 4, 5, 6, 7].every((n) => b.found.some((w) => w.length === n)) }],
    ['snob', '4+', 'Word snob', 'Find 10 or more words on a 4×4 board, none of them 3 letters.', 'Word Snob', { emblem: 'monocle', board: (b) => b.size === 4 && b.found.length >= 10 && b.found.every((w) => w.length > 3) }],
  ]),
  ...inSection('letters', [
    ['jqxz', 'JQXZ', 'Jackpot', 'Find words with a J, a Q, an X and a Z, over as many boards as it takes.', 'Jackpot', {
      emblem: 'slots',
      count: (f) => Math.min(...RARE.map((c) => f.hits.get(c) ?? 0)),
      progress: (f) => ({ have: RARE.filter((c) => f.hits.get(c)).length, need: RARE.length }),
    }],
    ['novowel', 'BRR', 'Who needs vowels?', 'Find a word with no A, E, I, O or U.', 'Vowel Thief', { style: 'stealth', board: (b) => has(b, /^[^aeiou]+$/) }],
    ['vowel4', 'EIEIO', 'Vowel movement', 'Find a word with four or more vowels.', 'Vowel Movement', { emblem: 'tproll', board: (b) => has(b, /([aeiou].*){4}/) }],
    ['palindrome', 'EVE', 'Same both ways', 'Find 3 words that read the same backwards, like EVE or NOON.', 'Racecar', { emblem: 'butterfly', need: 3, board: (b) => b.found.filter((w) => w === reversed(w)).length }],
    ['scramble4', '×4', 'Scrambled', 'Find four words made of the same letters on one board, like STOP, POTS, SPOT and TOPS.', 'Extra Scrambled', { emblem: 'egg', board: (b) => most(b.found.map((w) => [...w].sort().join(''))) >= 4 }],
    ['past', 'ED', 'Past tense', 'Find 20 words ending in ED in all.', 'Living in the Past', { emblem: 'dino', need: 20, board: (b) => matching(b, /ed$/) }],
    ['twister', 'T T', 'Tongue twister', 'Find 8 words starting with the same letter on one board, 3 times.', 'Tongue Twister', { emblem: 'tornado', need: 3, board: (b) => most(b.found.map((w) => w[0])) >= 8 }],
    ['rhyme', '~', 'Poet', 'Find four words of 4+ letters on one board that end in the same three letters.', "Didn't Know It", { style: 'hearts', board: (b) => most(b.found.filter((w) => w.length > 3).map((w) => w.slice(-3))) >= 4 }],
    ['growth', '+1', 'Growth spurt', 'Grow a word one letter at a time, four words long: ART, TART, START, STARTS.', 'Growth Spurt', { emblem: 'sprout', board: (b) => growth(b.found) >= 4 }],
    ['tiles', '16', 'Every last tile', 'Use every tile on the board in at least one of your words, 5 times.', 'No Tile Left Behind', { style: 'tiles', need: 5, board: usesEveryTile }],
    ['alphabet', 'ABC', 'A to Z, nearly', 'Find words that start with 22 different letters, over as many boards as it takes.', 'Walking Alphabet', { style: 'crossword', ...reach(22, (f) => f.letters.size) }],
  ]),
  ...inSection('groups', [
    ['animals', '50', 'Zookeeper', 'Find 50 animals in all.', 'Zookeeper', { emblem: 'cat', style: 'leopard', need: 50, board: group('animals') }],
    ['sea', '30', 'Shipshape', 'Find 30 words from the sea in all.', 'Old Salt', { style: 'waves', need: 30, board: group('sea') }],
    ['money', '40', 'Cash in', 'Find 40 money words in all.', 'Money Bags', { style: 'banknote', need: 40, board: group('money') }],
    ['tales', '25', 'Once upon a time', 'Find 25 fairy tale words in all.', 'Once Upon a Time', { emblem: 'castle', need: 25, board: group('tales') }],
    ['colors', '10', 'Paint box', 'Find 10 colors in all.', 'Colorful Character', { style: 'paint', need: 10, board: group('colors') }],
    ['space', '10', 'Stargazer', 'Find 10 space words in all.', 'Space Cadet', { style: 'stars', need: 10, board: group('space') }],
    ['opposites', '↔', 'Opposites attract', 'Find a pair of opposites on one board, like HOT and COLD.', 'Opposites Attract', {
      emblem: 'yinyang',
      board: (b) => {
        const mine = new Set(b.found);
        return OPPOSITES.some(([x, y]) => mine.has(x) && mine.has(y));
      },
    }],
    ['rude', '#!@', 'Potty mouth', "Find a word you wouldn't say in front of your gran.", 'Potty Mouth', { emblem: 'bubble', board: (b) => b.found.some((w) => RUDE.has(w)) }],
  ]),
  ...inSection('speed', [
    ['minute20', '20', 'Twenty a minute', 'Find 20 words within one minute.', 'Auctioneer', { style: 'warp', board: (b) => burst(b, 20, 60) }],
    ['burst', '5/12s', 'Speed demon', 'Find five words within 12 seconds, on 20 boards.', 'Speed Demon', { emblem: 'rocket', need: 20, board: (b) => burst(b, 5, 12) }],
    ['steady', '20s', 'No dry spells', 'Play the whole clock and never go 20 seconds without a new word, 3 times.', 'Slow and Steady', {
      emblem: 'tortoise',
      need: 3,
      board: (b) => {
        const t = [0, ...findTimes(b), b.seconds];
        return t.length > 7 && t.every((x, i) => !i || x - t[i - 1] <= 20);
      },
    }],
    ['buzzer', '0:03', 'Buzzer beater', 'Find a word in the last 3 seconds, 3 times.', 'Buzzer Beater', { style: 'bulbs', need: 3, board: (b) => findTimes(b).some((t) => t >= b.seconds - 3) }],
  ]),
  ...inSection('days', [
    ['hundred', '100', 'Hundred-day streak', 'Play the daily board 100 days in a row.', 'Dedicated', { style: 'aurora', ...streak(100) }],
    ['regular', '10', 'Regular', 'Finish 10 daily boards.', 'The Usual, Please', { emblem: 'coffee', ...reach(10, (f) => f.days.length) }],
    ['daily365', '365', 'A year of boards', 'Finish 365 daily boards.', 'Veteran', { style: 'gold', ...reach(365, (f) => f.days.length) }],
    ['rising', '↗', 'On the up', 'Beat the score from the day before, three days running.', 'On the Up', { style: 'rainbow', count: risingRuns }],
    ['christmas', '25', 'Merry wordsmas', 'Play the daily board on Christmas Day.', 'Merry Wordsmas', { style: 'snow', count: onDate('-12-25') }],
    ['newyear', '1/1', 'New year, new words', "Play the daily board on New Year's Day.", 'New Year, New Words', { style: 'fireworks', count: onDate('-01-01') }],
    ['halloween', '31', 'Trick or tile', 'Play the daily board on Halloween.', 'Trick or Tile', { emblem: 'pumpkin', count: onDate('-10-31') }],
    ['friday13', '13', 'Unlucky for some', 'Play the daily board on a Friday the 13th.', 'Unlucky for Some', { emblem: 'blackcat', count: (f) => f.days.filter((d) => d.day.endsWith('-13') && weekday(d.day) === 5).length }],
  ]),
  ...inSection('match', [
    ['only-you', 'Solo', 'Only you', 'Find a word nobody else found on a daily board.', 'One of a Kind', { emblem: 'unicorn', count: (f) => f.onlyYouDays }],
    ['first-win', 'W', 'Winner', 'Win a private match game.', 'Winner Winner', { emblem: 'trophy', count: (f) => f.wins }],
    ['wins25', '25W', 'Undisputed', 'Win 25 private match games.', 'Undisputed', { style: 'belt', ...reach(25, (f) => f.wins) }],
    ['untouchable', '0', 'Untouchable', 'Find 10 or more words in a round and have none crossed off, against someone who found 5 or more.', 'Untouchable', { emblem: 'ninja', count: (f) => f.rounds.filter((r) => r.words >= 10 && !r.crossed && r.others >= 5).length }],
    ['minds', '×10', 'Great minds', 'Have 10 or more words crossed off in one round.', 'Great Minds Think Alike', { style: 'chrome', count: (f) => f.rounds.filter((r) => r.crossed >= 10).length }],
    ['wrongtogether', '✗✗', 'Wrong together', 'Try the same made-up word as someone else in a round.', 'Partner in Crime', { style: 'tape', count: (f) => f.rounds.filter((r) => r.sharedTry).length }],
    ['photo', '≤3', 'Photo finish', 'Win a game by 3 points or fewer.', 'Photo Finish', { style: 'checkered', count: (f) => won(f, (m) => margin(m) <= 3) }],
    ['comeback', '-10', 'Comeback kid', 'Win a game after being 10 or more points behind.', 'Comeback Kid', { emblem: 'phoenix', count: (f) => won(f, (m) => trailedBy(m, 10)) }],
    ['crowd', '5+', 'Full house', 'Finish a game with five or more players.', 'Life of the Party', { style: 'confetti', count: (f) => f.matches.filter((m) => m.totals.length >= 5).length }],
  ]),
  ...inSection('odd', [
    ['madeup', '12?', 'Making it up', "Try 12 things that aren't words on one board.", 'Making It Up', { emblem: 'clown', board: (b) => b.tries.length >= 12 }],
    ['speechless', '…', 'Speechless', 'Finish a board without finding a word.', 'Speechless', { emblem: 'tumbleweed', board: (b) => b.found.length === 0 }],
    ['blackjack', '21', 'Blackjack', 'Score exactly 21 points on a board.', 'Blackjack', { emblem: 'spade', board: (b) => totalScore(b.found) === 21 }],
    ['answer', '42', 'The answer', 'Score exactly 42 points on a board.', 'The Answer to Everything', { emblem: 'alien', board: (b) => totalScore(b.found) === 42 }],
  ]),
  // Last, because the final two count the ones above.
  ...inSection('totals', [
    ['words100', '100', 'Bookworm', 'Find 100 words in all.', 'Bookworm', { emblem: 'worm', ...reach(100, (f) => f.words) }],
    ['vocab', '1K', 'Big vocabulary', 'Find 1,000 different words on daily boards and in matches.', 'Galaxy Brain', { emblem: 'brain', ...reach(1000, (f) => f.vocab) }],
    ['words10k', '10K', 'Walking dictionary', 'Find 10,000 words in all.', 'Walking Dictionary', { style: 'dictionary', ...reach(10000, (f) => f.words) }],
    ['random250', '250', 'Just one more', 'Finish 250 timed random boards.', 'Just One More', { style: 'dice', ...reach(250, (f) => f.randoms) }],
    ['got25', '25', 'Show-off', 'Earn 25 different achievements.', 'Show-Off', { style: 'diamond', collect: 25 }],
    ['got50', '50', 'The hoarder', 'Earn 50 different achievements.', 'The Hoarder', { emblem: 'hoarder', style: 'hoard', collect: 50 }],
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

const EMBLEMS = new Set([...FREE_EMBLEMS, ...ACHIEVEMENTS.flatMap((a) => a.emblem ?? [])]);
const STYLES = new Set([...FREE_STYLES, ...ACHIEVEMENTS.flatMap((a) => a.style ?? [])]);

/** A saved card, with the plain piece in place of any that has since been taken out of the game. */
export function parseCard(json: string | null | undefined): SavedCard {
  const c: SavedCard = { ...DEFAULT_CARD, ...(json ? JSON.parse(json) : {}) };
  return {
    title: titleText(c.title) ? c.title : DEFAULT_CARD.title,
    emblem: EMBLEMS.has(c.emblem) ? c.emblem : DEFAULT_CARD.emblem,
    style: STYLES.has(c.style) ? c.style : DEFAULT_CARD.style,
  };
}

export const titleText = (id: string): string | null => FREE_TITLES[id] ?? BY_ID.get(id)?.title ?? null;

