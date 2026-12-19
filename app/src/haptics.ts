// Little buzzes while you play, kept very light. On by default; switched off on
// the Settings page. The Android app plays short, soft pulses through a tiny built-in
// plugin (android/.../BuzzPlugin.java) so the strength can be turned right down;
// browsers that can vibrate get short pulses, and the rest get nothing.
import { Capacitor, registerPlugin } from '@capacitor/core';

const KEY = 'wl.haptics';

export type HapticKind =
  | 'tick' // a letter added to the word
  | 'good' // a word found
  | 'great' // a long word, or a new best
  | 'bad' // not a word
  | 'dup' // already found
  | 'roll' // the dice landing on a new board
  | 'end' // time's up
  | 'cross' // a shared word crossed off in a group reveal
  | 'boom' // a word knocked out in a round reveal: a real thump
  | 'bigBoom'; // a big word knocked out: a double thump

type Buzz = { pulses: number[]; gap?: number; strength: number };

const Buzzer = registerPlugin<{ play(b: Buzz): Promise<void> }>('Buzz');

// strength is 1-255 on the phone's motor; the stock "light" impact is 110 for 50ms
const BUZZ: Record<HapticKind, Buzz> = {
  tick: { pulses: [8], strength: 40 },
  cross: { pulses: [8], strength: 40 },
  dup: { pulses: [8], strength: 40 },
  good: { pulses: [12], strength: 55 },
  great: { pulses: [10, 12], gap: 70, strength: 60 },
  bad: { pulses: [8, 8], gap: 70, strength: 45 },
  roll: { pulses: [6, 6, 10], gap: 80, strength: 40 },
  end: { pulses: [18], strength: 60 },
  // The reveal's hits are meant to be felt, so they're stronger than the light ticks above.
  boom: { pulses: [28], strength: 150 },
  bigBoom: { pulses: [40, 55], gap: 45, strength: 230 },
};

function webPattern({ pulses, gap = 60, strength }: Buzz): number[] {
  // browsers can't set strength, so the pulses just stay short
  return pulses.flatMap((ms, i) => (i ? [gap, Math.min(ms, strength > 100 ? 40 : 8)] : [Math.min(ms, strength > 100 ? 40 : 8)]));
}

export function hapticsOn(): boolean {
  try {
    return localStorage.getItem(KEY) !== 'off';
  } catch {
    return true;
  }
}

export function setHapticsOn(on: boolean) {
  try {
    localStorage.setItem(KEY, on ? 'on' : 'off');
  } catch {
    // not saved
  }
  if (on) haptic('good'); // a buzz so you can feel it's on
}

export function haptic(kind: HapticKind) {
  if (!hapticsOn()) return;
  try {
    if (Capacitor.isNativePlatform()) void Buzzer.play(BUZZ[kind]).catch(() => {});
    else navigator.vibrate?.(webPattern(BUZZ[kind]));
  } catch {
    // no vibration here
  }
}
