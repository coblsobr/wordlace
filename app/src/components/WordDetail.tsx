import { Children, Fragment, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { useDefinition, type Meaning } from '../game/definitions';
import { upper } from '../util';
import { MiniBoard } from './MiniBoard';

function MeaningLine({ m, also }: { m: Meaning; also?: boolean }) {
  return (
    <p className={also ? 'wd-also' : 'wd-def'}>
      {also && <span className="wd-also-tag">Also</span>}
      <span className="wd-pos">{m.label}</span>
      {m.from && (
        <span className="wd-from">
          from <b>{upper(m.from)}</b>:
        </span>
      )}{' '}
      {m.text}
    </p>
  );
}

/**
 * Opens right under a word you tap in a results list: where it is on the board,
 * and what it means.
 */
export function WordDetail({
  word,
  tiles,
  size,
  meta,
  compact = false,
}: {
  word: string;
  tiles: string[];
  size: number;
  /** A small line next to the word, like "12% of players". */
  meta?: ReactNode;
  /** Board above the text, for narrow spots like a reveal sheet. */
  compact?: boolean;
}) {
  const def = useDefinition(word);
  return (
    <div className={`word-detail ${compact ? 'compact' : ''}`}>
      <MiniBoard tiles={tiles} size={size} word={word} />
      <div className="wd-body">
        <div className="wd-head">
          <strong>{upper(word)}</strong>
          {meta && <span className="wd-meta">{meta}</span>}
        </div>
        {def.status === 'loading' ? (
          <p className="wd-def muted">Looking it up…</p>
        ) : def.status === 'error' ? (
          <p className="wd-def muted">Definitions aren't available offline yet.</p>
        ) : def.def ? (
          <>
            <MeaningLine m={def.def.main} />
            {def.def.also && <MeaningLine m={def.def.also} also />}
          </>
        ) : (
          <p className="wd-def muted">No definition for this one.</p>
        )}
      </div>
    </div>
  );
}

/**
 * Wrapping chips where the panel for the tapped chip opens right below that chip's
 * line, so it shows up next to your finger instead of at the end of the list.
 */
export function ChipFlow({
  className = 'chips',
  selectedIndex,
  detail,
  children,
}: {
  className?: string;
  /** Index of the tapped chip among the children, or -1. */
  selectedIndex: number;
  detail: ReactNode;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const chips = Children.toArray(children);
  const [width, setWidth] = useState(0);
  // Where the panel goes: after the last chip on the tapped chip's line. Null while measuring.
  const [after, setAfter] = useState<number | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(([entry]) => setWidth(Math.round(entry.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Take the panel out, measure the lines, then put it back (all before the screen updates).
  useLayoutEffect(() => setAfter(null), [selectedIndex, width, chips.length]);
  useLayoutEffect(() => {
    if (after !== null || selectedIndex < 0 || !ref.current) return;
    const els = [...ref.current.children] as HTMLElement[];
    const top = els[selectedIndex]?.offsetTop;
    let i = selectedIndex;
    while (i + 1 < els.length && els[i + 1].offsetTop === top) i++;
    setAfter(i);
  });

  const shown = [...chips];
  if (selectedIndex >= 0 && after !== null) shown.splice(after + 1, 0, <Fragment key="__detail">{detail}</Fragment>);
  return (
    <div ref={ref} className={className}>
      {shown}
    </div>
  );
}
