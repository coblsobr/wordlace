// Shapes of the JSON the server returns. Imported by both sides so they stay in step.

export interface UserSummary {
  id: number;
  username: string;
  color: string;
  /** The player card they made; null (or missing, from an older server) until they do. */
  card?: PlayerCard | null;
}

/** What other players see of a player card: the title's words, and ids for the art. */
export interface PlayerCard {
  title: string | null;
  emblem: string;
  style: string;
}

/** A player's card with the numbers along the bottom of it. */
export interface PlayerProfile {
  user: UserSummary;
  stats: { games: number; best: number; streak: number; wins: number; earned: number; of: number };
}

interface WardrobeItem {
  id: string;
  unlocked: boolean;
  /** The achievement that unlocks it; null for the ones everyone starts with. */
  by: { name: string; description: string } | null;
  progress?: { have: number; need: number };
  /** When it was unlocked (ms). */
  at?: number;
}

/** Everything you can put on your card, locked pieces included. */
export interface Wardrobe {
  /** Your picks, by id. */
  card: { title: string; emblem: string; style: string };
  titles: (WardrobeItem & { text: string })[];
  emblems: WardrobeItem[];
  styles: WardrobeItem[];
}

export interface AuthResponse {
  token: string;
  user: UserSummary;
}

export interface MeResponse {
  user: UserSummary;
}

export interface BoardData {
  size: number;
  tiles: string[];
}

/** Everything the app needs to run (or resume) a timed game. */
export interface PlaySession {
  board: BoardData;
  minLength: number;
  seconds: number;
  startedAt: number;
  serverNow: number;
  salt: string;
  hashes: string[];
  totalWords: number;
  maxScore: number;
  words: string[];
  finished: boolean;
}

export type DailyState = 'new' | 'playing' | 'done';

export interface DailyStatus {
  day: string;
  number: number;
  state: DailyState;
  score: number | null;
  wordCount: number | null;
  players: number;
  seconds: number;
  size: number;
}

export interface WordStat {
  word: string;
  points: number;
  /** Percent of players (who finished this board) that found the word. */
  pct: number;
  count: number;
  mine: boolean;
}

export interface FriendScore {
  user: UserSummary;
  score: number;
  wordCount: number;
  words: string[];
}

export interface DailyResults {
  day: string;
  number: number;
  board: BoardData;
  minLength: number;
  players: number;
  maxScore: number;
  totalWords: number;
  me: {
    played: boolean;
    finished: boolean;
    score: number;
    words: string[];
    rank: number | null;
  };
  words: WordStat[];
  friends: FriendScore[];
}

export interface HistoryDay {
  day: string;
  number: number;
  score: number | null;
  wordCount: number | null;
  players: number;
}

/** An achievement (called badges in the API and database, from before there were player cards). */
export interface Badge {
  id: string;
  section: string;
  name: string;
  /** How to earn it. */
  description: string;
  /** A few characters shown on the medal, like "25%" or "7". */
  mark: string;
  /** When it was first earned (ms), or null while it's still locked. */
  earnedAt: number | null;
  /** How many times it's been earned (0 while locked). */
  count: number;
  /** While locked, for badges that take a while (streaks, wins): how far along you are. */
  progress?: { have: number; need: number };
  /** What it adds to your player card, and the theme it unlocks if it does. */
  unlocks: { title: string; emblem?: string; style?: string; theme?: string };
}

/** A theme that has to be unlocked (the original look is everyone's). */
export interface ThemeUnlock {
  id: string;
  unlocked: boolean;
  /** The achievement that unlocks it. */
  by: { name: string; description: string };
  progress?: { have: number; need: number };
  /** When it was unlocked (ms). */
  at?: number;
}

export interface PersonalBests {
  /** Highest daily board score (your solo score: nobody's words crossed off). */
  score: { value: number; day: string } | null;
  /** Biggest share of a daily board's words found, as a percent. */
  share: { value: number; found: number; total: number; day: string } | null;
  /** Most words found on one daily board. */
  words: { value: number; day: string } | null;
  /** Your best word: the rarest find, the one the smallest share of players found (daily boards). */
  rarest: { word: string; pct: number; players: number; day: string } | null;
  /** Longest word found on any board, daily or private match. */
  longest: { word: string; day: string | null } | null;
  /** Best private match round: points from the words only you found. */
  round: { value: number; roundId: number; groupName: string } | null;
}

/** A finished game: the day, round or random board it was. */
export interface GameRef {
  kind: 'daily' | 'match' | 'random';
  id: string;
  /** When it ended (ms). */
  at: number;
}

export interface StatLine {
  best: number;
  average: number;
  /** Where the best was set. */
  game: GameRef;
}

/** Stats over some of your timed games of every kind. */
export interface RangeStats {
  games: number;
  totalWords: number;
  /** Time spent playing. */
  minutes: number;
  score: StatLine;
  words: StatLine;
  /** Percent of the board's words found. */
  share: StatLine;
  /** Words a minute over the whole game. */
  wpm: StatLine;
  /** Most words within any one minute; null if none of the games have timings. */
  minute: StatLine | null;
  /** Percent of tries that were words. */
  accuracy: number | null;
  word: { word: string; points: number; game: GameRef } | null;
  /** The latest game. */
  last: GameRef;
}

/** Null where there are no games yet. */
export interface StatRecords {
  all: RangeStats | null;
  last10: RangeStats | null;
  last: RangeStats | null;
}

export interface Stats {
  games: number;
  totalScore: number;
  avgScore: number;
  bestScore: number;
  bestDay: string | null;
  currentStreak: number;
  maxStreak: number;
  totalWords: number;
  longestWord: string | null;
  distribution: { label: string; count: number }[];
  groupWins: number;
  bests: PersonalBests;
  records: StatRecords;
}

export type LeaderboardScope = 'friends' | 'global';
export type LeaderboardPeriod = 'today' | 'week' | 'all';

export interface LeaderboardRow {
  rank: number;
  user: UserSummary;
  score: number;
  games: number;
}

export interface Leaderboard {
  scope: LeaderboardScope;
  period: LeaderboardPeriod;
  day: string;
  rows: LeaderboardRow[];
  me: LeaderboardRow | null;
  totalPlayers: number;
}

export interface FriendEntry extends UserSummary {
  today: { score: number; wordCount: number } | null;
}

export interface FriendsList {
  friends: FriendEntry[];
  incoming: UserSummary[];
  outgoing: UserSummary[];
}

export interface GroupSettings {
  targetScore: number;
  boardSize: number;
  roundSeconds: number;
}

export type MyRoundState = 'play' | 'playing' | 'waiting' | 'reveal' | 'none';

export interface GroupSummary {
  id: number;
  name: string;
  ownerId: number;
  members: UserSummary[];
  match: {
    id: number;
    status: MatchStatus;
    round: number;
    myState: MyRoundState;
    waitingOn: number;
    leader: { user: UserSummary; total: number } | null;
    targetScore: number;
  } | null;
}

export type MatchStatus = 'active' | 'finished' | 'abandoned';

export interface MatchPlayer {
  user: UserSummary;
  total: number;
  active: boolean;
}

export interface RoundSummary {
  id: number;
  number: number;
  status: 'open' | 'resolved';
  scores: { userId: number; score: number }[];
}

export interface CurrentRound {
  id: number;
  number: number;
  deadlineAt: number;
  players: { userId: number; state: 'waiting' | 'playing' | 'done' }[];
  myState: 'play' | 'playing' | 'waiting' | 'spectating';
}

export interface MatchDetail {
  id: number;
  status: MatchStatus;
  settings: GroupSettings;
  createdAt: number;
  finishedAt: number | null;
  winnerId: number | null;
  players: MatchPlayer[];
  rounds: RoundSummary[];
  current: CurrentRound | null;
  unseenRoundId: number | null;
}

export interface GroupDetail {
  id: number;
  name: string;
  ownerId: number;
  inviteCode: string;
  settings: GroupSettings;
  members: (UserSummary & { wins: number })[];
  match: MatchDetail | null;
  pastMatches: {
    id: number;
    status: MatchStatus;
    winner: UserSummary | null;
    finishedAt: number | null;
    rounds: number;
    standings: { user: UserSummary; total: number }[];
  }[];
}

export interface RevealWord {
  word: string;
  points: number;
  /** Other players (user ids) who found the same word; non-empty means it was crossed off. */
  sharedWith: number[];
}

export interface RevealPlayer {
  user: UserSummary;
  missed: boolean;
  words: RevealWord[];
  rawScore: number;
  score: number;
  totalBefore: number;
  totalAfter: number;
}

export interface RoundReveal {
  id: number;
  number: number;
  groupId: number;
  groupName: string;
  matchId: number;
  status: 'open' | 'resolved';
  board: BoardData;
  minLength: number;
  totalWords: number;
  maxScore: number;
  players: RevealPlayer[];
  /** Once the round is scored: non-words that two or more players tried, and who tried them. */
  sharedTries: { word: string; by: number[] }[];
  match: {
    status: MatchStatus;
    targetScore: number;
    winnerId: number | null;
    nextRoundId: number | null;
  };
}
