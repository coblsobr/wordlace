// The app's look. Each theme changes colours, fonts and shapes only (themes.css);
// nothing moves. The choice is saved on this phone.

export interface ThemeInfo {
  id: string;
  name: string;
  note: string;
  /** For the picker's preview: page colour, text colour, accent colour, and the title font. */
  bg: string;
  fg: string;
  accent: string;
  font: string;
}

export const THEMES: ThemeInfo[] = [
  { id: 'tabletop', name: 'Original', note: 'Felt table and wooden tiles', bg: '#1d4943', fg: '#f7ecd6', accent: '#d8452a', font: "'Fraunces Variable', serif" },
  { id: 'groovy', name: 'Groovy', note: '70s game show', bg: '#f4e4c1', fg: '#4a2c17', accent: '#d9622b', font: "'Shrikhand', serif" },
  { id: 'arcade', name: 'Arcade', note: 'Neon and pixels', bg: '#0c0a1d', fg: '#ff4fb8', accent: '#3ef0f0', font: "'Silkscreen', monospace" },
  { id: 'diner', name: 'Diner', note: '50s cherry and chrome', bg: '#a9dfcf', fg: '#a50d26', accent: '#f4c430', font: "'Lobster', cursive" },
  { id: 'retropc', name: 'Retro PC', note: '90s desktop', bg: '#008080', fg: '#ffffff', accent: '#c0c0c0', font: "'Pixelify Sans Variable', sans-serif" },
  { id: 'western', name: 'Wild West', note: 'Sundown on the frontier', bg: '#9c3b3a', fg: '#ffd77a', accent: '#1f9e8f', font: "'Rye', serif" },
  { id: 'synthwave', name: 'Synthwave', note: '80s neon sunset', bg: '#1b0b33', fg: '#ff6ec7', accent: '#ffd23f', font: "'Audiowide', sans-serif" },
  { id: 'comic', name: 'Comic Book', note: 'POW! Halftones and ink', bg: '#ffd92e', fg: '#111111', accent: '#e8222b', font: "'Bangers', sans-serif" },
  { id: 'pocket', name: 'Pocket', note: '1989 handheld LCD', bg: '#9bbc0f', fg: '#0f380f', accent: '#9c1f55', font: "'Press Start 2P', monospace" },
  { id: 'terminal', name: 'Terminal', note: 'Green-screen computer', bg: '#030a04', fg: '#3dff7a', accent: '#ffb000', font: "'VT323', monospace" },
  { id: 'circus', name: 'Big Top', note: 'Circus tent and marquee', bg: '#8f1520', fg: '#ffd166', accent: '#1f5aa6', font: "'Sancreek', serif" },
  { id: 'deco', name: 'Deco', note: '1920s black and gold', bg: '#0c0c0e', fg: '#e2c15a', accent: '#1f7a5c', font: "'Limelight', serif" },
  { id: 'silent', name: 'Silent Film', note: 'Black-and-white picture show', bg: '#141414', fg: '#f6f4ee', accent: '#c9a46a', font: "'Playfair Display Variable', serif" },
  { id: 'atomic', name: 'Atomic', note: '60s space age', bg: '#f4ecd8', fg: '#3d2a1e', accent: '#2bb3b1', font: "'Righteous', sans-serif" },
  { id: 'pirate', name: 'Treasure Map', note: 'X marks the spot', bg: '#0f3b57', fg: '#f2d48a', accent: '#8e1b14', font: "'Pirata One', serif" },
  { id: 'manuscript', name: 'Manuscript', note: 'Illuminated pages', bg: '#f3e9d2', fg: '#8e1b1b', accent: '#1f3b7a', font: "'UnifrakturMaguntia', serif" },
  { id: 'steampunk', name: 'Steampunk', note: 'Brass, gears and leather', bg: '#241811', fg: '#e3b65f', accent: '#d9824a', font: "'Cinzel Variable', serif" },
  { id: 'blocks', name: 'Toy Blocks', note: 'Wooden alphabet blocks', bg: '#cfe8f7', fg: '#1d3557', accent: '#e63946', font: "'Fredoka Variable', sans-serif" },
  { id: 'scrapbook', name: 'Scrapbook', note: 'Tape, polaroids and cutouts', bg: '#c9a27a', fg: '#2d211a', accent: '#ef6f6c', font: "'Permanent Marker', cursive" },
  { id: 'memphis', name: 'Memphis', note: '80s squiggles and zigzags', bg: '#fffdf8', fg: '#111111', accent: '#ff5fa2', font: "'Bungee', sans-serif" },
  { id: 'haunted', name: 'Haunted', note: 'Midnight creature feature', bg: '#160b1f', fg: '#9be564', accent: '#f2711c', font: "'Creepster', fantasy" },
  { id: 'tiki', name: 'Tiki', note: 'Bamboo and hibiscus', bg: '#0e3b36', fg: '#f4b41a', accent: '#e8456b', font: "'Kavoon', serif" },
  { id: 'airmail', name: 'Airmail', note: 'Letters and postage stamps', bg: '#f1e8d3', fg: '#1d3f7a', accent: '#c8102e', font: "'Special Elite', monospace" },
  { id: 'chalk', name: 'Chalkboard', note: 'Chalk on a slate', bg: '#24342d', fg: '#f1efe6', accent: '#f3d36b', font: "'Cabin Sketch', cursive" },
  { id: 'garden', name: 'Garden', note: 'Sage, cream and terracotta', bg: '#e3e8da', fg: '#1f3a2b', accent: '#c8643b', font: "'Young Serif', Georgia, serif" },
];

/** index.html's first script repeats this default and the list of ids, to apply the theme before anything is drawn. */
export const DEFAULT_THEME = 'tabletop';
const KEY = 'wl.theme';

export function currentTheme(): string {
  let id: string | null = null;
  try {
    id = localStorage.getItem(KEY);
  } catch {
    // storage blocked: use the default
  }
  return THEMES.some((t) => t.id === id) ? id! : DEFAULT_THEME;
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
