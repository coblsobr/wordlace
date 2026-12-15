import { wordScore } from '../../../shared/game';
import { formatPct, rarityClass, upper } from '../util';

export interface GroupWord {
  word: string;
  /** Percent of players who found it (daily boards only). */
  pct?: number;
}

/**
 * A long list of words (like the ones you missed), grouped by length with the
 * longest first and laid out in columns so it's easy to scan.
 */
export function WordGroups({
  words,
  selected,
  onSelect,
}: {
  words: GroupWord[];
  selected?: string | null;
  onSelect?: (word: string) => void;
}) {
  const groups = new Map<number, GroupWord[]>();
  for (const w of words) {
    const key = Math.min(w.word.length, 8);
    groups.set(key, [...(groups.get(key) ?? []), w]);
  }
  const keys = [...groups.keys()].sort((a, b) => b - a);
  const hasPct = words.some((w) => w.pct !== undefined);

  return (
    <div className="word-groups">
      {keys.map((len) => {
        const items = [...groups.get(len)!].sort((a, b) =>
          hasPct ? (b.pct ?? 0) - (a.pct ?? 0) || a.word.localeCompare(b.word) : a.word.localeCompare(b.word),
        );
        const pts = wordScore('x'.repeat(len));
        // Columns just wide enough for this group's longest word (and its %), so nothing gets cut off.
        const longest = Math.max(...items.map((w) => w.word.length));
        const colWidth = longest * 12 + (hasPct ? 42 : 0) + 14;
        return (
          <section key={len} className="word-group">
            <h4>
              {len === 8 ? '8+ letters' : `${len} letters`}
              <span>
                {items.length} · {pts} {pts === 1 ? 'pt' : 'pts'} each
              </span>
            </h4>
            <div className="word-grid" style={{ gridTemplateColumns: `repeat(auto-fill, minmax(${colWidth}px, 1fr))` }}>
              {items.map((w) => (
                <button
                  key={w.word}
                  className={`wg-word ${selected === w.word ? 'on' : ''}`}
                  onClick={() => onSelect?.(w.word)}
                >
                  <span className="wg-text">{upper(w.word)}</span>
                  {w.pct !== undefined && <small className={rarityClass(w.pct)}>{formatPct(w.pct)}</small>}
                </button>
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}
