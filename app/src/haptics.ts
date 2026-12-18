// Little buzzes while you play. On by default; switched off on the Me page.
// The Android app uses the phone's haptic engine (crisper than a plain vibrate);
// browsers that can vibrate get a matching pattern, and the rest get nothing.
import { Capacitor } from '@capacitor/core';
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';

const KEY = 'wl.haptics';

export type HapticKind =
  | 'tick' // a letter added to the word
  | 'good' // a word found
  | 'great' // a long word, or a new best
  | 'bad' // not a word
  | 'dup' // already found
  | 'roll' // the dice landing on a new board
  | 'end' // time's up
  | 'cross'; // a shared word crossed off in a group reveal

const PATTERNS: Record<HapticKind, number | number[]> = {
  tick: 8,
  good: 22,
  great: [25, 45, 40],
  bad: [12, 45, 12],
  dup: 12,
  roll: [35, 45, 35, 45, 35, 45, 60],
  end: [60, 90, 60],
  cross: 10,
};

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

function native(kind: HapticKind): Promise<void> {
  const light = () => Haptics.impact({ style: ImpactStyle.Light });
  switch (kind) {
    case 'tick':
    case 'cross':
    case 'dup':
      return light();
    case 'good':
      return Haptics.impact({ style: ImpactStyle.Medium });
    case 'great':
      return Haptics.notification({ type: NotificationType.Success });
    case 'bad':
      return Haptics.notification({ type: NotificationType.Error });
    case 'end':
      return Haptics.notification({ type: NotificationType.Warning });
    case 'roll':
      // dice rattling, then landing
      [0, 90, 180, 270].forEach((ms) => setTimeout(() => void light().catch(() => {}), ms));
      return new Promise((done) => setTimeout(() => void Haptics.impact({ style: ImpactStyle.Heavy }).catch(() => {}).finally(done), 380));
  }
}

export function haptic(kind: HapticKind) {
  if (!hapticsOn()) return;
  try {
    if (Capacitor.isNativePlatform()) void native(kind).catch(() => {});
    else navigator.vibrate?.(PATTERNS[kind]);
  } catch {
    // no vibration here
  }
}
