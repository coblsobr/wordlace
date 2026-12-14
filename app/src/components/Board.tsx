import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import { areAdjacent, tileLabel } from '../../../shared/game';
import { vibrate } from '../util';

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
  onTrace?: (path: number[]) => void;
  onSubmit: (path: number[]) => void;
}

/**
 * The letter grid. Drag a finger across touching tiles to spell a word; slide
 * back onto the previous tile to undo a letter; lift to submit.
 */
const ROLL_LETTERS = 'ABCDEFGHIKLMNOPRSTUWY';
export const ROLL_MS = 950;

function reducedMotion(): boolean {
  return typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function Board({ tiles, size, rotation = 0, disabled, highlight, flash, onTrace, onSubmit, intro = false }: Props) {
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
    vibrate([35, 45, 35, 45, 35, 45, 60]);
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
  // A wrong word gives the whole tray a quick shake.
  useEffect(() => {
    if (flash?.kind !== 'bad' || reducedMotion()) return;
    wrap.current?.animate(
      [
        { transform: 'translateX(0)' },
        { transform: 'translateX(-9px) rotate(-1.2deg)' },
        { transform: 'translateX(8px) rotate(1deg)' },
        { transform: 'translateX(-5px) rotate(-0.6deg)' },
        { transform: 'translateX(3px)' },
        { transform: 'translateX(0)' },
      ],
      { duration: 360, easing: 'ease-out' },
    );
  }, [flash]);
  const [path, setPath] = useState<number[]>([]);
  const pathRef = useRef<number[]>([]);
  const active = useRef(false);

  const update = useCallback(
    (p: number[]) => {
      pathRef.current = p;
      setPath(p);
      onTrace?.(p);
    },
    [onTrace],
  );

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
    active.current = true;
    vibrate(8);
    update([t]);
  };

  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!active.current || disabled || rolling) return;
    const t = tileAt(e, false);
    if (t === null) return;
    const p = pathRef.current;
    const last = p[p.length - 1];
    if (t === last) return;
    if (p.length >= 2 && t === p[p.length - 2]) {
      update(p.slice(0, -1));
      return;
    }
    if (!p.includes(t) && areAdjacent(size, last, t)) {
      vibrate(8);
      update([...p, t]);
    }
  };

  const onUp = () => {
    if (!active.current) return;
    active.current = false;
    const p = pathRef.current;
    update([]);
    if (p.length) onSubmit(p);
  };

  const shown = path.length ? path : highlight ?? [];
  const flashing = flash && !path.length ? flash : null;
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
      onPointerCancel={onUp}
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

