import { useEffect, useLayoutEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import type { ThemeUnlock } from '../../../shared/api';
import { THEMES } from '../theme';
import { Icon } from './icons';

/**
 * The theme chooser: a panel pinned to the bottom of the screen. Its size and layout
 * never depend on the theme, so a choice you tap stays exactly where it is while the
 * page above it restyles. Themes are listed lightest to darkest, so the panel opens
 * scrolled to the one you're using (only when it opens, never while you tap). Locked ones
 * say how to unlock them instead of what they are.
 */
export function ThemeSheet({
  current,
  mine,
  locks,
  onPick,
  onClose,
}: {
  current: string;
  /** The themes that can be picked. */
  mine: Set<string>;
  /** How to unlock each of the others, once the server has said. */
  locks: Map<string, ThemeUnlock>;
  onPick: (id: string) => void;
  onClose: () => void;
}) {
  const list = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const box = list.current;
    const on = box?.querySelector<HTMLElement>('[aria-checked="true"]');
    if (!box || !on) return;
    const top = on.getBoundingClientRect().top - box.getBoundingClientRect().top + box.scrollTop;
    box.scrollTop = Math.max(0, top - (box.clientHeight - on.offsetHeight) / 2);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return createPortal(
    <div className="theme-sheet" role="dialog" aria-label="Choose a theme">
      <div className="theme-sheet-head">
        <span>
          Themes <small>{THEMES.filter((t) => mine.has(t.id)).length} of {THEMES.length} unlocked</small>
        </span>
        <button type="button" className="theme-sheet-done" onClick={onClose}>
          Done
        </button>
      </div>
      <div className="theme-picker" role="radiogroup" aria-label="Theme" ref={list}>
        {THEMES.map((t) => {
          const locked = !mine.has(t.id);
          const lock = locks.get(t.id);
          return (
            <button
              key={t.id}
              type="button"
              role="radio"
              aria-checked={current === t.id}
              aria-disabled={locked}
              className={`theme-option ${current === t.id ? 'on' : ''} ${locked ? 'locked' : ''}`}
              onClick={() => !locked && onPick(t.id)}
            >
              {/* A swatch drawn in the theme's own colours and title font. */}
              <span className="theme-swatch" style={{ background: t.bg, color: t.fg, fontFamily: t.font }} aria-hidden>
                Aa<i style={{ background: t.accent }} />
              </span>
              <span className="theme-name">{t.name}</span>
              <span className="theme-note">{locked ? (lock?.by.description ?? 'Locked') : t.note}</span>
              {locked && (
                <span className="theme-lock">
                  <Icon name="lock" size={18} />
                  {lock?.progress && lock.progress.have > 0 && (
                    <small>
                      {lock.progress.have}/{lock.progress.need}
                    </small>
                  )}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>,
    document.body,
  );
}
