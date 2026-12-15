import { useEffect, useState } from 'react';
import { upper } from '../util';
import { MiniBoard } from './MiniBoard';

/**
 * When you tap a word far down a results list, the big board is off screen,
 * so a small copy floats in the corner showing where the word is. Tap it to close.
 */
export function TracePeek({ tiles, size, word, onClose }: { tiles: string[]; size: number; word: string | null; onClose: () => void }) {
  const [scrolled, setScrolled] = useState(() => typeof window !== 'undefined' && window.scrollY > 260);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 260);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);
  if (!word || !scrolled) return null;
  return (
    <button className="trace-peek" onClick={onClose} aria-label={`${word} on the board. Tap to close.`}>
      <MiniBoard tiles={tiles} size={size} word={word} />
      <span>{upper(word)}</span>
    </button>
  );
}
