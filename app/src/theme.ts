// The app's look. Each theme changes colours, fonts and shapes only (themes.css);
// nothing moves. The choice is saved on this phone. Every theme but the default is unlocked by an
// achievement (server/src/achievements.ts); this phone remembers which ones it can use.

export interface ThemeInfo {
  id: string;
  name: string;
  note: string;
  /** For the picker's preview: typical page colour, text colour, accent colour, and the title font. */
  bg: string;
  fg: string;
  accent: string;
  font: string;
}

// Lightest page first, darkest last: ordered by each theme's typical page colour (bg), measured
// from its rendered background, textures and gradients included.
export const THEMES: ThemeInfo[] = [
  { id: 'manuscript', name: 'Manuscript', note: 'Illuminated pages', bg: '#f0e5cd', fg: '#8e1b1b', accent: '#1f3b7a', font: "'EB Garamond Variable', serif" },
  { id: 'groovy', name: 'Groovy', note: '70s game show', bg: '#f4e4c1', fg: '#4a2c17', accent: '#d9622b', font: "'Shrikhand', serif" },
  { id: 'airmail', name: 'Airmail', note: 'Letters and postage stamps', bg: '#ede3ce', fg: '#1d3f7a', accent: '#c8102e', font: "'Special Elite', monospace" },
  { id: 'comic', name: 'Comic Book', note: 'POW! Halftones and ink', bg: '#ffd92e', fg: '#111111', accent: '#e8222b', font: "'Bangers', sans-serif" },
  { id: 'diner', name: 'Diner', note: '50s cherry and chrome', bg: '#a9dfcf', fg: '#a50d26', accent: '#f4c430', font: "'Lobster', cursive" },
  { id: 'pocket', name: 'Pocket', note: '1989 handheld LCD', bg: '#9bbc0f', fg: '#0f380f', accent: '#9c1f55', font: "'Press Start 2P', monospace" },
  { id: 'scrapbook', name: 'Scrapbook', note: 'Tape, polaroids and cutouts', bg: '#c39d75', fg: '#2d211a', accent: '#ef6f6c', font: "'Permanent Marker', cursive" },
  { id: 'retropc', name: 'Retro PC', note: '90s desktop', bg: '#008080', fg: '#ffffff', accent: '#c0c0c0', font: "'Pixelify Sans Variable', sans-serif" },
  { id: 'circus', name: 'Big Top', note: 'Circus tent and marquee', bg: '#921a23', fg: '#ffd166', accent: '#1f5aa6', font: "'Sancreek', serif" },
  { id: 'western', name: 'Wild West', note: 'Sundown on the frontier', bg: '#77363e', fg: '#ffd77a', accent: '#1f9e8f', font: "'Rye', serif" },
  { id: 'tabletop', name: 'Original', note: 'Felt table and wooden tiles', bg: '#1a403b', fg: '#f7ecd6', accent: '#d8452a', font: "'Fraunces Variable', serif" },
  { id: 'chalk', name: 'Chalkboard', note: 'Chalk on a slate', bg: '#2c3b34', fg: '#f1efe6', accent: '#f3d36b', font: "'Cabin Sketch', cursive" },
  { id: 'tiki', name: 'Tiki', note: 'Bamboo and hibiscus', bg: '#12372f', fg: '#f4b41a', accent: '#e8456b', font: "'Kavoon', serif" },
  { id: 'steampunk', name: 'Steampunk', note: 'Brass, gears and leather', bg: '#3a2a1e', fg: '#e3b65f', accent: '#d9824a', font: "'Cinzel Variable', serif" },
  { id: 'synthwave', name: 'Synthwave', note: '80s neon sunset', bg: '#1b0b33', fg: '#ff6ec7', accent: '#ffd23f', font: "'Audiowide', sans-serif" },
  { id: 'silent', name: 'Silent Film', note: 'Black-and-white picture show', bg: '#131313', fg: '#f6f4ee', accent: '#c9a46a', font: "'Playfair Display Variable', serif" },
  { id: 'haunted', name: 'Haunted', note: 'Midnight creature feature', bg: '#1a0d26', fg: '#9be564', accent: '#f2711c', font: "'Creepster', fantasy" },
  { id: 'arcade', name: 'Arcade', note: 'Neon and pixels', bg: '#0c0a1d', fg: '#ff4fb8', accent: '#3ef0f0', font: "'Silkscreen', monospace" },
  { id: 'deco', name: 'Deco', note: '1920s black and gold', bg: '#0c0c0e', fg: '#e2c15a', accent: '#1f7a5c', font: "'Limelight', serif" },
  { id: 'terminal', name: 'Terminal', note: 'Green-screen computer', bg: '#030d06', fg: '#3dff7a', accent: '#ffb000', font: "'VT323', monospace" },
];

/** index.html's first script repeats this default and the list of ids, to apply the theme before anything is drawn. */
export const DEFAULT_THEME = 'tabletop';
const KEY = 'wl.theme';
/** Themes this phone last heard were unlocked, for when it's offline. */
const UNLOCKED = 'wl.themes.unlocked';
/** The theme that was on when themes started needing to be unlocked: it stays theirs. */
const KEPT = 'wl.theme.kept';

export function currentTheme(): string {
  let id: string | null = null;
  try {
    id = localStorage.getItem(KEY);
  } catch {
    // storage blocked: use the default
  }
  return THEMES.some((t) => t.id === id) ? id! : DEFAULT_THEME;
}

/** At startup: puts the saved theme on. */
export function startTheme() {
  const id = currentTheme();
  applyTheme(id);
  try {
    if (localStorage.getItem(KEPT) === null) localStorage.setItem(KEPT, id);
  } catch {
    // storage blocked: only the default is free
  }
}

/** Why a theme can be used: everyone has it, an achievement unlocked it, or it was already on. */
export type ThemeWhy = 'free' | 'earned' | 'kept';

/** The themes this player can use and why, as far as this phone knows. */
export function myThemes(): Map<string, ThemeWhy> {
  const mine = new Map<string, ThemeWhy>([[currentTheme(), 'kept']]);
  try {
    const kept = localStorage.getItem(KEPT);
    if (kept) mine.set(kept, 'kept');
    const saved = JSON.parse(localStorage.getItem(UNLOCKED) ?? '[]');
    if (Array.isArray(saved)) for (const id of saved) mine.set(String(id), 'earned');
  } catch {
    // just the ones above
  }
  return mine.set(DEFAULT_THEME, 'free');
}

/** After resetting achievements: back to the original look, with every other theme locked. */
export function resetThemes() {
  try {
    localStorage.removeItem(UNLOCKED);
    localStorage.setItem(KEPT, DEFAULT_THEME);
  } catch {
    // storage blocked: nothing was saved
  }
  applyTheme(DEFAULT_THEME);
}

export function rememberThemes(unlocked: string[]) {
  try {
    localStorage.setItem(UNLOCKED, JSON.stringify(unlocked));
  } catch {
    // asked for again next time
  }
}

export function applyTheme(id: string) {
  const theme = THEMES.find((t) => t.id === id) ?? THEMES.find((t) => t.id === DEFAULT_THEME)!;
  const root = document.documentElement;
  root.dataset.theme = theme.id;
  // Every theme but the original shares the "flat" layer in themes.css.
  if (theme.id === 'tabletop') delete root.dataset.flat;
  else root.dataset.flat = '';
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme.bg);
  try {
    localStorage.setItem(KEY, theme.id);
  } catch {
    // not saved, still applied
  }
}
