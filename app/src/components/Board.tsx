import { useCallback, useRef, useState, type PointerEvent } from 'react';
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
  flash?: { kind: FlashKind; path: number[]; key: number } | null;
  onTrace?: (path: number[]) => void;
  onSubmit: (path: number[]) => void;
}

/**
 * The letter grid. Drag a finger across touching tiles to spell a word; slide
 * back onto the previous tile to undo a letter; lift to submit.
 */
export function Board({ tiles, size, rotation = 0, disabled, highlight, flash, onTrace, onSubmit }: Props) {
  const wrap = useRef<HTMLDivElement>(null);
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
    if (disabled) return;
    const t = tileAt(e, true);
    if (t === null) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    active.current = true;
    vibrate(8);
    update([t]);
  };

  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!active.current || disabled) return;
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
      className={`board-wrap ${disabled ? 'is-disabled' : ''}`}
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onUp}
      role="grid"
      aria-label="Letter grid"
    >
      <div className="board" style={{ ['--n' as string]: size, transform: `rotate(${rotation * 90}deg)` }}>
        {tiles.map((t, i) => (
          <div
            key={i}
            className={[
              'tile',
              lit.has(i) ? (flashing ? `flash-${flashing.kind}` : 'sel') : '',
              line[line.length - 1] === i && !flashing ? 'head' : '',
            ].join(' ')}
          >
            <span style={{ transform: `rotate(${-rotation * 90}deg)` }} className={t.length > 1 ? 'qu' : ''}>
              {tileLabel(t)}
            </span>
          </div>
        ))}
        <svg className="lace" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
          {line.length > 1 && (
            <polyline
              key={flashing ? `f${flashing.key}` : 'live'}
              className={flashing ? `lace-${flashing.kind}` : ''}
              points={line.map((i) => center(i).join(',')).join(' ')}
              style={{ strokeWidth: 100 / size / 4.2 }}
            />
          )}
        </svg>
      </div>
    </div>
  );
}
