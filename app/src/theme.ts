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
  { id: 'gazette', name: 'Gazette', note: 'Newspaper puzzle page', bg: '#f3efe6', fg: '#171512', accent: '#c8321d', font: "'Newsreader Variable', Georgia, serif" },
  { id: 'arcade', name: 'Arcade', note: 'Neon and pixels', bg: '#0c0a1d', fg: '#ff4fb8', accent: '#3ef0f0', font: "'Silkscreen', monospace" },
  { id: 'chalk', name: 'Chalkboard', note: 'Chalk on a slate', bg: '#24342d', fg: '#f1efe6', accent: '#f3d36b', font: "'Cabin Sketch', cursive" },
  { id: 'groovy', name: 'Groovy', note: '70s game show', bg: '#f4e4c1', fg: '#4a2c17', accent: '#d9622b', font: "'Shrikhand', serif" },
  { id: 'garden', name: 'Garden', note: 'Sage, cream and terracotta', bg: '#e3e8da', fg: '#1f3a2b', accent: '#c8643b', font: "'Young Serif', Georgia, serif" },
  { id: 'tabletop', name: 'Original', note: 'Felt table and wooden tiles', bg: '#1d4943', fg: '#f7ecd6', accent: '#f2b133', font: "'Fraunces Variable', serif" },
];

/** Also written into index.html's first script, which applies the theme before anything is drawn. */
export const DEFAULT_THEME = 'gazette';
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
