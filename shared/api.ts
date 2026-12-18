// Shapes of the JSON the server returns. Imported by both sides so they stay in step.

export interface UserSummary {
  id: number;
  username: string;
  color: string;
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

export interface Badge {
  id: string;
  name: string;
  /** How to earn it. */
  description: string;
  /** A few characters shown on the medal, like "25%" or "7". */
  mark: string;
  /** When it was earned (ms), or null while it's still locked. */
  earnedAt: number | null;
  /** For counted badges (streaks, wins): how far along you are. */
  progress?: { have: number; need: number };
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
  match: {
    status: MatchStatus;
    targetScore: number;
    winnerId: number | null;
    nextRoundId: number | null;
  };
}
