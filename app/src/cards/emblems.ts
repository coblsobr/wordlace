// The emblems for player cards: each is a small picture in a 64×64 box, drawn from a few
// outlined shapes so they read at any size and on any background.

const K = '#1a1a26';
const W = '#ffffff';
const CR = '#f8ecd0';
const Y = '#ffc93c';
const O = '#ff8a3c';
const R = '#e2402f';
const P = '#f07fb2';
const PU = '#8b5cd6';
const B = '#3d7de0';
const LB = '#a5dbfa';
const T = '#2fb5a5';
const G = '#58b957';
const DG = '#2c7a3f';
const BR = '#a8683a';
const DB = '#6f4223';
const GY = '#aab3c2';
const DY = '#5b647a';
const SK = '#f3c79b';

/** A filled, outlined shape. */
const p = (d: string, fill: string, more = '') => `<path d="${d}" fill="${fill}" ${more}/>`;
/** The same without its outline (for details inside a shape). */
const f = (d: string, fill: string) => `<path d="${d}" fill="${fill}" stroke="none"/>`;
const c = (x: number, y: number, r: number, fill: string, more = '') => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" ${more}/>`;
const dot = (x: number, y: number, r: number, fill = K) => c(x, y, r, fill, 'stroke="none"');
const e = (x: number, y: number, rx: number, ry: number, fill: string, more = '') => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${fill}" ${more}/>`;
const r = (x: number, y: number, w: number, h: number, rx: number, fill: string, more = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${fill}" ${more}/>`;
/** A plain line. */
const l = (d: string, color = K, w = 2.6) => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${w}"/>`;
/** A thick line with an outline of its own. */
const tube = (d: string, color: string, w: number) => l(d, K, w + 5) + l(d, color, w);
const turn = (deg: number, s: string, x = 32, y = 32) => `<g transform="rotate(${deg} ${x} ${y})">${s}</g>`;
const flip = (s: string) => `<g transform="matrix(-1 0 0 1 64 0)">${s}</g>`;
const star = (x: number, y: number, r1: number, fill: string, n = 5, r2 = r1 * 0.45, more = '') => {
  let d = '';
  for (let i = 0; i < n * 2; i++) {
    const a = (Math.PI * i) / n - Math.PI / 2;
    const q = i % 2 ? r2 : r1;
    d += `${i ? 'L' : 'M'}${(x + q * Math.cos(a)).toFixed(1)} ${(y + q * Math.sin(a)).toFixed(1)}`;
  }
  return p(`${d}z`, fill, more);
};

export const EMBLEMS: Record<string, string> = {
  // everyone has these
  quill: p('M50 7C30 9 17 24 17 43l5 5C41 47 55 32 57 13c-2-3-4-5-7-6z', W) + l('M30 34l12-1M35 26l12-1', GY, 2) + l('M10 57C19 43 30 30 45 19'),
  book: p('M32 17C24 11 14 11 6 13v36c9-2 18-1 26 5 8-6 17-7 26-5V13c-8-2-18-2-26 4z', CR) + l('M32 17v36') + l('M13 23c5-1 9 0 13 2M13 31c5-1 9 0 13 2M13 39c5-1 9 0 13 2M51 23c-5-1-9 0-13 2M51 31c-5-1-9 0-13 2M51 39c-5-1-9 0-13 2', BR, 2),
  pencil: turn(45, r(25, 3, 14, 9, 3, P) + r(25, 11, 14, 6, 0, GY) + r(25, 17, 14, 28, 0, Y) + l('M32 17v28', O, 2) + p('M25 45h14l-7 15z', CR) + f('M29.5 54h5L32 60z', K)),

  // the board
  chest: p('M11 27l5-18h32l5 18z', DB) + c(21, 26, 6.5, Y) + c(34, 23, 6.5, Y) + c(45, 27, 6, Y) + star(29, 17, 6, LB, 4, 3) + r(8, 30, 48, 24, 4, BR) + r(8, 36, 48, 5, 0, Y) + r(27, 33, 10, 13, 3, Y) + dot(32, 39, 2),
  dragon: p('M17 23L6 19l5 10-8 4 8 6-5 9 12 1z', O) + p('M11 42c-1-15 10-26 23-27l-3-11 11 9 8-8 1 14c6 4 9 9 9 14l-15 5c-4 1-6 3-6 6l12 1c-3 8-11 12-20 12-11 0-19-6-20-15z', G) + p('M41 43l2 6 4-5M50 41l1 5 4-6', W) + c(41, 26, 5, Y) + l('M41 23v6', K, 2.6) + dot(55, 31, 1.7),
  mask: c(32, 35, 22, SK) + p('M9 30C10 14 20 6 32 6s22 8 23 24z', DY) + r(6, 24, 52, 8, 4, GY) + f('M10.500 33h43v9c-7 5-15 3-18-2h-7c-3 5-11 7-18 2z', K) + dot(23, 37, 4.2, W) + dot(43, 37, 4.2, W) + dot(25, 37, 2) + dot(45, 37, 2) + l('M26 50c5 2 11 1 14-4'),
  halo: c(32, 39, 20, Y) + l('M21 36c2-3 6-3 8 0M35 36c2-3 6-3 8 0') + l('M23 44c4 7 14 7 18 0') + dot(19, 43, 3, O) + dot(45, 43, 3, O) + `<ellipse cx="32" cy="11" rx="17" ry="5.500" fill="none" stroke="${K}" stroke-width="8"/><ellipse cx="32" cy="11" rx="17" ry="5.500" fill="none" stroke="#fff3b0" stroke-width="3.400"/>`,
  // big words
  crown: p('M8 47L5 19l14 12L32 9l13 22 14-12-3 28z', Y) + r(7, 45, 50, 10, 3, O) + c(32, 50, 3, R) + c(18, 50, 2.500, B) + c(46, 50, 2.500, B) + c(5, 18, 3.500, R) + c(32, 9, 3.500, R) + c(59, 18, 3.500, R),
  monocle: c(32, 32, 24, SK) + dot(21, 27, 2.800) + l('M15 19c3-3 7-3 10-1M38 14c4-2 8-1 11 2') + p('M32 41c-4-6-14-5-18 3 7 4 14 3 18-1 4 4 11 5 18 1-4-8-14-9-18-3z', DB) + c(43, 27, 8.500, LB) + dot(43, 27, 2.800) + c(43, 27, 8.500, 'none', `stroke="${Y}" stroke-width="2.200"`) + l('M50 33c4 6 4 14 2 22', Y, 2.200),
  mountain: p('M2 55L24 19l9 13 6-8 23 31z', DY) + p('M24 19l-8 13 5 3 4-3 4 4 4-4z', W) + p('M39 24l-6 8 7 2 4-2z', W) + l('M24 19V5') + p('M24 5l14 5-14 5z', R),
  // letter tricks
  slots: tube('M54 40V18', GY, 3) + c(54, 15, 5, R) + r(5, 9, 44, 47, 8, R) + r(10, 20, 34, 20, 3, W) + l('M14 25h6l-4 10M24 25h6l-4 10M34 25h6l-4 10', R, 3) + r(13, 45, 28, 6, 3, Y) + dot(15, 14.500, 2, Y) + dot(27, 14.500, 2, Y) + dot(39, 14.500, 2, Y),
  tproll: p('M43 17h14v38l-5-3-5 3-4-3z', W) + p('M7 16v31c0 5 8 9 19 9s19-4 19-9V16z', W) + e(26, 16, 19, 9, W) + e(26, 16, 7, 3.400, BR) + l('M11 36c4 3 9 4 15 4s11-1 15-4', GY, 2).replace('/>', ' stroke-dasharray="3 4"/>'),
  butterfly: [0, 1].map((i) => { const s = p('M31 32C25 9 5 6 4 20c0 9 7 14 15 14-8 1-12 7-9 14 5 9 19 6 21-12z', i ? PU : PU) + dot(14, 20, 4.500, P) + dot(18, 44, 3.500, Y); return i ? flip(s) : s; }).join('') + l('M32 20c-2-6-5-9-9-11M32 20c2-6 5-9 9-11') + tube('M32 22v28', DY, 2.500),
  egg: p('M18 12c9-7 18 0 25-1 12-1 18 9 14 18-3 7 3 12-3 20-7 9-15 3-23 6-10 4-22 1-24-10-1-7 3-10 3-16 0-7 2-13 8-17z', W) + c(33, 32, 12, Y) + l('M27 30c1-3 3-4 6-5', '#fff3b0', 3),
  dino: p('M3 52c3-13 11-19 23-19 8 0 12-5 12-13v-7c0-6 5-8 11-8s12 3 12 8-4 7-9 7h-3v8c0 11-4 17-9 20v10h-8v-7H22v7h-8v-7c-4 0-8 0-11 1z', T) + dot(49, 12, 2) + [[20, 41], [30, 41], [40, 33]].map(([x, y]) => dot(x, y, 2.500, '#8fe0d5')).join(''),
  tornado: r(5, 7, 54, 11, 5.500, GY) + r(10, 17, 45, 10, 5, DY) + r(17, 26, 34, 9, 4.500, GY) + r(24, 34, 22, 8, 4, DY) + r(27, 41, 14, 8, 4, GY) + r(27, 48, 9, 8, 4, DY),
  sprout: p('M8 56c4-10 14-13 24-13s20 3 24 13z', BR) + tube('M32 46V28', G, 3) + p('M32 30C31 16 20 9 6 10c0 13 11 22 26 20z', G) + p('M32 28c0-12 10-19 25-18 0 12-10 20-25 18z', '#7ed07a'),
  // word groups
  cat: p('M9 10l12 9c7-2 15-2 22 0l12-9v28c0 11-10 18-23 18S9 49 9 38z', O) + l('M32 20v7M26 21v4M38 21v4', '#c4591a', 2.600) + e(22, 34, 3.500, 4.500, W) + e(42, 34, 3.500, 4.500, W) + dot(22, 35, 2.400) + dot(42, 35, 2.400) + f('M29 41h6l-3 4z', K) + l('M32 44c-1 4-6 4-7 1M32 44c1 4 6 4 7 1M4 38l9 1M4 46l9-2M60 38l-9 1M60 46l-9-2', K, 2),
  castle: p('M32 14V3l11 4-11 4', R) + p('M22 57V16h4v4h4v-4h4v4h4v-4h4v41z', '#c3cad6') + p('M5 57V26h4v4h4v-4h4v4h5v27zM59 57V26h-4v4h-4v-4h-4v4h-5v27z', GY) + p('M26 57V44c0-8 12-8 12 0v13z', DB) + r(29, 26, 6, 8, 3, K) + r(11, 37, 4, 7, 2, K) + r(49, 37, 4, 7, 2, K),
  yinyang: c(32, 32, 26, W) + f('M32 6a26 26 0 0 1 0 52a13 13 0 0 1 0-26a13 13 0 0 0 0-26z', K) + dot(32, 19, 4) + dot(32, 45, 4, W),
  bubble: p('M12 6h40c5 0 8 3 8 8v22c0 5-3 8-8 8H32L18 58l1-14h-7c-5 0-8-3-8-8V14c0-5 3-8 8-8z', W) + l('M15 17l-2 16M22 17l-2 16M11 22h13M10 28h13', R, 3) + l('M32 16v10M32 33v0', B, 4.500) + star(47, 25, 8, PU, 8, 4),

  // the clock
  rocket: turn(42, p('M23 44h18l-4 18-5-6-5 6z', O) + p('M20 30L9 44v10l12-8zM44 30l11 14v10l-12-8z', R) + p('M32 2c10 8 14 18 13 30l-4 15H23l-4-15C18 20 22 10 32 2z', W) + p('M32 2c5 4 8 8 10 13H22c2-5 5-9 10-13z', R) + c(32, 26, 6, LB)),
  tortoise: p('M13 44h9v11h-9zM40 44h9v11h-9z', G) + p('M47 36c2-8 14-8 14 1s-8 9-14 8z', G) + p('M6 46C6 26 16 14 29 14s23 12 23 32z', DG) + p('M22 26h14l5 10-5 10H22l-5-10z', '#7cc46c') + l('M22 26l-5-8M36 26l5-8M41 36h9M17 36H8', K, 2.400) + dot(55, 35, 2) + r(3, 43, 50, 6, 3, '#7cc46c'),
  // totals
  parrot: p('M25 40l-9 22 10-3 8-13z', B) + p('M19 47C12 28 15 6 33 5c12 0 17 9 16 19-1 14-9 26-18 32-5-1-9-4-12-9z', R) + p('M22 44c-3-10 0-19 8-22 7 6 7 18-2 29-3-1-5-4-6-7z', G) + p('M47 13c10-1 14 7 10 17-3-5-7-6-11-6z', Y) + c(39, 16, 5.500, W) + dot(40, 16, 2.600),
  worm: p('M4 48h56v10H4z', R) + l('M9 53h46', W, 2.500) + tube('M12 41c0-14 13-14 13-3s14 11 14-4', G, 9) + c(42, 21, 14, G) + c(36, 20, 6, W) + c(49, 20, 6, W) + dot(37, 21, 2.500) + dot(48, 21, 2.500) + l('M37 29c3 3 8 3 10 0'),
  spade: p('M32 4C21 19 7 26 7 39c0 8 6 12 13 12 4 0 7-1 9-4l-5 13h16l-5-13c2 3 5 4 9 4 7 0 13-4 13-12C57 26 43 19 32 4z', '#3a3a52') + l('M16 38c1-5 5-9 9-12', GY, 3),
  brain: p('M31 11C27 4 16 5 14 13 6 14 3 22 7 28c-5 6-2 16 6 17 2 9 13 12 18 6 5 6 17 4 19-5 9-1 12-10 8-17 4-7 1-15-7-16-2-9-15-11-20-2z', P) + l('M31 12v40M14 13c0 5 3 7 7 7M7 28c4-2 9-1 11 2M13 45c0-5 4-7 8-6M51 13c0 5-4 7-8 7M58 29c-4-2-9-1-11 2M50 46c0-5-4-7-8-6M24 28c3-1 5 1 5 4M40 29c-3-1-5 1-5 4', '#b8457a', 2.600),

  // day by day
  coffee: p('M46 26h6c12 0 12 20-1 20h-7', W) + f('M47 31h5c5 0 5 10-1 10h-4z', K) + p('M7 23h40v18c0 9-7 15-16 15h-8C14 56 7 50 7 41z', W) + e(27, 23, 20, 6, DB) + r(7, 34, 40, 7, 0, R, 'stroke="none"') + l('M7 23v18M47 23v18') + l('M20 12c-3-4 3-5 0-9M32 12c-3-4 3-5 0-9', GY, 3.200),
  pumpkin: tube('M32 14c0-5 2-8 6-9', DG, 4) + e(15, 36, 12, 19, O) + e(49, 36, 12, 19, O) + e(32, 36, 15, 21, '#ffa056') + f('M17 27l10 6H16zM47 27l-10 6h11z', K) + f('M14 42l6 3 4-3 5 4 3-3 3 3 5-4 4 3 6-3c-4 12-32 12-36 0z', K),
  blackcat: p('M9 8l12 10c7-2 15-2 22 0L55 8v29c0 12-10 20-23 20S9 49 9 37z', '#33334a') + e(22, 32, 6, 7, Y) + e(42, 32, 6, 7, Y) + l('M22 27v10M42 27v10', K, 3) + f('M29 41h6l-3 4z', P) + l('M32 45v3M4 40l10 1M4 48l10-3M60 40l-10 1M60 48l-10-3', GY, 2),

  // friends and matches
  unicorn: p('M40 16L52 2l-4 19z', Y) + p('M30 9c-14 0-22 12-22 26 0 10 2 17 5 23h28c0-6-2-9-1-13 6 3 13 2 17-3 3-4 1-8-2-11-6-6-7-20-25-22z', W) + p('M34 11C20 4 6 14 6 30c0 12 4 22 9 28 2-6 2-11 0-16 5 0 7-4 5-10 6 0 8-5 6-10 5 0 8-5 8-11z', P) + l('M12 26c0 8 1 14 3 20', PU, 3.400) + dot(42, 27, 3) + dot(53, 38, 1.700),
  trophy: `<path d="M14 13H5c0 13 5 18 14 19M50 13h9c0 13-5 18-14 19" fill="none" stroke="${K}" stroke-width="9"/><path d="M14 13H5c0 13 5 18 14 19M50 13h9c0 13-5 18-14 19" fill="none" stroke="${Y}" stroke-width="4"/>` + p('M26 38h12v10H26z', O) + p('M13 6h38c0 20-5 35-19 35S13 26 13 6z', Y) + r(17, 47, 30, 11, 3, DB) + star(32, 21, 8, W, 5, 3.600, 'stroke="none"'),
  ninja: p('M50 23l12-7-2 9 3 7-13-3z', R) + c(30, 33, 24, '#33334a') + p('M8 26h44v13H8z', SK) + p('M7 18c14-4 32-4 46 0v8H7z', R) + l('M15 28l8 3M45 28l-8 3', K, 3) + dot(21, 34, 3) + dot(39, 34, 3),
  phoenix: p('M32 40l-9 21 9-7 9 7z', R) + p('M29 22C22 12 10 14 2 4c0 23 8 39 28 40h4C54 43 62 27 62 4c-8 10-20 8-27 18z', O) + f('M30 28C22 23 15 22 9 16c3 14 9 22 21 24h4c12-2 18-10 21-24-6 6-13 7-21 12z', Y) + p('M32 7c5 0 7 4 6 9-1 9 3 12 3 20 0 7-4 11-9 11s-9-4-9-11c0-8 4-11 3-20-1-5 1-9 6-9z', R) + p('M30 14l2 7 2-7z', Y, 'stroke-width="1.600"') + dot(29.500, 13, 1.500) + dot(34.500, 13, 1.500),

  // odds and ends
  clown: c(10, 27, 9, R) + c(54, 27, 9, R) + c(13, 16, 8, O) + c(51, 16, 8, O) + c(32, 34, 22, W) + p('M32 2l9 14H23z', B) + dot(23, 29, 3) + dot(41, 29, 3) + l('M23 21v4M41 21v4', B, 3) + p('M17 40c5 16 25 16 30 0-8 5-22 5-30 0z', R) + c(32, 35, 6, R),
  tumbleweed: c(31, 31, 23, '#c99a5b') + l('M14 22c12-12 30-6 32 6s-16 20-26 12 0-22 12-18 8 18-2 18M12 38c8 12 26 14 36 2M20 13c14 2 26 14 28 28M12 30c6-10 22-16 34-8', DB, 2.200) + l('M3 58h26M37 58h9M52 58h8', '#c99a5b', 3),
  alien: p('M32 4C15 4 7 15 7 27c0 15 14 32 25 32s25-17 25-32C57 15 49 4 32 4z', G) + p('M13 25c8-2 14 4 14 13-9 1-14-4-14-13zM51 25c-8-2-14 4-14 13 9 1 14-4 14-13z', K) + dot(19, 30, 2.200, W) + dot(43, 30, 2.200, W) + l('M28 48c3 2 5 2 8 0'),
  hoarder: p('M2 58c4-14 14-22 30-22s26 8 30 22z', Y) + [[14, 52], [27, 45], [40, 47], [51, 54], [33, 55], [21, 57]].map(([x, y]) => c(x, y, 5.500, '#ffdf7a')).join('') + p('M14 36L11 14l10 8L32 6l11 16 10-8-3 22c-12-5-24-5-36 0z', Y) + p('M13.500 30.500l.6 6c12-5 24-5 35.800 0l.6-6c-12-4-25-4-37 0z', R) + star(32, 24, 5, LB, 4, 2.600) + star(8, 44, 5, W, 4, 1.600) + star(57, 40, 5, W, 4, 1.600),
};

/** An emblem as a complete SVG (as text). */
export function emblemSvg(id: string): string | null {
  const art = EMBLEMS[id];
  if (!art) return null;
  return `<svg viewBox="0 0 64 64" aria-hidden="true"><g stroke="${K}" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round">${art}</g></svg>`;
}
