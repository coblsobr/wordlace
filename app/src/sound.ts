// Little sound effects (no music), made on the fly with Web Audio so there are no sound files
// to download. On by default; switched off in Settings. The audio starts on the first tap,
// as phones require.

const KEY = 'wl.sound';

export type SoundKind =
  | 'slide' // a letter added, by sliding or tapping: a note that rises with each letter
  | 'ui' // a tap on a button, link, tab or switch around the app (n: 0 plain, 1 switch on, 2 switch off, 3 back)
  | 'good' // a word found
  | 'great' // a long word
  | 'bad' // not a word
  | 'dup' // already found
  | 'roll' // the dice landing on a new board
  | 'warn30' // 30 seconds left
  | 'warn10' // 10 seconds left
  | 'end' // time's up
  // Round reveals, bowling-alley style:
  | 'nowup' // a player steps up: their name clatters onto the scoreboard (n = letters), ding ding
  | 'bowl' // a ball rolls in and knocks a word over like a pin
  | 'bomb' // a cartoon bomb whistles down and goes boom
  | 'mallet' // a mallet bonks a word flat
  | 'ufo' // a flying saucer beams a word up
  | 'gutter' // they had none of your words: sad trombone
  | 'standing' // your words still standing
  | 'lit' // a word that scores lights up
  | 'win'; // game won

export function soundOn(): boolean {
  try {
    return localStorage.getItem(KEY) !== 'off';
  } catch {
    return true;
  }
}

export function setSoundOn(on: boolean) {
  try {
    localStorage.setItem(KEY, on ? 'on' : 'off');
  } catch {
    // not saved
  }
  if (on) sound('good'); // so you can hear it's on
}

let ctx: AudioContext | null = null;
let master: GainNode | null = null;

function audio(): { c: AudioContext; out: GainNode } | null {
  try {
    if (!ctx) {
      const C = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!C) return null;
      ctx = new C();
      master = ctx.createGain();
      master.gain.value = 0.55;
      master.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') void ctx.resume();
    return { c: ctx, out: master! };
  } catch {
    return null;
  }
}

interface ToneOpts {
  type?: OscillatorType;
  gain?: number;
  /** Glide to this frequency over the note. */
  to?: number;
  attack?: number;
}

function tone(a: { c: AudioContext; out: GainNode }, freq: number, at: number, dur: number, o: ToneOpts = {}) {
  const { c, out } = a;
  const osc = c.createOscillator();
  const g = c.createGain();
  osc.type = o.type ?? 'sine';
  osc.frequency.setValueAtTime(freq, at);
  if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, at + dur);
  const peak = o.gain ?? 0.2;
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(peak, at + (o.attack ?? 0.006));
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  osc.connect(g).connect(out);
  osc.start(at);
  osc.stop(at + dur + 0.02);
}

let noiseBuf: AudioBuffer | null = null;
function noise(a: { c: AudioContext; out: GainNode }, at: number, dur: number, freq: number, gain: number, sweepTo?: number) {
  const { c, out } = a;
  if (!noiseBuf) {
    noiseBuf = c.createBuffer(1, c.sampleRate, c.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const src = c.createBufferSource();
  src.buffer = noiseBuf;
  const f = c.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.setValueAtTime(freq, at);
  if (sweepTo) f.frequency.exponentialRampToValueAtTime(sweepTo, at + dur);
  f.Q.value = 1.2;
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(gain, at + 0.004);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  src.connect(f).connect(g).connect(out);
  src.start(at, Math.random() * 0.5);
  src.stop(at + dur + 0.02);
}

// A major pentatonic run for sliding: every letter is a step up and it always sounds nice.
const PENTA = [0, 2, 4, 7, 9];
const step = (n: number) => 392 * Math.pow(2, (PENTA[n % 5] + 12 * Math.floor(n / 5)) / 12);

export type RevealStyle = 'bowl' | 'bomb' | 'mallet' | 'ufo' | 'anvil' | 'glove' | 'teeth' | 'cloud';

/**
 * A round reveal's hit, in two parts so the sound lands with the picture: the run-up (a bomb
 * whistling down, a ball rumbling along, a mallet winding up, a saucer humming in, an anvil
 * whooshing down, a glove's spring being wound, teeth chattering, thunder rumbling) lasting
 * `ms`, then the impact. Big words get a bigger impact.
 */
export function revealSound(style: RevealStyle, phase: 'approach' | 'impact', o: { ms?: number; big?: boolean } = {}) {
  if (!soundOn()) return;
  const a = audio();
  if (!a) return;
  const t = a.c.currentTime + 0.005;
  const len = Math.max(0.15, (o.ms ?? 600) / 1000);
  const big = !!o.big;
  if (phase === 'approach') {
    switch (style) {
      case 'bomb':
        tone(a, big ? 2000 : 1600, t, len, { gain: 0.06, to: big ? 300 : 420 });
        break;
      case 'bowl':
        noise(a, t, len, 140, big ? 0.5 : 0.35, 260);
        break;
      case 'mallet':
        tone(a, 220, t, len, { gain: 0.08, to: big ? 900 : 560, type: 'triangle' });
        break;
      case 'ufo':
        for (let k = 0; k * 0.07 < len; k++) tone(a, k % 2 ? 600 : 760, t + k * 0.07, 0.08, { gain: 0.05 });
        break;
      case 'anvil':
        // air rushing past, faster and faster
        noise(a, t, len, 300, big ? 0.4 : 0.3, 2400);
        break;
      case 'glove': {
        // the spring winding up, click click click... then SPROING
        const wind = Math.max(0, len - 0.16);
        for (let k = 0; k * 0.06 < wind; k++) noise(a, t + k * 0.06, 0.02, 2600, 0.22);
        tone(a, 260, t + wind, 0.16, { gain: 0.07, type: 'square', to: 1300 });
        break;
      }
      case 'teeth':
        for (let k = 0; k * 0.055 < len; k++) noise(a, t + k * 0.055, 0.018, 3400, 0.26);
        break;
      case 'cloud':
        noise(a, t, len, 70, big ? 0.7 : 0.5, 130);
        break;
    }
    return;
  }
  switch (style) {
    case 'bomb':
      noise(a, t, big ? 0.9 : 0.5, 200, big ? 0.9 : 0.6, 60);
      tone(a, big ? 70 : 90, t, big ? 0.7 : 0.4, { gain: big ? 0.4 : 0.25, to: 35 });
      if (big) noise(a, t + 0.08, 0.6, 1200, 0.3, 300);
      break;
    case 'bowl':
      for (let k = 0; k < (big ? 10 : 6); k++) noise(a, t + k * 0.03 + Math.random() * 0.02, 0.07, 1600 + Math.random() * 2200, big ? 0.45 : 0.35);
      tone(a, 220, t, 0.14, { gain: 0.14, type: 'triangle', to: 130 });
      break;
    case 'mallet':
      tone(a, big ? 95 : 120, t, big ? 0.25 : 0.15, { gain: big ? 0.4 : 0.3, to: 50 });
      noise(a, t, 0.06, 900, 0.35);
      tone(a, 700, t + 0.08, 0.35, { gain: 0.05, to: 1100 });
      break;
    case 'ufo':
      tone(a, big ? 1800 : 1400, t, big ? 0.4 : 0.24, { gain: 0.11, type: 'square', to: 160 });
      break;
    case 'anvil': {
      // CLANG: a thud and a ringing lump of iron
      const f = big ? 330 : 440;
      tone(a, big ? 70 : 85, t, 0.3, { gain: big ? 0.4 : 0.3, to: 40 });
      [1, 2.76, 5.4].forEach((m, i) => tone(a, f * m, t, (big ? 1.1 : 0.7) / (i + 1), { gain: 0.1 / (i + 1) }));
      noise(a, t, 0.05, 1400, 0.4);
      break;
    }
    case 'glove':
      noise(a, t, 0.12, 320, big ? 0.9 : 0.7);
      tone(a, big ? 140 : 170, t, 0.16, { gain: 0.3, to: 70 });
      if (big) {
        // ding ding!
        tone(a, 1480, t + 0.18, 0.7, { gain: 0.08 });
        tone(a, 1480, t + 0.42, 0.8, { gain: 0.08 });
      }
      break;
    case 'teeth':
      for (let k = 0; k < (big ? 3 : 2); k++) {
        tone(a, 210, t + k * 0.1, 0.08, { gain: 0.25, to: 90 });
        noise(a, t + k * 0.1, 0.09, 1300, 0.45);
      }
      if (big) tone(a, 320, t + 0.36, 0.2, { gain: 0.12, type: 'triangle', to: 150 });
      break;
    case 'cloud':
      // KRAK: a sharp crack, a fizz, and the thunder rolling off
      noise(a, t, 0.07, 5000, 0.7);
      tone(a, 2400, t, 0.25, { gain: 0.07, type: 'square', to: 150 });
      noise(a, t + 0.03, big ? 1.2 : 0.8, 90, big ? 0.8 : 0.55, 50);
      break;
  }
}

/** Plays a sound. `n` is the letter count for 'slide'. */
export function sound(kind: SoundKind, n = 0) {
  if (!soundOn()) return;
  const a = audio();
  if (!a) return;
  const t = a.c.currentTime + 0.005;
  switch (kind) {
    case 'ui':
      // a soft pop; switches pop up when turned on and down when turned off, Back pops lower
      if (n === 1) {
        tone(a, 660, t, 0.05, { gain: 0.06, attack: 0.003 });
        tone(a, 990, t + 0.045, 0.07, { gain: 0.06, attack: 0.003 });
      } else if (n === 2) {
        tone(a, 990, t, 0.05, { gain: 0.06, attack: 0.003 });
        tone(a, 660, t + 0.045, 0.07, { gain: 0.06, attack: 0.003 });
      } else if (n === 3) {
        tone(a, 640, t, 0.07, { gain: 0.07, to: 440, attack: 0.003 });
      } else {
        tone(a, 900, t, 0.06, { gain: 0.07, to: 620, attack: 0.003 });
      }
      break;
    case 'slide':
      tone(a, step(Math.max(0, n - 1)), t, 0.09, { gain: 0.09, type: 'triangle' });
      break;
    case 'good':
      tone(a, 784, t, 0.12, { gain: 0.12, type: 'triangle' });
      tone(a, 1175, t + 0.08, 0.18, { gain: 0.12, type: 'triangle' });
      break;
    case 'great':
      [784, 988, 1175, 1568].forEach((f, i) => tone(a, f, t + i * 0.07, 0.2, { gain: 0.11, type: 'triangle' }));
      break;
    case 'bad':
      // not a word: a soft, rounded "bwop" that eases in and fades away (no buzz)
      tone(a, 330, t, 0.13, { gain: 0.08, type: 'triangle', to: 300, attack: 0.018 });
      tone(a, 247, t + 0.08, 0.22, { gain: 0.08, type: 'triangle', to: 220, attack: 0.025 });
      break;
    case 'dup':
      tone(a, 520, t, 0.07, { gain: 0.08 });
      tone(a, 520, t + 0.11, 0.07, { gain: 0.08 });
      break;
    case 'roll':
      for (let i = 0; i < 7; i++) noise(a, t + i * 0.06 + Math.random() * 0.03, 0.04, 900 + Math.random() * 900, 0.25);
      noise(a, t + 0.5, 0.08, 500, 0.3);
      break;
    case 'warn30':
      // a calm two-note chime
      tone(a, 880, t, 0.35, { gain: 0.14 });
      tone(a, 660, t + 0.22, 0.45, { gain: 0.14 });
      break;
    case 'warn10':
      // three quick, sharper beeps: hurry!
      [0, 0.14, 0.28].forEach((d) => tone(a, 1245, t + d, 0.09, { gain: 0.1, type: 'square' }));
      break;
    case 'end': {
      // Time's up: a full stop, not a sad slide. A quick "ba-" on G, then a bright "DUM!" on
      // C (the cadence that ends a song), with a thump as the clock stops and a bell ringing out.
      [392, 494, 587].forEach((f) => tone(a, f, t, 0.12, { gain: 0.06, type: 'triangle' }));
      const d = t + 0.14;
      tone(a, 110, d, 0.2, { gain: 0.13, to: 75 });
      noise(a, d, 0.05, 700, 0.22);
      [523, 659, 784, 1047].forEach((f) => {
        tone(a, f, d, 1.1, { gain: 0.06, type: 'triangle' });
        tone(a, f, d, 0.4, { gain: 0.018, type: 'square' });
      });
      tone(a, 2093, d + 0.02, 1.4, { gain: 0.04 });
      break;
    }
    case 'nowup': {
      // the flaps flutter, each letter clicks into place (in time with the tiles in the
      // reveal: the first at 150ms, the rest min(75, 650/n) ms apart), then a scoreboard bell
      const letters = Math.max(1, n);
      const step = Math.min(0.075, 0.65 / letters);
      const end = 0.15 + (letters - 1) * step;
      for (let k = 0; k * 0.03 < end; k++) noise(a, t + k * 0.03, 0.012, 4200, 0.07);
      for (let i = 0; i < letters; i++) noise(a, t + 0.15 + i * step, 0.02, 2200, 0.3);
      tone(a, 1319, t + end + 0.1, 0.55, { gain: 0.1 });
      tone(a, 1760, t + end + 0.22, 0.7, { gain: 0.08 });
      break;
    }
    case 'bowl':
      // the ball rumbles down the lane... then the pins clatter
      noise(a, t, 0.36, 160, 0.4, 260);
      for (let i = 0; i < 6; i++) noise(a, t + 0.36 + i * 0.035 + Math.random() * 0.02, 0.06, 1800 + Math.random() * 1800, 0.35);
      tone(a, 220, t + 0.36, 0.12, { gain: 0.12, type: 'triangle', to: 140 });
      break;
    case 'bomb':
      // whistle down... BOOM
      tone(a, 1700, t, 0.36, { gain: 0.06, to: 420 });
      noise(a, t + 0.38, 0.5, 220, 0.6, 80);
      tone(a, 90, t + 0.38, 0.4, { gain: 0.25, to: 40 });
      break;
    case 'mallet':
      // boing... BONK
      tone(a, 260, t, 0.3, { gain: 0.12, to: 620 });
      tone(a, 120, t + 0.34, 0.14, { gain: 0.3, to: 60 });
      noise(a, t + 0.34, 0.05, 900, 0.3);
      break;
    case 'ufo':
      // a wobbly saucer, then ZAP
      for (let i = 0; i < 6; i++) tone(a, i % 2 ? 620 : 760, t + i * 0.06, 0.07, { gain: 0.06 });
      tone(a, 1400, t + 0.4, 0.22, { gain: 0.1, type: 'square', to: 180 });
      break;
    case 'gutter':
      // wah, wah, wah, waaah
      [392, 370, 349].forEach((f, i) => tone(a, f, t + i * 0.28, 0.26, { gain: 0.1, type: 'sawtooth', to: f * 0.97 }));
      tone(a, 330, t + 0.84, 0.7, { gain: 0.1, type: 'sawtooth', to: 300 });
      break;
    case 'standing':
      [659, 784, 988, 1319].forEach((f, i) => tone(a, f, t + i * 0.08, 0.22, { gain: 0.1, type: 'triangle' }));
      break;
    case 'lit':
      tone(a, step(n + 5), t, 0.12, { gain: 0.07, type: 'triangle' });
      break;
    case 'win':
      [523, 659, 784, 1047].forEach((f, i) => tone(a, f, t + i * 0.12, 0.35, { gain: 0.12, type: 'triangle' }));
      break;
  }
}

/**
 * Soft pops for taps on buttons, links, tabs and switches anywhere in the app, while sounds are
 * on. The board has its own notes, so taps there (and on anything marked data-nosound, like a
 * button whose own sound follows straight away) stay out of it.
 */
export function installUiSounds() {
  document.addEventListener(
    'click',
    (e) => {
      const el = (e.target as Element | null)?.closest?.('button, a[href], [role="switch"], [role="tab"], summary, select');
      if (!el || el.closest('.board, [data-nosound]') || (el as HTMLButtonElement).disabled) return;
      const variant =
        el.getAttribute('role') === 'switch'
          ? el.getAttribute('aria-checked') === 'true'
            ? 2
            : 1
          : el.getAttribute('aria-label') === 'Back'
            ? 3
            : 0;
      sound('ui', variant);
    },
    true,
  );
}
