import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { PlaySession } from '../../../shared/api';
import { findPath, hashWord, pathWord, wordScore } from '../../../shared/game';
import { Board, type FlashKind } from '../components/Board';
import { Icon } from '../components/icons';
import { formatClock, upper, vibrate } from '../util';

interface Props {
  session: PlaySession;
  /** Unique key for this game, used to keep words safe on the phone if the app closes. */
  storageKey: string;
  title: string;
  onSave: (words: string[]) => Promise<unknown>;
  onFinish: (words: string[]) => Promise<unknown>;
  onDone: () => void;
}

type Feedback = { kind: FlashKind | 'short'; word: string; points: number; key: number };

const FEEDBACK_TEXT: Record<Feedback['kind'], string> = {
  good: '',
  dup: 'Already found',
  bad: 'Not a word',
  short: 'Too short',
};

export function GameScreen({ session, storageKey, title, onSave, onFinish, onDone }: Props) {
  const hashes = useMemo(() => new Set(session.hashes), [session.hashes]);
  const offset = useMemo(() => session.serverNow - Date.now(), [session]);
  const endsAt = session.startedAt + session.seconds * 1000;

  const [found, setFound] = useState<string[]>(() => {
    const saved: string[] = JSON.parse(localStorage.getItem(storageKey) ?? '[]');
    const merged = [...session.words];
    for (const w of saved) if (!merged.includes(w) && hashes.has(hashWord(session.salt, w))) merged.push(w);
    return merged;
  });
  const [now, setNow] = useState(() => Date.now() + offset);
  const [trace, setTrace] = useState('');
  const [typed, setTyped] = useState('');
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [flash, setFlash] = useState<{ kind: FlashKind; path: number[]; key: number } | null>(null);
  const [rotation, setRotation] = useState(0);
  const [phase, setPhase] = useState<'playing' | 'ending' | 'error'>(session.finished ? 'ending' : 'playing');
  const [confirmEnd, setConfirmEnd] = useState(false);
  const foundRef = useRef(found);
  foundRef.current = found;

  const remaining = endsAt - now;
  const score = found.reduce((s, w) => s + wordScore(w), 0);

  // Clock
  useEffect(() => {
    if (phase !== 'playing') return;
    const t = setInterval(() => setNow(Date.now() + offset), 250);
    return () => clearInterval(t);
  }, [phase, offset]);

  // Keep a copy on the phone and send progress to the server shortly after each word.
  useEffect(() => {
    localStorage.setItem(storageKey, JSON.stringify(found));
    if (phase !== 'playing' || found.length === session.words.length) return;
    const t = setTimeout(() => onSave(found).catch(() => {}), 1200);
    return () => clearTimeout(t);
  }, [found, storageKey, phase, onSave, session.words.length]);

  const finish = useCallback(async () => {
    setPhase('ending');
    for (let attempt = 0; attempt < 4; attempt++) {
      try {
        await onFinish(foundRef.current);
        localStorage.removeItem(storageKey);
        onDone();
        return;
      } catch {
        await new Promise((r) => setTimeout(r, 1500 * (attempt + 1)));
      }
    }
    setPhase('error');
  }, [onFinish, onDone, storageKey]);

  useEffect(() => {
    if (phase === 'playing' && remaining <= 0) finish();
  }, [remaining, phase, finish]);

  useEffect(() => {
    if (session.finished) finish();
    // Only on mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const submitWord = useCallback(
    (word: string, path: number[]) => {
      if (phase !== 'playing' || !word) return;
      const key = Date.now();
      let kind: Feedback['kind'];
      if (word.length < session.minLength) kind = 'short';
      else if (foundRef.current.includes(word)) kind = 'dup';
      else if (hashes.has(hashWord(session.salt, word))) kind = 'good';
      else kind = 'bad';

      if (kind === 'short' && path.length <= 1) return; // a simple tap
      if (kind !== 'short' && !path.length) kind = 'bad'; // typed letters that aren't on the board
      if (kind === 'good') {
        setFound((f) => [word, ...f]);
        vibrate(20);
      } else if (kind === 'bad') {
        vibrate([10, 40, 10]);
      }
      setFeedback({ kind, word, points: wordScore(word), key });
      setFlash({ kind: kind === 'short' ? 'bad' : kind, path, key });
      setTimeout(() => setFlash((f) => (f?.key === key ? null : f)), 420);
    },
    [phase, session.minLength, session.salt, hashes],
  );

  const onTrace = useCallback((p: number[]) => setTrace(pathWord(session.board.tiles, p)), [session.board.tiles]);
  const onSubmitPath = useCallback(
    (p: number[]) => submitWord(pathWord(session.board.tiles, p), p),
    [session.board.tiles, submitWord],
  );

  // Physical keyboard support (handy on tablets and computers).
  const typedPath = useMemo(
    () => (typed ? findPath(session.board.tiles, session.board.size, typed) : null),
    [typed, session.board],
  );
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
        if (t) submitWord(t, findPath(session.board.tiles, session.board.size, t) ?? []);
        setTypedBoth('');
      } else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [phase, session.board, submitWord]);

  const current = trace || typed;
  const pct = Math.max(0, Math.min(1, remaining / (session.seconds * 1000)));
  const low = remaining < 15_000;

  return (
    <div className="game">
      <div className="game-top">
        <div className="game-title">{title}</div>
        <div className="game-stats">
          <div className={`timer ${low ? 'low' : ''}`} aria-label="Time left">
            <Icon name="clock" size={18} />
            {formatClock(remaining)}
          </div>
          <div className="game-score">
            <strong>{score}</strong> pts
          </div>
          <div className="game-count">
            {found.length}/{session.totalWords}
          </div>
        </div>
        <div className="timebar">
          <div className={low ? 'low' : ''} style={{ transform: `scaleX(${pct})` }} />
        </div>
      </div>

      <div className="current-word" aria-live="polite">
        {current ? (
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
          <span className="hint">Drag across letters to make words</span>
        )}
      </div>

      <Board
        tiles={session.board.tiles}
        size={session.board.size}
        rotation={rotation}
        disabled={phase !== 'playing'}
        highlight={typedPath}
        flash={flash}
        onTrace={onTrace}
        onSubmit={onSubmitPath}
      />

      <div className="game-actions">
        <button className="icon-btn" onClick={() => setRotation((r) => r + 1)} aria-label="Rotate board">
          <Icon name="rotate" />
        </button>
        <span className="min-len">{session.minLength}+ letters</span>
        <button className="btn small ghost" onClick={() => setConfirmEnd(true)}>
          End game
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
            <h2>End now?</h2>
            <p>You still have {formatClock(remaining)} left. Your words so far will be scored.</p>
            <div className="dialog-actions">
              <button className="btn ghost" onClick={() => setConfirmEnd(false)}>
                Keep playing
              </button>
              <button
                className="btn"
                onClick={() => {
                  setConfirmEnd(false);
                  finish();
                }}
              >
                End game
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
                <div className="times-up">Time's up!</div>
                <p>
                  {found.length} words · {score} points
                </p>
                <span className="spinner" />
              </>
            ) : (
              <>
                <h2>Couldn't send your words</h2>
                <p>They're saved on this phone. Check your connection and try again.</p>
                <button className="btn" onClick={finish}>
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
