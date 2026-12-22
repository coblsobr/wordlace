import { useEffect, useLayoutEffect, useRef, useState, type MouseEvent, type PointerEvent } from 'react';
import { createPortal } from 'react-dom';
import type { ThemeUnlock } from '../../../shared/api';
import { THEME_UNLOCKS } from '../../../shared/themeUnlocks';
import { haptic } from '../haptics';
import { THEMES, type ThemeInfo, type ThemeWhy } from '../theme';
import { Icon } from './icons';

const HOLD_MS = 400;

/** What holding a theme shows: how to unlock it, or how it was unlocked. */
function ThemeDetails({ theme, why, lock, onClose }: { theme: ThemeInfo; why?: ThemeWhy; lock?: ThemeUnlock; onClose: () => void }) {
  const by = THEME_UNLOCKS[theme.id];
  const when = lock?.at ? ` ${new Date(lock.at).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}` : '';
  const progress = !why && lock?.progress;
  return (
    <div className="theme-info" role="status" onClick={onClose}>
      <span className="theme-swatch" style={{ background: theme.bg, color: theme.fg, fontFamily: theme.font }} aria-hidden>
        Aa<i style={{ background: theme.accent }} />
      </span>
      <div className="grow">
        <div className="theme-info-name">{theme.name}</div>
        <div className="theme-info-kicker">
          <Icon name={why ? 'check' : 'lock'} size={14} />
          {why === 'free' ? 'Yours from the start' : why === 'kept' ? 'Already yours' : why ? `Unlocked${when}` : 'How to unlock it'}
        </div>
        {why === 'free' && <p>Everyone starts with this one.</p>}
        {why === 'kept' && <p>You were using it before themes had to be unlocked, so you keep it on this phone.</p>}
        {by && why !== 'free' && (
          <p>
            {why === 'kept' && 'Others unlock it with '}
            <b>{by.name}:</b> {by.description}
          </p>
        )}
        {progress && (
          <div className="theme-info-progress">
            <span className="ach-bar">
              <i style={{ width: `${(progress.have / progress.need) * 100}%` }} />
            </span>
            {progress.have}/{progress.need}
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * The theme chooser: a panel pinned to the bottom of the screen. Its size and layout
 * never depend on the theme, so a choice you tap stays exactly where it is while the
 * page above it restyles. Themes are listed lightest to darkest, so the panel opens
 * scrolled to the one you're using (only when it opens, never while you tap). Locked ones
 * say how to unlock them instead of what they are. Holding any of them (or tapping a locked
 * one) shows its details above the panel, clear of your finger and of the list.
 */
export function ThemeSheet({
  current,
  mine,
  locks,
  onPick,
  onClose,
}: {
  current: string;
  /** The themes that can be picked, and why. */
  mine: Map<string, ThemeWhy>;
  /** How far along each one is or when it was unlocked, once the server has said. */
  locks: Map<string, ThemeUnlock>;
  onPick: (id: string) => void;
  onClose: () => void;
}) {
  const list = useRef<HTMLDivElement>(null);
  const [details, setDetails] = useState<string | null>(null);
  const shown = THEMES.find((t) => t.id === details);

  // A hold: the finger stays put on a theme for a moment. Scrolling or lifting early cancels it,
  // and the tap that ends a hold doesn't also pick the theme.
  const hold = useRef({ timer: 0, x: 0, y: 0, held: false });
  const themeAt = (e: { target: EventTarget }) => (e.target as Element).closest<HTMLElement>('.theme-option')?.dataset.id;
  const show = (id: string) => {
    hold.current.held = true;
    setDetails(id);
    haptic('tick');
  };
  const letGo = () => clearTimeout(hold.current.timer);
  const holding = {
    onPointerDown: (e: PointerEvent) => {
      letGo();
      const id = themeAt(e);
      hold.current = { timer: 0, x: e.clientX, y: e.clientY, held: false };
      if (id && e.button === 0) hold.current.timer = window.setTimeout(() => show(id), HOLD_MS);
    },
    onPointerMove: (e: PointerEvent) => {
      if (Math.hypot(e.clientX - hold.current.x, e.clientY - hold.current.y) > 10) letGo();
    },
    onPointerUp: letGo,
    onPointerCancel: letGo,
    // The phone's own long-press menu (or a right click) means the same thing.
    onContextMenu: (e: MouseEvent) => {
      e.preventDefault();
      letGo();
      const id = themeAt(e);
      if (id && !hold.current.held) show(id);
    },
    onClickCapture: (e: MouseEvent) => {
      if (hold.current.held) e.stopPropagation();
      hold.current.held = false;
    },
  };
  useEffect(() => () => clearTimeout(hold.current.timer), []);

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
      {shown && <ThemeDetails theme={shown} why={mine.get(shown.id)} lock={locks.get(shown.id)} onClose={() => setDetails(null)} />}
      <div className="theme-sheet-head">
        <span>
          Themes <small>{THEMES.filter((t) => mine.has(t.id)).length} of {THEMES.length} unlocked</small>
          <small className="theme-sheet-hint">Hold one to see how it's unlocked</small>
        </span>
        <button type="button" className="theme-sheet-done" onClick={onClose}>
          Done
        </button>
      </div>
      <div className="theme-picker" role="radiogroup" aria-label="Theme" ref={list} {...holding}>
        {THEMES.map((t) => {
          const locked = !mine.has(t.id);
          const lock = locks.get(t.id);
          return (
            <button
              key={t.id}
              data-id={t.id}
              type="button"
              role="radio"
              aria-checked={current === t.id}
              aria-disabled={locked}
              className={`theme-option ${current === t.id ? 'on' : ''} ${locked ? 'locked' : ''}`}
              onClick={() => {
                setDetails(locked ? t.id : null);
                if (!locked) onPick(t.id);
              }}
            >
              {/* A swatch drawn in the theme's own colours and title font. */}
              <span className="theme-swatch" style={{ background: t.bg, color: t.fg, fontFamily: t.font }} aria-hidden>
                Aa<i style={{ background: t.accent }} />
              </span>
              <span className="theme-name">{t.name}</span>
              <span className="theme-note">{locked ? THEME_UNLOCKS[t.id].description : t.note}</span>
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
