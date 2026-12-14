import { findPath, tileLabel } from '../../../shared/game';

/** A small, static board. Pass `word` to trace it on the grid. */
export function MiniBoard({ tiles, size, word, className = '' }: { tiles: string[]; size: number; word?: string | null; className?: string }) {
  const path = word ? findPath(tiles, size, word) ?? [] : [];
  const order = new Map(path.map((t, i) => [t, i]));
  const center = (i: number) => [((i % size) + 0.5) * (100 / size), (Math.floor(i / size) + 0.5) * (100 / size)];
  return (
    <div className={`mini-board ${className}`} style={{ ['--n' as string]: size }}>
      {tiles.map((t, i) => (
        <div key={i} className={`mini-tile ${order.has(i) ? (order.get(i) === 0 ? 'sel first' : 'sel') : ''}`}>
          {tileLabel(t)}
        </div>
      ))}
      {path.length > 1 && (
        <svg className="lace" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
          <polyline className="lace-edge" points={path.map((i) => center(i).join(',')).join(' ')} style={{ strokeWidth: 100 / size / 7 }} />
          <polyline className="lace-cord" points={path.map((i) => center(i).join(',')).join(' ')} style={{ strokeWidth: 100 / size / 11 }} />
        </svg>
      )}
    </div>
  );
}
