import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import { generateBoard } from '../../../shared/boards';
import type { Dictionary } from '../../../shared/dictionary';
import { maxScoreOf } from '../../../shared/dictionary';
import { minWordLength, wordScore } from '../../../shared/game';
import { Icon } from '../components/icons';
import { MiniBoard } from '../components/MiniBoard';
import { WordGroups } from '../components/WordGroups';
import { Confetti, ErrorBox, PageHeader } from '../components/ui';
import { ROLL_MS } from '../components/Board';
import { NewBadges } from '../badges';
import { GameScreen, type GameSetup, type Times } from '../game/GameScreen';
import { loadLocalDictionary } from '../game/localDictionary';
import { useCountUp, useShake } from '../hooks';
import { formatClock, plural, upper } from '../util';
import { haptic } from '../haptics';
import { saveRandomGame } from '../randomHistory';
import { countRandomBoard } from '../randomSync';

// Random mode runs entirely on the phone: boards are made and checked locally,
// so it works offline and needs no account. When you're signed in, timed boards are also
// sent to the server afterwards to count for achievements.

interface Settings {
  size: number;
  seconds: number; // 0 = no timer
}

interface LocalStats {
  games: number;
  totalWords: number;
  best: Record<string, number>; // by board size
  longest: string | null;
}

export interface Played {
  seed: string;
  tiles: string[];
  size: number;
  all: string[];
  found: string[];
  score: number;
  maxScore: number;
  newBest: boolean;
  /** Settles once the board has been counted for achievements (timed boards only). */
  counted?: Promise<void>;
}

const SETTINGS_KEY = 'wl.random.settings';
const STATS_KEY = 'wl.random.stats';

/** Your best random-board score on this phone, and on which board size. */
export function randomBest(): { score: number; size: number } | null {
  const { best } = readJson<LocalStats>(STATS_KEY, { games: 0, totalWords: 0, best: {}, longest: null });
  let top: { score: number; size: number } | null = null;
  for (const [size, score] of Object.entries(best)) if (score > 0 && (!top || score > top.score)) top = { score, size: Number(size) };
  return top;
}

function readJson<T>(key: string, fallback: T): T {
  try {
    return { ...fallback, ...JSON.parse(localStorage.getItem(key) ?? 'null') };
  } catch {
    return fallback;
  }
}

function newSeed(): string {
  const a = new Uint32Array(2);
  crypto.getRandomValues(a);
  return `${a[0].toString(36)}${a[1].toString(36)}`;
}

function makeGame(dict: Dictionary, settings: Settings) {
  const seed = newSeed();
  const b = generateBoard(`random|${seed}`, settings.size, dict);
  const valid = new Set(b.words);
  const game: GameSetup = {
    board: { size: b.size, tiles: b.tiles },
    minLength: minWordLength(b.size),
    seconds: settings.seconds,
    startedAt: Date.now() + ROLL_MS, // the clock starts once the dice-roll intro has finished
    totalWords: b.words.length,
    words: [],
    finished: false,
    isWord: (w) => valid.has(w),
  };
  return { seed, words: b.words, game };
}

export function Results({
  played,
  onNext,
  onSettings,
  replay = false,
}: {
  played: Played;
  onNext: () => void;
  onSettings: () => void;
  /** Looking back at an old game: no dice to roll, no celebrations. */
  replay?: boolean;
}) {
  useEffect(() => {
    if (played.newBest && !replay) haptic('great');
  }, [played, replay]);
  // The tapped word and the list it was tapped in (its panel opens there). Tap again to close.
  const [picked, setPicked] = useState<{ word: string; where: 'mine' | 'missed' } | null>(null);
  const traced = picked?.word ?? null;
  const pick = (word: string, where: 'mine' | 'missed') =>
    setPicked((p) => (p?.word === word && p.where === where ? null : { word, where }));
  const [showMissed, setShowMissed] = useState(false);
  const found = new Set(played.found);
  const mine = [...played.found].sort((a, b) => b.length - a.length || a.localeCompare(b));
  const missed = played.all.filter((w) => !found.has(w));
  const longestPossible = played.all[0];
  const shownScore = useCountUp(replay ? played.score : 0, played.score, !replay, 900);
  const canShake = typeof window !== 'undefined' && 'ontouchstart' in window;

  return (
    <div className="results">
      <section className="results-hero">
        <div className="results-board">
          <MiniBoard tiles={played.tiles} size={played.size} word={traced} />
          <div className="muted small center">{traced ? upper(traced) : 'Tap a word to trace it'}</div>
        </div>
        <div className="results-summary">
          <div className="big-score">{shownScore}</div>
          <div className="muted">points</div>
          {played.newBest && <div className="new-best">New best!</div>}
          <div className="summary-lines">
            <span>
              <b>{played.found.length}</b> of {played.all.length} words
            </span>
            <span>
              <b>{Math.round((played.score / Math.max(1, played.maxScore)) * 100)}%</b> of max ({played.maxScore})
            </span>
            {longestPossible && (
              <span>
                Longest possible: <b>{upper(longestPossible)}</b>
              </span>
            )}
          </div>
        </div>
      </section>

      {!replay && (
        <div className="roll-area">
          <button className="round-token big pulse" onClick={onNext} data-nosound>
            <Icon name="dice" size={34} />
            <span>Next</span>
          </button>
          {canShake && <p className="muted small center">Tap, or give your phone a shake</p>}
        </div>
      )}
      {played.newBest && !replay && <Confetti />}
      {played.counted && !replay && <NewBadges key={played.seed} after={played.counted} />}

      {mine.length > 0 && (
        <section>
          <h3 className="section-title">
            Your words <span className="muted">({mine.length})</span>
          </h3>
          <WordGroups
            words={mine.map((word) => ({ word }))}
            selected={picked?.where === 'mine' ? picked.word : null}
            onSelect={(w) => pick(w, 'mine')}
            board={{ tiles: played.tiles, size: played.size }}
          />
        </section>
      )}

      <section>
        <button className="section-toggle" onClick={() => setShowMissed((s) => !s)}>
          <span>
            Words you missed <span className="muted">({missed.length})</span>
          </span>
          <Icon name="chevron" size={18} className={showMissed ? 'turned' : ''} />
        </button>
        {showMissed && (
          <WordGroups
            words={missed.map((word) => ({ word }))}
            selected={picked?.where === 'missed' ? picked.word : null}
            onSelect={(w) => pick(w, 'missed')}
            board={{ tiles: played.tiles, size: played.size }}
          />
        )}
      </section>

      {replay ? (
        <button className="btn wide" onClick={onNext}>
          <Icon name="dice" size={18} /> Play a random board
        </button>
      ) : (
        <button className="btn ghost wide" onClick={onSettings}>
          <Icon name="settings" size={18} /> Change board size or timer
        </button>
      )}
    </div>
  );
}

export function RandomMode({ standalone = false }: { standalone?: boolean }) {
  const nav = useNavigate();
  const [settings, setSettings] = useState<Settings>(() => readJson(SETTINGS_KEY, { size: 4, seconds: 180 }));
  const [stats, setStats] = useState<LocalStats>(() => readJson(STATS_KEY, { games: 0, totalWords: 0, best: {}, longest: null }));
  const [dict, setDict] = useState<Dictionary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [current, setCurrent] = useState<ReturnType<typeof makeGame> | null>(null);
  const [played, setPlayed] = useState<Played | null>(null);
  const [view, setView] = useState<'setup' | 'playing' | 'results'>('setup');

  useEffect(() => {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  }, [settings]);

  // Start loading the word list straight away so "Start" is instant.
  useEffect(() => {
    loadLocalDictionary().then(setDict, (e) => setError((e as Error).message));
  }, []);

  const start = useCallback(() => {
    if (!dict) return;
    setCurrent(makeGame(dict, settings));
    setView('playing');
  }, [dict, settings]);

  const onFinish = useCallback(
    (words: string[], tries: string[], times: Times) => {
      if (!current) return;
      const score = words.reduce((s, w) => s + wordScore(w), 0);
      const prevBest = stats.best[String(current.game.board.size)] ?? 0;
      const played: Played = {
        newBest: prevBest > 0 && score > prevBest,
        seed: current.seed,
        tiles: current.game.board.tiles,
        size: current.game.board.size,
        all: current.words,
        found: words,
        score,
        maxScore: maxScoreOf(current.words),
      };
      if (current.game.seconds) {
        played.counted = countRandomBoard({ id: current.seed, size: played.size, seconds: current.game.seconds, tiles: played.tiles, words, tries, times });
      }
      setPlayed(played);
      // Kept on the phone so it can be looked at again from Settings.
      saveRandomGame({
        id: current.seed,
        at: Date.now(),
        size: played.size,
        seconds: current.game.seconds,
        tiles: played.tiles,
        all: played.all,
        found: played.found,
        score: played.score,
        maxScore: played.maxScore,
      });
      setStats((s) => {
        const size = String(current.game.board.size);
        let longest = s.longest;
        for (const w of words) if (!longest || w.length > longest.length) longest = w;
        const next = {
          games: s.games + 1,
          totalWords: s.totalWords + words.length,
          best: { ...s.best, [size]: Math.max(s.best[size] ?? 0, score) },
          longest,
        };
        localStorage.setItem(STATS_KEY, JSON.stringify(next));
        return next;
      });
    },
    [current, stats],
  );

  // Shake the phone on the setup or results screen to deal a new board.
  useShake(start, view !== 'playing' && !!dict);

  const onDone = useCallback(() => setView('results'), []);
  const title = useMemo(
    () => `Random ${settings.size}×${settings.size}${settings.seconds ? ` · ${formatClock(settings.seconds * 1000)}` : ' · no timer'}`,
    [settings],
  );

  if (view === 'playing' && current) {
    return <GameScreen key={current.seed} game={current.game} title={title} onFinish={onFinish} onDone={onDone} />;
  }

  if (view === 'results' && played) {
    return (
      <div>
        <PageHeader title="Random board" sub={title} back="/" />
        <Results played={played} onNext={start} onSettings={() => setView('setup')} />
      </div>
    );
  }

  return (
    <div className="random-setup">
      <PageHeader title="Random boards" sub="Endless practice: a fresh board every time" back="/" />
      <div className="size-picks" role="radiogroup" aria-label="Board size">
        {[
          { size: 4, name: 'Classic', note: '3+ letter words' },
          { size: 5, name: 'Big board', note: '4+ letter words' },
        ].map((o) => (
          <button
            key={o.size}
            role="radio"
            aria-checked={settings.size === o.size}
            className={`size-pick ${settings.size === o.size ? 'on' : ''}`}
            onClick={() => setSettings({ ...settings, size: o.size })}
          >
            <span className="size-grid" style={{ ['--n' as string]: o.size }} aria-hidden>
              {Array.from({ length: o.size * o.size }, (_, i) => (
                <i key={i} />
              ))}
            </span>
            <b>
              {o.size}×{o.size} · {o.name}
            </b>
            <small>{o.note}</small>
          </button>
        ))}
      </div>

      <div className="timer-picks" role="radiogroup" aria-label="Timer">
        {[
          { value: 90, label: '1:30' },
          { value: 180, label: '3:00' },
          { value: 0, label: 'No timer' },
        ].map((o) => (
          <button
            key={o.value}
            role="radio"
            aria-checked={settings.seconds === o.value}
            className={`timer-pick ${settings.seconds === o.value ? 'on' : ''}`}
            onClick={() => setSettings({ ...settings, seconds: o.value })}
          >
            <Icon name="clock" size={16} /> {o.label}
          </button>
        ))}
      </div>

      {error && <ErrorBox message={error} />}
      <div className="roll-area">
        <button className="round-token big pulse" onClick={start} disabled={!dict} data-nosound>
          <Icon name="dice" size={36} />
          <span>{dict ? 'Roll' : '…'}</span>
        </button>
        <p className="muted small center">{dict ? 'Works offline. Boards with a timer count toward achievements.' : 'Getting the word list…'}</p>
      </div>

      {stats.games > 0 && (
        <div className="stat-grid">
          <div className="stat">
            <strong>{stats.games}</strong>
            <span>Boards played</span>
          </div>
          <div className="stat">
            <strong>{stats.best[String(settings.size)] ?? 0}</strong>
            <span>Best on {settings.size}×{settings.size}</span>
          </div>
          <div className="stat">
            <strong>{stats.totalWords}</strong>
            <span>Words found</span>
          </div>
        </div>
      )}
      {stats.longest && (
        <p className="muted small center">
          Longest word you've found here: <b>{upper(stats.longest)}</b> ({plural(stats.longest.length, 'letter')})
        </p>
      )}
      {standalone && (
        <button className="link-btn center-block" onClick={() => nav('/')}>
          Pick a username for daily boards, friends and private matches
        </button>
      )}
    </div>
  );
}
