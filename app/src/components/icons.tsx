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

/** The Wordhoard mark: a "W" tile with a cord threaded through it (wood and red in the original theme). */
export function Logo({ size = 32 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden className="logo">
      <defs>
        <linearGradient id="logo-face" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fbefd6" />
          <stop offset="1" stopColor="#ecd2a2" />
        </linearGradient>
      </defs>
      {/* Colours come from the theme (see themes.css); these are the original's. */}
      <rect x="6" y="10" width="52" height="50" rx="11" style={{ fill: 'var(--logo-edge, #9a6633)' }} />
      <rect x="6" y="4" width="52" height="50" rx="11" style={{ fill: 'var(--logo-face, url(#logo-face))', stroke: 'var(--logo-edge, none)', strokeWidth: 2 }} />
      <rect x="7.5" y="5.5" width="49" height="2" rx="1" style={{ fill: 'var(--logo-hi, #fff)' }} opacity=".55" />
      <text x="32" y="43" textAnchor="middle" fontWeight={900} fontSize="36" style={{ fill: 'var(--logo-letter, #4a2e14)', fontFamily: 'var(--display)', fontVariationSettings: 'var(--display-feel)' }}>W</text>
      <path d="M1 50 C 14 46, 18 20, 32 22 S 52 12, 63 6" fill="none" strokeWidth="5.5" strokeLinecap="round" opacity=".35" style={{ stroke: 'var(--logo-cord-shadow, #7a2412)' }} />
      <path d="M1 49 C 14 45, 18 19, 32 21 S 52 11, 63 5" fill="none" strokeWidth="4" strokeLinecap="round" style={{ stroke: 'var(--logo-cord, #d8452a)' }} />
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
