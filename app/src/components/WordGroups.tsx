import { Fragment, useLayoutEffect, useRef, useState } from 'react';
import { wordScore } from '../../../shared/game';
import { formatPct, rarityClass, upper } from '../util';
import { WordDetail } from './WordDetail';

export interface GroupWord {
  word: string;
  /** Percent of players who found it (daily boards only). */
  pct?: number;
  /** Shown in place of the percent, like "Only you!". */
  note?: string;
}

const label = (w: GroupWord) => w.note ?? (w.pct !== undefined ? formatPct(w.pct) : undefined);

/**
 * A list of words (the ones you found, the ones you missed), grouped by length with the
 * longest first and laid out in columns so it's easy to scan. Within a length, the
 * most-found words come first when there are percentages, otherwise A to Z. Tapping a word opens
 * its board and definition right below its row.
 */
export function WordGroups({
  words,
  selected,
  onSelect,
  board,
}: {
  words: GroupWord[];
  selected?: string | null;
  onSelect?: (word: string) => void;
  board?: { tiles: string[]; size: number };
}) {
  const groups = new Map<number, GroupWord[]>();
  for (const w of words) {
    const key = Math.min(w.word.length, 8);
    groups.set(key, [...(groups.get(key) ?? []), w]);
  }
  const keys = [...groups.keys()].sort((a, b) => b - a);
  const hasPct = words.some((w) => w.pct !== undefined);

  // Each group's columns are at least as wide as its widest word (with its %) as actually drawn,
  // so a word is never cut short, whatever the theme's font or the phone's text size. Measured
  // before the screen updates, and again once the theme's fonts have loaded.
  const root = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState<Record<number, number>>({});
  useLayoutEffect(() => {
    const el = root.current;
    if (!el) return;
    let live = true;
    const measure = () => {
      if (!live) return;
      const next: Record<number, number> = {};
      for (const grid of el.querySelectorAll<HTMLElement>('.word-grid')) {
        let widest = 0;
        for (const b of grid.querySelectorAll<HTMLElement>('.wg-word')) {
          const text = b.querySelector<HTMLElement>('.wg-text');
          const tag = b.querySelector<HTMLElement>('small');
          const cs = getComputedStyle(b);
          const w =
            (text?.scrollWidth ?? 0) +
            (tag ? tag.offsetWidth + (parseFloat(cs.columnGap) || 0) : 0) +
            parseFloat(cs.paddingLeft) +
            parseFloat(cs.paddingRight);
          widest = Math.max(widest, Math.ceil(w) + 2);
        }
        next[Number(grid.dataset.len)] = widest;
      }
      setFit((cur) => (JSON.stringify(cur) === JSON.stringify(next) ? cur : next));
    };
    measure();
    document.fonts?.ready.then(measure);
    return () => {
      live = false;
    };
  }, [words]);

  return (
    <div className="word-groups" ref={root}>
      {keys.map((len) => {
        const items = [...groups.get(len)!].sort((a, b) =>
          hasPct ? (b.pct ?? 0) - (a.pct ?? 0) || a.word.localeCompare(b.word) : a.word.localeCompare(b.word),
        );
        const pts = wordScore('x'.repeat(len));
        // Columns at least as wide as the group's widest word and its % (measured above, with a rough
        // guess from the letter count for the very first layout), so nothing gets cut off.
        const longest = Math.max(...items.map((w) => w.word.length));
        const longestLabel = Math.max(0, ...items.map((w) => label(w)?.length ?? 0));
        const colWidth = Math.max(fit[len] ?? 0, longest * 12 + (longestLabel ? Math.max(42, longestLabel * 7 + 14) : 0) + 14);
        return (
          <section key={len} className="word-group">
            <h4>
              {len === 8 ? '8+ letters' : `${len} letters`}
              <span>
                {items.length} · {pts} {pts === 1 ? 'pt' : 'pts'} each
              </span>
            </h4>
            <div className="word-grid" data-len={len} style={{ gridTemplateColumns: `repeat(auto-fill, minmax(min(${colWidth}px, 100%), 1fr))` }}>
              {items.map((w) => (
                <Fragment key={w.word}>
                  <button
                    className={`wg-word ${selected === w.word ? 'on' : ''}`}
                    aria-expanded={selected === w.word}
                    onClick={() => onSelect?.(w.word)}
                  >
                    <span className="wg-text">{upper(w.word)}</span>
                    {label(w) && <small className={w.pct !== undefined ? rarityClass(w.pct) : ''}>{label(w)}</small>}
                  </button>
                  {/* The grid packs densely, so the rest of this row stays above the panel. */}
                  {board && selected === w.word && (
                    <WordDetail
                      word={w.word}
                      tiles={board.tiles}
                      size={board.size}
                      meta={
                        w.note === 'Only you!'
                          ? 'Only you found it'
                          : w.pct !== undefined
                            ? `${formatPct(w.pct)} of players found it`
                            : `${pts} ${pts === 1 ? 'pt' : 'pts'}`
                      }
                    />
                  )}
                </Fragment>
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}
