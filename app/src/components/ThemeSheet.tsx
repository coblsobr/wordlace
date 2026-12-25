import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { ThemeUnlock } from '../../../shared/api';
import { THEME_UNLOCKS } from '../../../shared/themeUnlocks';
import { useHold } from '../hold';
import { THEMES, type ThemeInfo, type ThemeWhy } from '../theme';
import { fullDate, leadIn } from '../util';
import { Icon } from './icons';

/** What holding a theme shows: how to unlock it, or how it was unlocked. */
function ThemeDetails({ theme, why, lock, onClose }: { theme: ThemeInfo; why?: ThemeWhy; lock?: ThemeUnlock; onClose: () => void }) {
  const by = THEME_UNLOCKS[theme.id];
  const when = lock?.at ? ` ${fullDate(lock.at)}` : '';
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
            <b>{leadIn(by.name)}</b> {by.description}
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

  const holding = useHold(setDetails);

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
