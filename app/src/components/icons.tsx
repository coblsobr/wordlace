const PATHS: Record<string, string> = {
  today: 'M7 3v3M17 3v3M4 9h16M5 5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1Zm4 9 2 2 4-4',
  groups: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Zm-6 9c0-3.3 2.7-6 6-6s6 2.7 6 6M16 4.2a3.5 3.5 0 0 1 0 6.6M18 14.3c1.8.9 3 2.8 3 5.7',
  trophy: 'M8 4h8v5a4 4 0 0 1-8 0V4Zm0 2H5a3 3 0 0 0 3 4m8-4h3a3 3 0 0 1-3 4m-4 3v4m-4 3h8m-6-3h4',
  friends: 'M10 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Zm-6 9c0-3.3 2.7-6 6-6 1.4 0 2.7.5 3.7 1.3M19 14v6m-3-3h6',
  me: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-7 8c0-3.9 3.1-7 7-7s7 3.1 7 7',
  back: 'M15 5l-7 7 7 7',
  chevron: 'M9 5l7 7-7 7',
  rotate: 'M20 12a8 8 0 1 1-2.3-5.6M20 4v4h-4',
  share: 'M12 15V3m0 0L8 7m4-4 4 4M5 12v7a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-7',
  copy: 'M9 9h10v11H9zM5 15V4h10',
  plus: 'M12 5v14M5 12h14',
  close: 'M6 6l12 12M18 6 6 18',
  check: 'M5 12.5 10 17l9-10',
  lock: 'M7 11V8a5 5 0 0 1 10 0v3M6 11h12a1 1 0 0 1 1 1v8a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1v-8a1 1 0 0 1 1-1Z',
  card: 'M4 5h16a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1ZM7 9h4v5H7zM14 10h4M14 14h3',
  clock: 'M12 7v5l3 2M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Z',
  flame: 'M12 21c-3.9 0-7-2.8-7-6.6 0-3.6 2.6-5.4 4-8.4.6 1.9 1.6 3 2.8 3.5C12 6.6 13.5 4.3 15.5 3c-.3 2.6.6 4.4 2 6 1 1.2 1.5 2.9 1.5 4.5 0 4.3-3.1 7.5-7 7.5Z',
  history: 'M3 12a9 9 0 1 0 3-6.7M3 4v5h5M12 8v4l3 2',
  play: 'M8 5v14l11-7z',
  replay: 'M4 12a8 8 0 1 0 2.3-5.6M4 4v4h4',
  skip: 'M5 5l8 7-8 7zM14 5l6 7-6 7',
  settings: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm7.4-3a7.4 7.4 0 0 0-.1-1.3l2-1.5-2-3.4-2.3.9a7.5 7.5 0 0 0-2.2-1.3L14.5 3h-5l-.4 2.4A7.5 7.5 0 0 0 7 6.7l-2.3-.9-2 3.4 2 1.5a7.4 7.4 0 0 0 0 2.6l-2 1.5 2 3.4 2.3-.9a7.5 7.5 0 0 0 2.2 1.3l.4 2.4h5l.4-2.4a7.5 7.5 0 0 0 2.2-1.3l2.3.9 2-3.4-2-1.5c.1-.4.1-.9.1-1.3Z',
  logout: 'M15 4h3a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1h-3M10 16l4-4-4-4M14 12H4',
  sound: 'M4 9h4l5-4v14l-5-4H4zM16.5 9a4 4 0 0 1 0 6M19 6.5a8 8 0 0 1 0 11',
  phone: 'M8 3h8a1.5 1.5 0 0 1 1.5 1.5v15A1.5 1.5 0 0 1 16 21H8a1.5 1.5 0 0 1-1.5-1.5v-15A1.5 1.5 0 0 1 8 3Zm3 15h2',
  palette: 'M12 3a9 9 0 1 0 0 18c1.1 0 1.7-.8 1.7-1.7 0-.5-.2-.9-.5-1.2-.3-.3-.5-.7-.5-1.2 0-.9.8-1.7 1.7-1.7H16a5 5 0 0 0 5-5c0-4-4-7.2-9-7.2ZM7.5 11.5h.01M10 7.5h.01M14.5 7.5h.01M17 11h.01',
  dice: 'M6 4h12a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2ZM8.5 8.5h.01M15.5 8.5h.01M12 12h.01M8.5 15.5h.01M15.5 15.5h.01',
};

export function Icon({ name, size = 22, className = '' }: { name: keyof typeof PATHS | string; size?: number; className?: string }) {
  const filled = name === 'play' || name === 'skip' || name === 'flame';
  return (
    <svg
      className={`icon ${className}`}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={filled ? 'currentColor' : 'none'}
      stroke={filled ? 'none' : 'currentColor'}
      strokeWidth={2.3}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d={PATHS[name] ?? ''} />
    </svg>
  );
}

/** The logo's four tiles: W O / R D. scripts/make-icons.mjs draws the app icon from this same list. */
const LOGO_TILES = [
  { x: 1.5, y: 0.7, face: '#ff5a47', edge: '#a82a1c', ink: '#fff6e2', d: 'M12.2 22.2Q11.2 22.2 10.9 22.1Q10.6 22 10.5 21.6L6.1 9.5Q6.1 9.2 7.6 8.7Q9 8.2 10.4 8.2Q12.3 8.2 12.4 9.3L13.1 15.6H13.3L13.9 9.3Q14 8.2 16.6 8.2Q17.6 8.2 17.9 8.4Q18.2 8.7 18.3 9.1L18.9 15.6H19.2L19.7 9.3Q19.8 8.8 21.1 8.5Q22.4 8.2 23.7 8.2Q24.9 8.2 25.4 8.5Q25.9 8.9 25.9 9.3L21.6 21.6Q21.4 22.2 18.7 22.2Q17.9 22.2 17.6 22.1Q17.3 22 17.2 21.6L16.2 18.2H16L14.9 21.6Q14.7 22.2 12.2 22.2Z' },
  { x: 33.5, y: 0.7, face: '#ffc531', edge: '#b57c05', ink: '#13152b', d: 'M48 23.3Q46.2 23.3 44.8 23Q43.5 22.6 42.4 21.7Q40.1 20 40.1 15Q40.1 12.9 40.7 11.3Q41.4 9.8 42.5 8.9Q44.6 7.1 48 7.1Q49.8 7.1 51.1 7.4Q52.4 7.7 53.5 8.5Q55.9 10.2 55.9 15Q55.9 19.3 53.7 21.3Q51.6 23.3 48 23.3ZM47.3 19.5Q47.5 19.8 48 19.8Q48.5 19.8 48.7 19.5Q49 19.2 49.2 18.1Q49.4 17.1 49.4 15.2Q49.4 13.3 49.2 12.2Q49 11.2 48.7 10.9Q48.5 10.6 48 10.6Q47.5 10.6 47.3 10.9Q47 11.2 46.8 12.2Q46.6 13.3 46.6 15.2Q46.6 17.1 46.8 18.1Q47 19.2 47.3 19.5Z' },
  { x: 1.5, y: 32.7, face: '#23b9a6', edge: '#0f7466', ink: '#fff6e2', d: 'M14.8 54.7Q14.8 55 13.4 55.1Q12.1 55.3 10.7 55.3Q9.3 55.3 8.9 55.2Q8.5 55 8.5 54.7V40.2Q8.5 39.6 10 39.3Q11.4 39.1 13.7 39.1Q16 39.1 16.6 39.1Q17.3 39.1 18.2 39.2Q19.1 39.2 19.6 39.4Q20.2 39.6 20.8 39.8Q21.4 40 21.8 40.4Q22.2 40.8 22.5 41.4Q23.1 42.4 23.1 44.1Q23.1 45.9 22.5 47.2Q21.9 48.4 20.9 49Q23.5 53.1 23.5 54.2Q23.5 55.3 19.1 55.3Q17.8 55.3 17.3 55.2Q16.8 55.1 16.7 54.7L15.2 50.1L14.8 50ZM14.8 46.6H15.4Q16.7 46.6 16.7 44.5Q16.7 43.5 16.3 43.1Q16 42.6 15.5 42.6H14.8Z' },
  { x: 33.5, y: 32.7, face: '#fff0d0', edge: '#c2a26a', ink: '#13152b', d: 'M47.7 55.3H42.3Q41.2 55.3 40.8 55.2Q40.4 55 40.4 54.6V40.2Q40.4 39.6 40.9 39.3Q41.4 39.1 42.7 39.1H47.8Q52.2 39.1 53.9 40.8Q55.6 42.5 55.6 47.1Q55.6 51.6 53.8 53.5Q52.1 55.3 47.7 55.3ZM47.6 42.5Q47 42.5 46.8 42.6V51.8L47.7 51.9Q48.4 51.9 48.7 50.8Q49.1 49.7 49.1 47Q49.1 44.3 48.7 43.4Q48.4 42.5 47.6 42.5Z' },
];

/** The game's mark. The original look has its own four colours; other themes recolour it (--logo-* in themes.css). */
export function Logo({ size = 32 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden className="logo">
      {LOGO_TILES.map((t, i) => {
        // One tile, the O, takes the theme's accent.
        const accent = i === 1;
        return (
          <g key={i}>
            <rect x={t.x} y={t.y + 2.6} width="29" height="29" rx="6.2" style={{ fill: `var(--logo-edge, ${t.edge})` }} />
            <rect x={t.x} y={t.y} width="29" height="29" rx="6.2" style={{ fill: `var(${accent ? '--logo-cord' : '--logo-face'}, ${t.face})`, stroke: 'var(--logo-edge, none)', strokeWidth: 1.6 }} />
            <path d={t.d} style={{ fill: accent ? `var(--logo-accent-ink, var(--logo-face, ${t.ink}))` : `var(--logo-letter, ${t.ink})` }} />
          </g>
        );
      })}
    </svg>
  );
}

/** A word spelled out in small wooden tiles (for titles). Spaces start a new row; `accent` is the index of the gold tile. */
export function TileWord({ word, accent, className = '' }: { word: string; accent?: number; className?: string }) {
  let n = 0;
  return (
    <span className={`tile-word ${className}`} aria-label={word.replace(/ /g, '')}>
      {word.split(' ').map((row, r) => (
        <span key={r} className="tile-word-row" aria-hidden>
          {row.split('').map((ch) => {
            const i = n++;
            return (
              <span
                key={i}
                className={`tile-word-tile${i === accent ? ' accent' : ''}`}
                style={{ transform: `rotate(${((i * 37) % 7) - 3}deg)`, animationDelay: `${0.05 + i * 0.07}s` }}
              >
                {ch}
              </span>
            );
          })}
        </span>
      ))}
    </span>
  );
}
