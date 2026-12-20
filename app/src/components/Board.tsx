import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import { areAdjacent, tileLabel } from '../../../shared/game';
import { haptic } from '../haptics';
import { sound } from '../sound';

export type FlashKind = 'good' | 'dup' | 'bad';

interface Props {
  tiles: string[];
  size: number;
  /** Number of quarter turns clockwise. Keeps counting up so the turn animates the same way each time. */
  rotation?: number;
  disabled?: boolean;
  /** Path to show from typing on a keyboard. */
  highlight?: number[] | null;
  flash?: { kind: FlashKind; path: number[]; key: number; points?: number } | null;
  /** Shake the tray and roll the tiles like dice before showing the letters. */
  intro?: boolean;
  /** Letters picked by tapping so far (the parent owns this so it can show ✓ and × buttons). */
  pending: number[];
  onPendingChange: (path: number[]) => void;
  onTrace?: (path: number[]) => void;
  onSubmit: (path: number[]) => void;
}

/**
 * The letter grid. Two ways to spell a word:
 *  - Swipe across touching tiles (slide back onto the previous tile to undo a
 *    letter) and lift to play it.
 *  - Tap tiles one at a time. Each tap must touch the last letter; tap the
 *    last letter again (or ✓) to play the word, tap an earlier letter to back
 *    up to it, and tapping a tile that doesn't touch starts a new word there.
 */
const ROLL_LETTERS = 'ABCDEFGHIKLMNOPRSTUWY';
export const ROLL_MS = 950;

function reducedMotion(): boolean {
  return typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function Board({ tiles, size, rotation = 0, disabled, highlight, flash, pending, onPendingChange, onTrace, onSubmit, intro = false }: Props) {
  const wrap = useRef<HTMLDivElement>(null);
  // While rolling, every tile flicks through random letters, then lands on its real one.
  const [rolling, setRolling] = useState(() => intro && !reducedMotion());
  const [rollTick, setRollTick] = useState(0);
  // Per-tile tumble: random spin and landing delay, fixed for this board.
  const tumble = useMemo(
    () => tiles.map(() => ({ r: Math.round(Math.random() * 50 - 25), d: Math.round(Math.random() * 260) })),
    [tiles],
  );
  useEffect(() => {
    if (!rolling) return;
    haptic('roll');
    sound('roll');
    const tick = setInterval(() => setRollTick((t) => t + 1), 70);
    const done = setTimeout(() => setRolling(false), ROLL_MS);
    return () => {
      clearInterval(tick);
      clearTimeout(done);
    };
  }, [rolling]);
  // The tumble-and-land styling is only needed for the first second or so.
  const [landing, setLanding] = useState(intro);
  useEffect(() => {
    if (!intro) return;
    const t = setTimeout(() => setLanding(false), ROLL_MS + 900);
    return () => clearTimeout(t);
  }, [intro]);
  // Points float up from the last letter of each new word.
  const [floats, setFloats] = useState<{ key: number; x: number; y: number; points: number }[]>([]);
  useEffect(() => {
    if (flash?.kind !== 'good' || !flash.points) return;
    const f = { key: flash.key, points: flash.points, ...floatAt(flash.path, size, rotation) };
    setFloats((all) => [...all, f]);
    // Not cancelled when the highlight clears: each bubble removes itself once it has floated away.
    setTimeout(() => setFloats((all) => all.filter((x) => x.key !== f.key)), 950);
    // Only when a new word comes in.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [flash?.key]);
  // A swipe in progress (empty when not swiping).
  const [drag, setDrag] = useState<number[]>([]);
  const dragRef = useRef<number[]>([]);
  // The tile a finger went down on, and whether it has moved onto another tile since (a swipe) or not (a tap).
  const press = useRef<{ tile: number; moved: boolean } | null>(null);
  const [pressed, setPressed] = useState<number | null>(null);

  const setDragPath = useCallback(
    (p: number[]) => {
      dragRef.current = p;
      setDrag(p);
      onTrace?.(p);
    },
    [onTrace],
  );

  const tap = (t: number) => {
    const p = pending;
    if (!p.length) return onPendingChange([t]);
    const last = p[p.length - 1];
    if (t === last) {
      // Tapping the last letter again plays the word.
      onPendingChange([]);
      onSubmit(p);
      return;
    }
    const at = p.indexOf(t);
    if (at >= 0) return onPendingChange(p.slice(0, at + 1)); // back up to an earlier letter
    if (areAdjacent(size, last, t)) {
      haptic('tick');
      return onPendingChange([...p, t]);
    }
    onPendingChange([t]); // doesn't touch the word: start a new one here
  };

  // Which tile is under the pointer? Only counts near a tile's centre so
  // diagonal swipes don't clip the neighbouring tiles.
  const tileAt = (e: PointerEvent, loose: boolean): number | null => {
    const el = wrap.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    const half = rect.width / 2;
    const x = e.clientX - rect.left - half;
    const y = e.clientY - rect.top - half;
    const theta = (rotation * Math.PI) / 2;
    const gx = x * Math.cos(theta) + y * Math.sin(theta) + half;
    const gy = -x * Math.sin(theta) + y * Math.cos(theta) + half;
    const cell = rect.width / size;
    const col = Math.floor(gx / cell);
    const row = Math.floor(gy / cell);
    if (col < 0 || row < 0 || col >= size || row >= size) return null;
    const dx = gx - (col + 0.5) * cell;
    const dy = gy - (row + 0.5) * cell;
    const reach = cell * (loose ? 0.5 : 0.42);
    if (!loose && dx * dx + dy * dy > reach * reach) return null;
    return row * size + col;
  };

  const onDown = (e: PointerEvent<HTMLDivElement>) => {
    if (disabled || rolling) return;
    const t = tileAt(e, true);
    if (t === null) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    press.current = { tile: t, moved: false };
    setPressed(t);
    haptic('tick');
    // The same climbing note a slide plays, for the place this letter takes in the word:
    // the first letter of a new word, the next one of a tapped word, or an earlier one when
    // backing up. Pressing the last letter again (to play the word) stays quiet: the word's
    // own sound follows.
    const p = pending;
    const last = p[p.length - 1];
    const place = !p.length ? 0 : t === last ? -1 : p.includes(t) ? p.indexOf(t) : areAdjacent(size, last, t) ? p.length : 0;
    if (place >= 0) sound('slide', place + 1);
  };

  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    const pr = press.current;
    if (!pr || disabled || rolling) return;
    const t = tileAt(e, false);
    if (t === null) return;
    // The first move onto another tile turns the press into a swipe. Starting on
    // the last tapped letter carries on from the tapped word.
    let p = pr.moved ? dragRef.current : pending.length && pending[pending.length - 1] === pr.tile ? pending : [pr.tile];
    const last = p[p.length - 1];
    if (t === last) return;
    if (p.length >= 2 && t === p[p.length - 2]) {
      p = p.slice(0, -1);
    } else if (!p.includes(t) && areAdjacent(size, last, t)) {
      haptic('tick');
      p = [...p, t];
      sound('slide', p.length); // a note that climbs with each letter you slide onto
    } else {
      return;
    }
    if (!pr.moved) {
      pr.moved = true;
      setPressed(null);
      onPendingChange([]);
    }
    setDragPath(p);
  };

  const onUp = () => {
    const pr = press.current;
    press.current = null;
    setPressed(null);
    if (!pr) return;
    if (pr.moved) {
      const p = dragRef.current;
      setDragPath([]);
      if (p.length) onSubmit(p);
    } else {
      tap(pr.tile);
    }
  };

  const onCancel = () => {
    press.current = null;
    setPressed(null);
    setDragPath([]);
  };

  const live = drag.length ? drag : pending;
  const shown = live.length ? live : highlight ?? [];
  const flashing = flash && !live.length ? flash : null;
  const lit = new Set(flashing ? flashing.path : shown);
  const line = flashing ? flashing.path : shown;
  const center = (i: number) => [((i % size) + 0.5) * (100 / size), (Math.floor(i / size) + 0.5) * (100 / size)];

  return (
    <div
      ref={wrap}
      className={`board-wrap ${disabled ? 'is-disabled' : ''} ${rolling ? 'rolling' : ''}`}
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onCancel}
      role="grid"
      aria-label="Letter grid"
    >
      <div className="board" style={{ ['--n' as string]: size, transform: `rotate(${rotation * 90}deg)` }}>
        {tiles.map((t, i) => {
          const label = rolling ? ROLL_LETTERS[(i * 7 + rollTick * 3 + i * rollTick) % ROLL_LETTERS.length] : tileLabel(t);
          return (
            <div
              key={i}
              className={[
                'tile',
                landing ? 'landing' : '',
                lit.has(i) ? (flashing ? `flash-${flashing.kind}` : 'sel') : '',
                line[line.length - 1] === i && !flashing ? 'head' : '',
                pressed === i && !lit.has(i) ? 'pressed' : '',
              ].join(' ')}
              style={landing ? ({ ['--spin' as string]: `${tumble[i].r}deg`, ['--delay' as string]: `${tumble[i].d}ms` }) : undefined}
            >
              <span style={{ transform: `rotate(${-rotation * 90}deg)` }} className={!rolling && t.length > 1 ? 'qu' : ''}>
                {label}
              </span>
            </div>
          );
        })}
        <svg className="lace" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
          {line.length > 1 && (
            <g key={flashing ? `f${flashing.key}` : 'live'} className={flashing ? `lace-${flashing.kind}` : ''}>
              <polyline className="lace-edge" points={line.map((i) => center(i).join(',')).join(' ')} style={{ strokeWidth: 100 / size / 6.2 }} />
              <polyline className="lace-cord" points={line.map((i) => center(i).join(',')).join(' ')} style={{ strokeWidth: 100 / size / 10 }} />
            </g>
          )}
        </svg>
      </div>
      {floats.map((f) => (
        <span key={f.key} className={`float-points ${f.points >= 5 ? 'big' : ''}`} style={{ left: `${f.x}%`, top: `${f.y}%` }} aria-hidden>
          +{f.points}
        </span>
      ))}
    </div>
  );
}

/** Where the last tile of a word sits on screen (after any rotation), as percentages. */
function floatAt(path: number[], size: number, rotation: number): { x: number; y: number } {
  const i = path[path.length - 1];
  let x = ((i % size) + 0.5) / size - 0.5;
  let y = (Math.floor(i / size) + 0.5) / size - 0.5;
  for (let k = 0; k < ((rotation % 4) + 4) % 4; k++) [x, y] = [-y, x];
  return { x: (x + 0.5) * 100, y: (y + 0.5) * 100 };
}

