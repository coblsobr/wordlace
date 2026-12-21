import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { BoardData, PlaySession } from '../../../shared/api';
import { findPath, hashWord, pathWord, wordScore } from '../../../shared/game';
import { Board, type FlashKind } from '../components/Board';
import { Icon } from '../components/icons';
import { haptic } from '../haptics';
import { sound } from '../sound';
import { formatClock, upper } from '../util';

/** Everything the game screen needs, whether the board came from the server or was made on the phone. */
export interface GameSetup {
  board: BoardData;
  minLength: number;
  /** Length of the game; 0 means no timer. */
  seconds: number;
  /** When the clock started, in this device's time. */
  startedAt: number;
  totalWords: number;
  /** Words already found (when resuming). */
  words: string[];
  finished: boolean;
  isWord: (word: string) => boolean;
}

/** Turns a server game into a GameSetup: checks words against salted hashes and corrects for clock differences. */
export function setupFromSession(s: PlaySession): GameSetup {
  const hashes = new Set(s.hashes);
  return {
    board: s.board,
    minLength: s.minLength,
    seconds: s.seconds,
    startedAt: s.startedAt - (s.serverNow - Date.now()),
    totalWords: s.totalWords,
    words: s.words,
    finished: s.finished,
    isWord: (w) => hashes.has(hashWord(s.salt, w)),
  };
}

/** Seconds into the game, by word. */
export type Times = Record<string, number>;

interface Props {
  game: GameSetup;
  title: string;
  /** Unique key for this game, used to keep words safe on the phone if the app closes. */
  storageKey?: string;
  /** Sends progress to the server now and then (for resuming on another device or after a crash).
      `tries` are the non-words traced on the board (private matches show the ones several players tried);
      `times` is how many seconds into the game each word and try came. Both count for achievements. */
  onSave?: (words: string[], tries: string[], times: Times) => Promise<unknown>;
  onFinish: (words: string[], tries: string[], times: Times) => Promise<unknown> | void;
  onDone: () => void;
}

type Feedback = { kind: FlashKind | 'short'; word: string; points: number; key: number };

const FEEDBACK_TEXT: Record<Feedback['kind'], string> = {
  good: '',
  dup: 'Already found',
  bad: 'Not a word',
  short: 'Too short',
};

/** Progress is sent at most this often while playing. Words are also kept on the phone the whole time. */
const SAVE_EVERY_MS = 5000;

export function GameScreen({ game, title, storageKey, onSave, onFinish, onDone }: Props) {
  const timed = game.seconds > 0;
  const endsAt = game.startedAt + game.seconds * 1000;

  const [found, setFound] = useState<string[]>(() => {
    const saved: string[] = storageKey ? JSON.parse(localStorage.getItem(storageKey) ?? '[]') : [];
    const merged = [...game.words];
    for (const w of saved) if (!merged.includes(w) && game.isWord(w)) merged.push(w);
    return merged;
  });
  // Non-words traced on the board, kept with the words so a resumed game still has them.
  const triesKey = storageKey ? `${storageKey}:tries` : null;
  const [tries, setTries] = useState<string[]>(() => (triesKey ? JSON.parse(localStorage.getItem(triesKey) ?? '[]') : []));
  const triesRef = useRef(tries);
  triesRef.current = tries;
  const timesKey = storageKey ? `${storageKey}:times` : null;
  const [times] = useState<Times>(() => (timesKey ? JSON.parse(localStorage.getItem(timesKey) ?? '{}') : {}));
  const clock = (word: string) => (times[word] ??= Math.max(0, Math.round((Date.now() - game.startedAt) / 100) / 10));
  const [now, setNow] = useState(() => Date.now());
  const [trace, setTrace] = useState('');
  const [typed, setTyped] = useState('');
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [flash, setFlash] = useState<{ kind: FlashKind; path: number[]; key: number; points?: number } | null>(null);
  // New boards get the dice-roll intro; a resumed game shows its letters straight away.
  const [intro] = useState(() => game.words.length === 0 && !game.finished);
  const [rotation, setRotation] = useState(0);
  // Letters picked by tapping (swiping doesn't use this).
  const [pending, setPending] = useState<number[]>([]);
  const [phase, setPhase] = useState<'playing' | 'ending' | 'error'>(game.finished ? 'ending' : 'playing');
  const [endReason, setEndReason] = useState<'time' | 'manual'>('time');
  const [confirmEnd, setConfirmEnd] = useState(false);
  const foundRef = useRef(found);
  foundRef.current = found;
  const lastSave = useRef(Date.now());

  const remaining = timed ? endsAt - now : Infinity;
  const score = found.reduce((s, w) => s + wordScore(w), 0);

  // Clock
  useEffect(() => {
    if (phase !== 'playing') return;
    const t = setInterval(() => setNow(Date.now()), timed ? 250 : 1000);
    return () => clearInterval(t);
  }, [phase, timed]);

  // Keep a copy on the phone, and send progress to the server at most every few seconds.
  useEffect(() => {
    if (storageKey) localStorage.setItem(storageKey, JSON.stringify(found));
    if (triesKey) localStorage.setItem(triesKey, JSON.stringify(tries));
    if (timesKey) localStorage.setItem(timesKey, JSON.stringify(times));
    if (!onSave || phase !== 'playing' || (found.length === game.words.length && !tries.length)) return;
    const wait = Math.max(800, lastSave.current + SAVE_EVERY_MS - Date.now());
    const t = setTimeout(() => {
      lastSave.current = Date.now();
      onSave(foundRef.current, triesRef.current, times).catch(() => {});
    }, wait);
    return () => clearTimeout(t);
  }, [found, tries, times, storageKey, triesKey, timesKey, phase, onSave, game.words.length]);

  const finish = useCallback(
    async (reason: 'time' | 'manual') => {
      setEndReason(reason);
      setPhase('ending');
      for (let attempt = 0; attempt < 4; attempt++) {
        try {
          await onFinish(foundRef.current, triesRef.current, times);
          if (storageKey) localStorage.removeItem(storageKey);
          if (triesKey) localStorage.removeItem(triesKey);
          if (timesKey) localStorage.removeItem(timesKey);
          onDone();
          return;
        } catch {
          await new Promise((r) => setTimeout(r, 1500 * (attempt + 1)));
        }
      }
      setPhase('error');
    },
    [onFinish, onDone, storageKey, triesKey, timesKey, times],
  );

  useEffect(() => {
    if (phase === 'playing' && remaining <= 0) {
      haptic('end');
      sound('end');
      finish('time');
    }
  }, [remaining, phase, finish]);

  // A chime at 30 seconds left and quicker beeps at 10 (only as the clock crosses them).
  const lastLeft = useRef(remaining);
  useEffect(() => {
    const before = lastLeft.current;
    lastLeft.current = remaining;
    if (phase !== 'playing' || !timed) return;
    if (before > 30_000 && remaining <= 30_000 && remaining > 10_000) sound('warn30');
    if (before > 10_000 && remaining <= 10_000 && remaining > 0) sound('warn10');
  }, [remaining, phase, timed]);

  useEffect(() => {
    if (game.finished) finish('time');
    // Only on mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const submitWord = useCallback(
    (word: string, path: number[]) => {
      if (phase !== 'playing' || !word) return;
      const key = Date.now();
      let kind: Feedback['kind'];
      if (word.length < game.minLength) kind = 'short';
      else if (foundRef.current.includes(word)) kind = 'dup';
      else if (game.isWord(word)) kind = 'good';
      else kind = 'bad';

      if (kind === 'short' && path.length <= 1) return; // a simple tap
      if (kind !== 'short' && !path.length) kind = 'bad'; // typed letters that aren't on the board
      if (kind === 'good') {
        clock(word);
        setFound((f) => [word, ...f]);
        haptic(word.length >= 6 ? 'great' : 'good');
        sound(word.length >= 6 ? 'great' : 'good');
      } else if (kind === 'bad') {
        haptic('bad');
        sound('bad');
        // Only words traced on the board count as tries (not typed letters that aren't there).
        if (path.length) {
          clock(word);
          setTries((t) => (t.includes(word) || t.length >= 60 ? t : [...t, word]));
        }
      } else if (kind === 'dup') {
        haptic('dup');
        sound('dup');
      }
      setFeedback({ kind, word, points: wordScore(word), key });
      setFlash({ kind: kind === 'short' ? 'bad' : kind, path, key, points: kind === 'good' ? wordScore(word) : undefined });
      setTimeout(() => setFlash((f) => (f?.key === key ? null : f)), 420);
    },
    [phase, game],
  );

  const onTrace = useCallback((p: number[]) => setTrace(pathWord(game.board.tiles, p)), [game.board.tiles]);
  const playPending = () => {
    if (!pending.length) return;
    submitWord(pathWord(game.board.tiles, pending), pending);
    setPending([]);
  };
  const pendingWord = phase === 'playing' ? pathWord(game.board.tiles, pending) : '';
  const onSubmitPath = useCallback((p: number[]) => submitWord(pathWord(game.board.tiles, p), p), [game.board.tiles, submitWord]);

  // Physical keyboard support (handy on tablets and computers).
  const typedPath = useMemo(() => (typed ? findPath(game.board.tiles, game.board.size, typed) : null), [typed, game.board]);
  const typedRef = useRef('');
  const setTypedBoth = (t: string) => {
    typedRef.current = t;
    setTyped(t);
  };
  useEffect(() => {
    if (phase !== 'playing') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const t = typedRef.current;
      if (/^[a-zA-Z]$/.test(e.key)) setTypedBoth((t + e.key.toLowerCase()).slice(0, 20));
      else if (e.key === 'Backspace') setTypedBoth(t.slice(0, -1));
      else if (e.key === 'Escape') setTypedBoth('');
      else if (e.key === 'Enter') {
        if (t) submitWord(t, findPath(game.board.tiles, game.board.size, t) ?? []);
        setTypedBoth('');
      } else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [phase, game.board, submitWord]);

  const current = trace || pendingWord || typed;
  const low = timed && remaining < 15_000;

  return (
    <div className="game">
      <div className="game-top">
        <div className="game-head">
          <button className="btn small ghost end-btn" onClick={() => setConfirmEnd(true)}>
            {timed ? 'End' : 'Finish'}
          </button>
          <div className="game-title">
            {title}
            <small>{game.minLength}+ letters</small>
          </div>
          <span className="end-btn-spacer" aria-hidden />
        </div>
        <div className="game-stats">
          <div className={`timer ${low ? 'low' : ''}`} aria-label={timed ? 'Time left' : 'Time played'}>
            <Icon name="clock" size={18} />
            <span key={low ? Math.ceil(remaining / 1000) : 'steady'} className={low ? 'tick' : ''}>
              {timed ? formatClock(Math.min(remaining, game.seconds * 1000)) : formatClock(Math.max(0, now - game.startedAt))}
            </span>
          </div>
          <div className="game-score">
            <strong key={score} className={score ? 'bump' : ''}>
              {score}
            </strong>{' '}
            pts
          </div>
        </div>
      </div>

      <div className="current-word" aria-live="polite">
        {pendingWord && !trace ? (
          <div className="tap-word">
            <button className="word-btn clear" onClick={() => setPending([])} aria-label="Clear letters">
              <Icon name="close" size={20} />
            </button>
            <span className="trace">{upper(pendingWord)}</span>
            <button className="word-btn go" onClick={playPending} aria-label="Play this word">
              <Icon name="check" size={22} />
            </button>
          </div>
        ) : current ? (
          <span className={`trace ${typed && !typedPath ? 'invalid' : ''}`}>{upper(current)}</span>
        ) : feedback ? (
          <span key={feedback.key} className={`feedback ${feedback.kind}`}>
            {feedback.kind === 'good' ? (
              <>
                {upper(feedback.word)} <b>+{feedback.points}</b>
              </>
            ) : (
              FEEDBACK_TEXT[feedback.kind]
            )}
          </span>
        ) : (
          <span className="hint">Swipe or tap letters to make words</span>
        )}
      </div>

      <div className="board-area">
        <Board
          tiles={game.board.tiles}
          size={game.board.size}
          rotation={rotation}
          disabled={phase !== 'playing'}
          highlight={typedPath}
          flash={flash}
          intro={intro}
          pending={pending}
          onPendingChange={setPending}
          onTrace={onTrace}
          onSubmit={onSubmitPath}
        />
        {/* A knob on the tray's corner turns the board. */}
        <button className="rotate-knob" onClick={() => setRotation((r) => r + 1)} aria-label="Rotate board">
          <Icon name="rotate" size={22} />
        </button>
      </div>

      <div className="found-list">
        {found.length === 0 ? (
          <span className="muted">Words you find show up here.</span>
        ) : (
          found.map((w, i) => (
            <span key={w} className={`chip ${i === 0 && feedback?.kind === 'good' && feedback.word === w ? 'pop' : ''}`}>
              {upper(w)}
              <small>{wordScore(w)}</small>
            </span>
          ))
        )}
      </div>

      {confirmEnd && phase === 'playing' && (
        <div className="overlay" onClick={() => setConfirmEnd(false)}>
          <div className="dialog" onClick={(e) => e.stopPropagation()}>
            <h2>{timed ? 'End now?' : 'Finish this board?'}</h2>
            <p>
              {timed
                ? `You still have ${formatClock(remaining)} left. Your words so far will be scored.`
                : `You've found ${found.length} ${found.length === 1 ? 'word' : 'words'} so far.`}
            </p>
            <div className="dialog-actions">
              <button className="btn ghost" onClick={() => setConfirmEnd(false)}>
                Keep playing
              </button>
              <button
                className="btn"
                onClick={() => {
                  setConfirmEnd(false);
                  finish('manual');
                }}
              >
                {timed ? 'End game' : 'Finish'}
              </button>
            </div>
          </div>
        </div>
      )}

      {phase !== 'playing' && (
        <div className="overlay">
          <div className="dialog center">
            {phase === 'ending' ? (
              <>
                <div className="times-up">{endReason === 'time' ? "Time's up!" : 'Nice!'}</div>
                <p>
                  {found.length} words · {score} points
                </p>
                <span className="spinner" />
              </>
            ) : (
              <>
                <h2>Couldn't send your words</h2>
                <p>They're saved on this phone. Check your connection and try again.</p>
                <button className="btn" onClick={() => finish(endReason)}>
                  Try again
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
