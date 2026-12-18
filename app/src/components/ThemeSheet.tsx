import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { THEMES } from '../theme';

/**
 * The theme chooser: a panel pinned to the bottom of the screen. Its size and layout
 * never depend on the theme, so a choice you tap stays exactly where it is while the
 * page above it restyles.
 */
export function ThemeSheet({ current, onPick, onClose }: { current: string; onPick: (id: string) => void; onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return createPortal(
    <div className="theme-sheet" role="dialog" aria-label="Choose a theme">
      <div className="theme-sheet-head">
        <span>Theme</span>
        <button type="button" className="theme-sheet-done" onClick={onClose}>
          Done
        </button>
      </div>
      <div className="theme-picker" role="radiogroup" aria-label="Theme">
        {THEMES.map((t) => (
          <button
            key={t.id}
            type="button"
            role="radio"
            aria-checked={current === t.id}
            className={`theme-option ${current === t.id ? 'on' : ''}`}
            onClick={() => onPick(t.id)}
          >
            {/* A swatch drawn in the theme's own colours and title font. */}
            <span className="theme-swatch" style={{ background: t.bg, color: t.fg, fontFamily: t.font }} aria-hidden>
              Aa<i style={{ background: t.accent }} />
            </span>
            <span className="theme-name">{t.name}</span>
            <span className="theme-note">{t.note}</span>
          </button>
        ))}
      </div>
    </div>,
    document.body,
  );
}
