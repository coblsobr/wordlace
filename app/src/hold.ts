// Press and hold: the finger stays put on something for a moment. Scrolling or lifting early
// cancels it, and the tap that ends a hold doesn't also count as a tap.
import { useEffect, useRef, type MouseEvent, type PointerEvent } from 'react';
import { haptic } from './haptics';

const HOLD_MS = 400;

/** Handlers for a list whose items have a `data-id`: calls `onHold` with the id of the one held. */
export function useHold(onHold: (id: string) => void) {
  const hold = useRef({ timer: 0, x: 0, y: 0, held: false });
  const idAt = (e: { target: EventTarget }) => (e.target as Element).closest<HTMLElement>('[data-id]')?.dataset.id;
  const show = (id: string) => {
    hold.current.held = true;
    onHold(id);
    haptic('tick');
  };
  const letGo = () => clearTimeout(hold.current.timer);
  useEffect(() => () => clearTimeout(hold.current.timer), []);
  return {
    onPointerDown: (e: PointerEvent) => {
      letGo();
      const id = idAt(e);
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
      const id = idAt(e);
      if (id && !hold.current.held) show(id);
    },
    onClickCapture: (e: MouseEvent) => {
      if (hold.current.held) e.stopPropagation();
      hold.current.held = false;
    },
  };
}
