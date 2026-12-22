// The backgrounds for player cards, as CSS `background` values made of gradients and small
// repeating drawings. `move` names an animation (see cards.css).

export interface CardStyle {
  name: string;
  bg: string;
  move?: 'shine' | 'holo' | 'lava' | 'aurora' | 'drift' | 'chase';
}

/** A drawing used as one layer: `size` is how big it is on the card, `rest` its position and repeat. */
const art = (w: number, h: number, body: string, rest = `0 0/${w}px ${h}px`) =>
  `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" preserveAspectRatio="xMidYMid slice">${body}</svg>`)}") ${rest}`;
/** A drawing of the whole card (340×92), stretched to cover it. */
const scene = (body: string) => art(340, 92, body, 'center/cover no-repeat');

/** Pseudo-random numbers that are the same every time, for scattering things. */
const scatter = (n: number, seed: number, fn: (rnd: () => number, i: number) => string) => {
  let a = seed;
  const rnd = () => {
    a = (a * 16807) % 2147483647;
    return a / 2147483647;
  };
  return Array.from({ length: n }, (_, i) => fn(rnd, i)).join('');
};
const n1 = (v: number) => v.toFixed(1);

const sheen = 'linear-gradient(180deg,rgba(255,255,255,.22),rgba(255,255,255,0) 45%,rgba(0,0,0,.22))';
const shineBand = 'linear-gradient(105deg,transparent 42%,rgba(255,255,255,.75) 50%,transparent 58%) 0 0/300% 100%';
const coin = (x: number, y: number, r = 13) =>
  `<g stroke="#8a5a0c" stroke-width="1.6"><circle cx="${x}" cy="${y}" r="${r}" fill="#f7c638"/><circle cx="${x}" cy="${y}" r="${r * 0.68}" fill="#ffdf73"/></g><path d="M${x - r * 0.25} ${y - r * 0.35}h${r * 0.5}M${x} ${y - r * 0.35}v${r * 0.7}" stroke="#b67c14" stroke-width="2" fill="none"/>`;
const burst = (x: number, y: number, r: number, color: string) =>
  `<g stroke="${color}" stroke-width="2.200" stroke-linecap="round">${Array.from({ length: 12 }, (_, i) => {
    const a = (i * Math.PI) / 6;
    return `<path d="M${n1(x + r * 0.35 * Math.cos(a))} ${n1(y + r * 0.35 * Math.sin(a))}L${n1(x + r * Math.cos(a))} ${n1(y + r * Math.sin(a))}"/>`;
  }).join('')}</g>`;
const letterTile = (x: number, y: number, ch: string, deg = 0) =>
  `<g transform="rotate(${deg} ${x + 15} ${y + 15})"><rect x="${x}" y="${y + 2}" width="30" height="30" rx="5" fill="#a87f45"/><rect x="${x}" y="${y}" width="30" height="30" rx="5" fill="#f6e2b8"/><text x="${x + 15}" y="${y + 22}" font-family="Georgia,serif" font-weight="700" font-size="20" fill="#4a3520" text-anchor="middle">${ch}</text></g>`;
const leaf = (x: number, y: number, deg: number, s: number, color: string) =>
  `<g transform="translate(${x} ${y}) rotate(${deg}) scale(${s})"><path d="M0 0C14-22 44-24 64 0 44 24 14 22 0 0z" fill="${color}"/><path d="M2 0h56M14 0l10-11M14 0l10 11M28 0l10-11M28 0l10 11M42 0l8-7M42 0l8 7" stroke="rgba(0,0,0,.28)" stroke-width="1.800" fill="none"/></g>`;
const bat = (x: number, y: number, s: number) =>
  `<path transform="translate(${x} ${y}) scale(${s})" d="M0-3l-2-4-2 4c-6-5-14-5-20 0 6 0 8 3 9 8 3-3 6-3 8 0 2-2 5-1 7 4 2-5 5-6 7-4 2-3 5-3 8 0 1-5 3-8 9-8-6-5-14-5-20 0l-2-4z" fill="#120a20"/>`;
const note = (x: number, y: number) => `<g fill="#23263a"><ellipse cx="${x}" cy="${y}" rx="5" ry="3.800" transform="rotate(-18 ${x} ${y})"/><rect x="${x + 3.4}" y="${y - 24}" width="1.800" height="24"/></g>`;
const bulb = (x: number, y: number) => `<circle cx="${x}" cy="${y}" r="5.500" fill="#ffd34d" opacity=".35"/><circle cx="${x}" cy="${y}" r="3" fill="#fff3bf"/>`;
const HEART = 'M12 21C4 15 1 11 1 7c0-4 3-6 5.500-6C9 1 11 2.500 12 5c1-2.500 3-4 5.500-4C20 1 23 3 23 7c0 4-3 8-11 14z';
const flameRow = (y: number, h: number, color: string, seed: number) => {
  let d = `M-10 100V${y}`;
  scatter(17, seed, (rnd, i) => {
    const x = -10 + i * 22;
    const top = y - h * (0.45 + rnd() * 0.55);
    d += `C${x + 3} ${n1(y - h * 0.3)} ${x + 12} ${n1(y - h * 0.2)} ${n1(x + 9)} ${n1(top)}C${x + 20} ${n1(top + h * 0.3)} ${x + 14} ${y} ${x + 22} ${y}`;
    return '';
  });
  return `<path d="${d}V100z" fill="${color}"/>`;
};

export const STYLES: Record<string, CardStyle> = {
  // everyone has these
  felt: { name: 'Green felt', bg: `radial-gradient(circle at 25% 0,rgba(255,255,255,.14),transparent 60%),${art(6, 6, '<path d="M0 3h3M3 0v3" stroke="#000" stroke-opacity=".12"/>')},#23573f` },
  cream: { name: 'Cream', bg: `linear-gradient(135deg,rgba(255,255,255,.3),rgba(190,140,70,.28)),#dcc493` },
  slate: { name: 'Slate', bg: `linear-gradient(120deg,#5d6678 0 34%,#535c6e 34% 67%,#495263 67%)` },
  navy: { name: 'Navy', bg: `radial-gradient(circle at 80% 20%,#3a5aa8,transparent 65%),#1b2a57` },

  // share of the board
  map: { name: 'Treasure map', bg: scene(`<rect width="340" height="92" fill="#dcc08a"/><path d="M0 0h90c-6 20-34 16-40 34S20 60 0 58zM340 92H236c4-18 28-14 38-30s34-24 66-22z" fill="#a9c79a"/><path d="M60 78c30-24 50 4 84-18s52-34 96-26 30 40 60 34" stroke="#8a4b2a" stroke-width="3.500" stroke-dasharray="8 7" fill="none"/><path d="M296 60l16 16M312 60l-16 16" stroke="#c22f22" stroke-width="6"/><g stroke="#8a6a3c" fill="none" stroke-width="1.800"><circle cx="262" cy="26" r="15"/><path d="M262 6v40M242 26h40"/><path d="M262 12l4 14-4 14-4-14z" fill="#8a6a3c"/></g>`) },
  coins: { name: 'Coin stack', bg: `${sheen},${art(52, 44, coin(13, 11) + coin(39, 11) + coin(0, 33) + coin(26, 33) + coin(52, 33))},#c98f18` },
  scales: { name: 'Dragon scales', bg: `${sheen},${art(32, 32, `<g stroke="#0d3b24" stroke-width="1.600"><path d="M-16 16a16 16 0 0 0 32 0V0h-32z" fill="#2f8f4e"/><path d="M16 16a16 16 0 0 0 32 0V0H16z" fill="#2f8f4e"/><path d="M0 0a16 16 0 0 0 32 0v-16H0z" fill="#46b167"/><path d="M0 32a16 16 0 0 0 32 0V16H0z" fill="none"/></g><path d="M0 8v12M16-4v10M32 8v12" stroke="#9be3ae" stroke-opacity=".5" stroke-width="2"/>`)},#2f8f4e` },
  tape: { name: 'Caution tape', bg: 'repeating-linear-gradient(-45deg,#f5c518 0 22px,#1b1b1f 22px 44px)' },

  // no mistakes
  marble: { name: 'Marble', bg: scene(`<rect width="340" height="92" fill="#e9e9ee"/><g fill="none" stroke-linecap="round"><path d="M-10 70c50-10 60-50 120-46s70 40 130 24 70-40 110-44" stroke="#b9bcc9" stroke-width="7" opacity=".5"/><path d="M-10 74c44-6 70-58 122-50s72 34 126 22 74-46 110-46M40 100c10-40 40-30 58-70M210 100c4-30 40-34 52-60s18-30 24-50" stroke="#8d92a5" stroke-width="1.500"/><path d="M110 24c20 20 10 50 40 74M240 46c22 6 40 30 60 30s26 10 50 14" stroke="#c9a55c" stroke-width="1.500"/></g>`) },
  holo: { name: 'Hologram', move: 'holo', bg: `repeating-linear-gradient(115deg,rgba(255,255,255,.28) 0 2px,transparent 2px 9px),linear-gradient(115deg,#ff8ad4,#ffd76b,#7dffb0,#6bd3ff,#b58bff,#ff8ad4,#ffd76b,#7dffb0) 0 0/300% 100%` },
  flames: { name: 'Hot rod', bg: scene(`<rect width="340" height="92" fill="#17131a"/>${flameRow(92, 78, '#c3261b', 7)}${flameRow(96, 60, '#f0701f', 23)}${flameRow(98, 38, '#ffcf3d', 41)}`) },

  // big words
  velvet: { name: 'Royal velvet', bg: `${art(40, 40, '<path d="M0 0l20 20L0 40M40 0L20 20l20 20" stroke="#2e0b4a" stroke-width="3" fill="none"/><path d="M2 0l20 20L2 40M42 0L22 20l20 20" stroke="#a45fe0" stroke-opacity=".5" fill="none"/><circle cx="20" cy="20" r="3.200" fill="#f4c542"/><circle cx="0" cy="0" r="3.200" fill="#f4c542"/><circle cx="40" cy="0" r="3.200" fill="#f4c542"/><circle cx="0" cy="40" r="3.200" fill="#f4c542"/><circle cx="40" cy="40" r="3.200" fill="#f4c542"/>')},#5f1f94` },
  argyle: { name: 'Argyle', bg: `${art(48, 64, '<path d="M24 0l24 32-24 32L0 32z" fill="#2f5d50"/><path d="M0-32l24 32L0 32zM48-32L24 0l24 32zM0 32l24 32L0 96zM48 32L24 64l24 32z" fill="#c9a24b"/><path d="M0 0l48 64M48 0L0 64" stroke="#f5ecd3" stroke-width="1.600" stroke-dasharray="5 4" fill="none"/>')},#7e2f3a` },

  // letter tricks
  chrome: { name: 'Mirror', bg: 'linear-gradient(180deg,#e9f4ff 0,#8fb6d9 34%,#5e86ad 48%,#1f2c3d 50%,#58657a 64%,#c9d3df 100%)' },
  tiles: { name: 'Letter tiles', bg: `${art(144, 72, letterTile(3, 2, 'W', -3) + letterTile(39, 3, 'O', 4) + letterTile(75, 2, 'R', -2) + letterTile(111, 3, 'D', 3) + letterTile(3, 38, 'H', 4) + letterTile(39, 37, 'A', -4) + letterTile(75, 38, 'R', 3) + letterTile(111, 37, 'E', -3))},#5a3a20` },
  crossword: { name: 'Crossword', bg: `${art(120, 72, `<rect width="120" height="72" fill="#f7f4ea"/><path d="${[[0, 0], [3, 0], [1, 1], [4, 1], [2, 2], [0, 2]].map(([x, y]) => `M${x * 24} ${y * 24}h24v24h-24z`).join('')}" fill="#22232b"/><path d="M0 0h120M0 24h120M0 48h120M0 0v72M24 0v72M48 0v72M72 0v72M96 0v72" stroke="#22232b" stroke-width="1.500"/><g font-family="Arial" font-size="7" fill="#22232b"><text x="26" y="8">1</text><text x="50" y="8">2</text><text x="98" y="8">3</text><text x="2" y="32">4</text><text x="74" y="56">5</text></g>`)},#f7f4ea` },

  // word groups
  leopard: { name: 'Leopard', bg: `${art(90, 60, `<g fill="#9c5a1e" stroke="#2a1a10" stroke-width="4" stroke-dasharray="15 6">${[[14, 13], [44, 9], [74, 17], [28, 36], [60, 38], [88, 46], [8, 52], [42, 58]].map(([x, y], i) => `<ellipse cx="${x}" cy="${y}" rx="${7 + (i % 3)}" ry="${5 + (i % 2) * 2}" transform="rotate(${i * 37} ${x} ${y})"/>`).join('')}</g><g fill="#2a1a10"><circle cx="30" cy="20" r="2.200"/><circle cx="60" cy="24" r="2.200"/><circle cx="16" cy="34" r="2.200"/><circle cx="76" cy="54" r="2.200"/><circle cx="60" cy="2" r="2"/></g>`)},#dfa553` },
  gingham: { name: 'Picnic', bg: 'linear-gradient(90deg,rgba(214,44,44,.55) 50%,transparent 50%) 0 0/28px 28px,linear-gradient(rgba(214,44,44,.55) 50%,transparent 50%) 0 0/28px 28px,#fff7ec' },
  paint: { name: 'Paint splat', bg: scene(`<rect width="340" height="92" fill="#f4f1ea"/>${scatter(9, 11, (r, i) => { const x = 20 + i * 38; const y = 14 + r() * 64; const col = ['#e2402f', '#ffc12e', '#3d7de0', '#58b957', '#8b5cd6', '#ff8a3c', '#2fb5a5', '#f07fb2'][i % 8]; return `<g fill="${col}"><circle cx="${x}" cy="${n1(y)}" r="${n1(14 + r() * 10)}"/>${Array.from({ length: 9 }, (_, k) => { const a = k * 0.7 + r(); const d = 20 + r() * 16; return `<circle cx="${n1(x + d * Math.cos(a))}" cy="${n1(y + d * Math.sin(a))}" r="${n1(2 + r() * 5)}"/>`; }).join('')}</g>`; })}`) },
  storm: { name: 'Thunderstorm', bg: scene(`<rect width="340" height="92" fill="#2b3550"/><path d="M0 0h340v34c-20 16-44 2-60 8s-44 14-66 0-46 12-74 2-40 10-66 0-50 8-74-6z" fill="#4a5779"/><path d="M0 0h340v18c-30 14-60 0-84 6s-56 8-80-2-60 12-92 0-54 6-84-2z" fill="#66749a"/><path d="M232 34l-26 30h16l-10 28 36-38h-17l15-20zM74 40L58 60h10l-8 22 26-28H75l10-14z" fill="#ffe066"/><g stroke="#8fb6ff" stroke-opacity=".5" stroke-width="2">${scatter(34, 5, (r) => { const x = r() * 340; const y = 40 + r() * 46; return `<path d="M${n1(x)} ${n1(y)}l-4 11"/>`; })}</g>`) },
  waves: { name: 'Great waves', bg: `${art(48, 24, `<g fill="none" stroke="#dff1ff" stroke-width="2">${[[0, 24], [48, 24], [24, 12], [24, 36], [0, 0], [48, 0]].sort((a, b) => a[1] - b[1]).map(([x, y]) => `<circle cx="${x}" cy="${y}" r="22" fill="#1d5f9e"/><circle cx="${x}" cy="${y}" r="15"/><circle cx="${x}" cy="${y}" r="8"/>`).join('')}</g>`)},#1d5f9e` },
  tartan: { name: 'Tartan', bg: 'repeating-linear-gradient(90deg,transparent 0 10px,rgba(10,30,60,.55) 10px 26px,transparent 26px 34px,rgba(255,225,120,.8) 34px 36px,transparent 36px 46px),repeating-linear-gradient(0deg,transparent 0 10px,rgba(10,30,60,.55) 10px 26px,transparent 26px 34px,rgba(255,225,120,.8) 34px 36px,transparent 36px 46px),#b5202c' },
  banknote: { name: 'Banknote', bg: scene(`<rect width="340" height="92" fill="#cfe3c4"/><g fill="none" stroke="#3f7d4d" stroke-opacity=".55">${Array.from({ length: 12 }, (_, i) => `<path d="M0 ${46 + (i - 6) * 3}C40 ${-30 + i * 10} 70 ${120 - i * 10} 113 46S200 ${-30 + i * 10} 226 46s70 ${74 - i * 10} 114 0"/>`).join('')}</g><rect x="5" y="5" width="330" height="82" rx="4" fill="none" stroke="#2f6a3e" stroke-width="3"/><rect x="10" y="10" width="320" height="72" rx="3" fill="none" stroke="#2f6a3e" stroke-dasharray="3 2"/><g fill="#a9cd9b" stroke="#2f6a3e" stroke-width="2"><circle cx="292" cy="46" r="26"/><circle cx="292" cy="46" r="20"/></g><text x="292" y="58" text-anchor="middle" font-family="Georgia,serif" font-weight="700" font-size="34" fill="#2f6a3e">W</text>`) },
  staff: { name: 'Sheet music', bg: scene(`<rect width="340" height="92" fill="#f7f0dc"/><g stroke="#23263a" stroke-width="1.300">${[14, 22, 30, 38, 46, 64, 72, 80, 88].map((y) => `<path d="M0 ${y}h340"/>`).join('')}</g>${[[96, 38], [122, 30], [148, 34], [176, 26], [204, 42], [232, 30], [262, 34], [292, 38], [318, 30], [110, 84], [142, 80], [170, 88], [206, 76], [240, 84], [276, 80], [310, 88]].map(([x, y]) => note(x, y)).join('')}`) },
  wood: { name: 'Workbench', bg: scene(`<rect width="340" height="92" fill="#a9713e"/><g>${[0, 23, 46, 69].map((y, i) => `<rect y="${y}" width="340" height="23" fill="${['#b27a45', '#9d6637', '#ab723f', '#935d31'][i]}"/><path d="M0 ${y + 8}c60-6 90 8 150 0s120 6 190-2M0 ${y + 15}c80 6 120-6 190 0s90 4 150-2" stroke="#6d4120" stroke-opacity=".45" fill="none"/><path d="M0 ${y}h340" stroke="#4c2b13" stroke-width="2"/>`).join('')}</g><g fill="#4c2b13"><circle cx="8" cy="12" r="2"/><circle cx="332" cy="12" r="2"/><circle cx="8" cy="58" r="2"/><circle cx="332" cy="58" r="2"/><path d="M210 46v23M120 0v23M150 69v23" stroke="#4c2b13" stroke-width="2"/></g>`) },
  stars: { name: 'Deep space', bg: `radial-gradient(circle at 78% 30%,rgba(214,90,200,.6),transparent 42%),radial-gradient(circle at 20% 90%,rgba(60,120,255,.55),transparent 45%),${scene(`<rect width="340" height="92" fill="#0c0d22"/>${scatter(90, 3, (r) => `<circle cx="${n1(r() * 340)}" cy="${n1(r() * 92)}" r="${n1(0.4 + r() * 1.3)}" fill="#fff" opacity="${n1(0.4 + r() * 0.6)}"/>`)}`)}` },
  leaves: { name: 'Jungle', bg: scene(`<rect width="340" height="92" fill="#0f3d2b"/>${scatter(22, 17, (r, i) => leaf(r() * 340, r() * 92, r() * 360, 0.7 + r() * 0.6, ['#1f7a47', '#2f9a5a', '#155c38', '#57b26f'][i % 4]))}`) },
  brocade: { name: 'Tapestry', bg: `${art(44, 60, '<g fill="none" stroke="#d9a441" stroke-width="2.200"><path d="M22 0C22 16 44 14 44 30S22 44 22 60C22 44 0 46 0 30S22 16 22 0z"/><path d="M22 12v36M12 30h20" stroke-width="1.600"/></g><path d="M22 20l6 10-6 10-6-10z" fill="#d9a441"/><path d="M0-8l6 8-6 8zM44-8l-6 8 6 8zM0 52l6 8-6 8zM44 52l-6 8 6 8z" fill="#b8862f"/>')},#23304f` },
  haunted: { name: 'Haunted house', bg: scene(`<defs><linearGradient id="g" x2="0" y2="1"><stop stop-color="#2a1550"/><stop offset="1" stop-color="#8c3b7f"/></linearGradient></defs><rect width="340" height="92" fill="url(#g)"/><circle cx="262" cy="30" r="20" fill="#fbe9b0"/>${bat(228, 20, 0.8)}${bat(292, 46, 0.7)}${bat(190, 38, 0.55)}${bat(130, 16, 0.6)}<path d="M0 92V76c30-10 60 4 90-4s50 6 80 0 40 4 58 0V52l-6 2 14-16 14 16-6-2v14h12V44l-7 2 17-20 17 20-7-2v24h10V56l-5 1 12-13 12 13-5-1v14c14-4 34 2 34 4v18z" fill="#150b26"/><path d="M234 58h5v7h-5zM261 52h6v8h-6zM290 62h5v6h-5z" fill="#ffcf4d"/>`) },
  hearts: { name: 'Hearts', bg: `${art(48, 44, `<path d="${HEART}" fill="#ff9dc3"/><path d="${HEART}" fill="#d93a75" transform="translate(24 22)"/>`)},#f3639b` },
  ruled: { name: 'Notebook', bg: 'linear-gradient(90deg,transparent 0 78px,#e88 78px 80px,transparent 80px),repeating-linear-gradient(#fbfaf3 0 15px,#9cc3ea 15px 16.5px)' },
  split: { name: 'Two sides', bg: 'linear-gradient(112deg,#17171d 50%,#f3f1ea 50.4%)' },

  // the clock
  speed: { name: 'Speed lines', bg: 'radial-gradient(circle at 74% 50%,rgba(255,255,255,.85),transparent 26%),repeating-conic-gradient(from 0deg at 74% 50%,#e2402f 0 5deg,#ff8a3c 5deg 9deg,#c7291b 9deg 14deg)' },
  warp: { name: 'Warp speed', bg: 'radial-gradient(circle at 50% 50%,#fff 0 3%,rgba(150,205,255,.6) 9%,transparent 34%),repeating-conic-gradient(from 3deg at 50% 50%,#070b2a 0 4deg,#3a62ff 4.6deg 5deg,#070b2a 5.6deg 9deg,#b6dcff 9.4deg 9.7deg,#070b2a 10.200deg 14deg,#8b5cff 14.500deg 14.900deg,#070b2a 15.500deg 18deg)' },
  bulbs: { name: 'Marquee', move: 'chase', bg: `${art(20, 92, bulb(10, 7) + bulb(10, 85))},linear-gradient(90deg,rgba(0,0,0,.25),transparent 20% 80%,rgba(0,0,0,.25)),repeating-linear-gradient(90deg,#8e1420 0 16px,#a81d2b 16px 32px)` },

  // totals
  gold: { name: 'Solid gold', move: 'shine', bg: `${shineBand},repeating-linear-gradient(90deg,rgba(255,255,255,.07) 0 1px,transparent 1px 3px),linear-gradient(180deg,#fff0a8,#f0b92c 38%,#b97a10 60%,#f7d25c)` },
  neon: { name: 'Neon', bg: `linear-gradient(180deg,rgba(18,8,40,0) 40%,#120828),${art(28, 28, '<path d="M0 0h28v28" fill="none" stroke="#ff3bd4" stroke-width="2"/><path d="M14 0v28M0 14h28" stroke="#27e4ff" stroke-width=".800"/>')},#120828` },
  shelf: { name: 'Bookshelf', bg: scene(`<rect width="340" height="92" fill="#3a2414"/>${(() => { let x = 2; return scatter(24, 29, (r, i) => { const w = 9 + r() * 9; const h = 58 + r() * 20; const out = `<g><rect x="${n1(x)}" y="${n1(84 - h)}" width="${n1(w)}" height="${n1(h)}" rx="1.500" fill="${['#8e2f2f', '#2f5d8e', '#3f7a4a', '#c08a2e', '#6a3f7d', '#d8c9a2', '#2f6e74'][i % 7]}"/><path d="M${n1(x)} ${n1(94 - h)}h${n1(w)}M${n1(x)} ${n1(98 - h)}h${n1(w)}M${n1(x)} 74h${n1(w)}" stroke="#f0d68a" stroke-width="1.200"/></g>`; x += w + 0.8; return out; }); })()}<rect y="84" width="340" height="8" fill="#6d4524"/>`) },
  dictionary: { name: 'Dictionary page', bg: scene(`<rect width="340" height="92" fill="#f8f3e4"/><g font-family="Georgia,serif" font-size="8" fill="#3b352c">${['hoard', 'hoarse', 'hobby', 'hobnob', 'hoist', 'holler', 'hollow', 'homage'].map((w, i) => `<text x="${8 + (i % 4) * 84}" y="${15 + Math.floor(i / 4) * 44}" font-weight="700" font-size="10">${w}</text>${[0, 1, 2].map((k) => `<path d="M${8 + (i % 4) * 84} ${22 + Math.floor(i / 4) * 44 + k * 7}h${70 - ((i * 13 + k * 23) % 34)}" stroke="#a79e8a" stroke-width="2.200"/>`).join('')}`).join('')}</g><path d="M86 6v80M170 6v80M254 6v80" stroke="#cfc6b0"/>`) },

  // day by day
  lava: { name: 'Lava', move: 'lava', bg: `${art(120, 92, '<g fill="#1c1010" stroke="#ff9a2b" stroke-width="1"><path d="M4 6l30-8 16 20-14 22L2 34zM42 44l18-24 32 4 6 26-28 18zM100 26l-6-28 32-2v40zM-4 42l34 4 8 26-22 24H-6zM44 76l24-6 22 12-4 16H36zM98 56l26-14v44l-24 4z"/></g>')},linear-gradient(90deg,#ff3d00,#ffc400,#ff6a00,#ff3d00,#ffc400,#ff6a00) 0 0/300% 100%` },
  aurora: { name: 'Northern lights', move: 'aurora', bg: `${scene(`<path d="M0 92V74l40-20 34 18 46-32 40 28 38-18 46 26 40-22 56 24v14z" fill="#081226"/>`)},linear-gradient(180deg,rgba(6,14,38,.75),transparent 40%),linear-gradient(100deg,#0b2a4a,#27e08f,#1b6fb0,#a25bf0,#0b2a4a,#27e08f,#1b6fb0,#a25bf0) 0 0/300% 100%` },
  snow: { name: 'Snowfall', move: 'drift', bg: `${art(100, 92, scatter(26, 9, (r) => `<circle cx="${n1(4 + r() * 92)}" cy="${n1(4 + r() * 84)}" r="${n1(1 + r() * 2.4)}" fill="#fff" opacity="${n1(0.5 + r() * 0.5)}"/>`), '0 0/100px 92px')},linear-gradient(180deg,#1d3f73,#5c93c7 70%,#e9f3fb 71%,#cfe2f1)` },
  fireworks: { name: 'Fireworks', bg: scene(`<rect width="340" height="92" fill="#10132e"/>${burst(60, 34, 28, '#ff5d5d')}${burst(150, 56, 24, '#5dc8ff')}${burst(232, 30, 30, '#ffd34d')}${burst(302, 60, 24, '#b07bff')}${burst(108, 14, 13, '#7dffa9')}${burst(192, 14, 11, '#ff9de0')}`) },

  // friends and matches
  belt: { name: 'Title belt', bg: scene(`<rect width="340" height="92" fill="#1a1a1f"/><path d="M0 8h340M0 84h340" stroke="#6b6b74" stroke-width="1.500" stroke-dasharray="6 5"/><g stroke="#8a5a0c" stroke-width="2"><path d="M128 6h84l26 14v52l-26 14h-84l-26-14V20z" fill="#e9b52e"/><path d="M134 14h72l22 11v42l-22 11h-72l-22-11V25z" fill="#ffd968"/><rect x="24" y="20" width="52" height="52" rx="8" fill="#e9b52e"/><rect x="264" y="20" width="52" height="52" rx="8" fill="#e9b52e"/></g><path d="M170 20l8 17 18 2-13 13 3 18-16-9-16 9 3-18-13-13 18-2z" fill="#c98a16"/><path d="M50 30l5 11 12 1-9 8 3 12-11-6-11 6 3-12-9-8 12-1zM290 30l5 11 12 1-9 8 3 12-11-6-11 6 3-12-9-8 12-1z" fill="#c98a16"/>`) },
  stealth: { name: 'Carbon fiber', bg: `${sheen},${art(16, 16, '<rect width="16" height="16" fill="#1b1d22"/><path d="M0 0h8v8H0zM8 8h8v8H8z" fill="#33363e"/><path d="M0 0h8v3H0zM8 8h8v3H8z" fill="#4a4e58"/>')},#1b1d22` },
  slime: { name: 'Slime', bg: scene(`<rect width="340" height="92" fill="#2b1b45"/><path d="M0 0h340v30c-4 16-18 16-20 0-4-10-14-8-16 4-2 26-20 26-22 2-2-12-16-12-18 0-2 12-14 12-16 0-4-14-18-10-20 4-2 34-24 34-26 2-2-14-14-14-18-2s-14 12-18-2c-4-10-14-6-16 6-2 24-20 24-22 0-2-14-18-14-20 0s-14 12-16 0c-4-16-18-12-20 4-2 20-18 18-20-2-2-10-10-12-12-2z" fill="#74d93a"/><g fill="#c4ff8f"><ellipse cx="60" cy="10" rx="16" ry="4"/><ellipse cx="190" cy="12" rx="22" ry="4"/><ellipse cx="300" cy="10" rx="14" ry="4"/></g>`) },
  checkered: { name: 'Checkered flag', bg: 'linear-gradient(100deg,rgba(0,0,0,.28),transparent 20%,rgba(0,0,0,.25) 45%,transparent 65%,rgba(0,0,0,.3)),conic-gradient(#17171c 25%,#f4f4f1 0 50%,#17171c 0 75%,#f4f4f1 0) 0 0/36px 36px' },
  confetti: { name: 'Confetti', bg: scene(`<rect width="340" height="92" fill="#fff6e6"/>${scatter(80, 21, (r, i) => { const x = n1(r() * 340); const y = n1(r() * 92); return `<rect x="${x}" y="${y}" width="${n1(4 + r() * 6)}" height="${n1(3 + r() * 3)}" transform="rotate(${n1(r() * 360)} ${x} ${y})" fill="${['#e2402f', '#ffc12e', '#3d7de0', '#58b957', '#8b5cd6', '#f07fb2'][i % 6]}"/>`; })}`) },

  // odds and ends, collecting
  dice: { name: 'Lucky dice', bg: `${sheen},${art(60, 60, '<g fill="#fff"><rect x="4" y="4" width="24" height="24" rx="5"/><rect x="34" y="34" width="24" height="24" rx="5"/></g><g fill="#b3182b"><circle cx="11" cy="11" r="2.300"/><circle cx="21" cy="21" r="2.300"/><circle cx="16" cy="16" r="2.300"/><circle cx="41" cy="41" r="2.300"/><circle cx="51" cy="41" r="2.300"/><circle cx="41" cy="51" r="2.300"/><circle cx="51" cy="51" r="2.300"/></g>')},#b3182b` },
  bronze: { name: 'Bronze', move: 'shine', bg: `${shineBand},linear-gradient(180deg,#f3c39a,#b9713c 40%,#7d4420 62%,#d3905a)` },
  silver: { name: 'Silver', move: 'shine', bg: `${shineBand},repeating-linear-gradient(90deg,rgba(255,255,255,.1) 0 1px,transparent 1px 3px),linear-gradient(180deg,#fdfdff,#b7bdc9 40%,#7f8797 62%,#d9dee7)` },
  rainbow: { name: 'Retro rainbow', bg: scene(`<rect width="340" height="92" fill="#2a2140"/><g fill="none" stroke-width="11">${['#e2402f', '#ff8a3c', '#ffc93c', '#58b957', '#3d7de0', '#8b5cd6'].map((col, i) => `<path d="M-10 ${20 + i * 11}H150c50 0 60 ${70 - i * 0} 110 70h90" transform="translate(0 ${-6})" stroke="${col}"/>`).join('')}</g>`) },
  diamond: { name: 'Diamond', move: 'shine', bg: `${shineBand},${art(60, 52, '<path d="M0 0h30L15 26z" fill="#e8fbff"/><path d="M30 0h30L45 26z" fill="#bfeaf8"/><path d="M15 26L30 0l15 26z" fill="#93d3ee"/><path d="M0 0l15 26L0 52z" fill="#a9dff3"/><path d="M60 0L45 26l15 26z" fill="#d7f5fd"/><path d="M0 52l15-26 15 26z" fill="#cdf0fb"/><path d="M15 26h30L30 52z" fill="#f4feff"/><path d="M30 52l15-26 15 26z" fill="#7cc4e6"/>')},#bfeaf8` },
  hoard: { name: "The dragon's hoard", move: 'shine', bg: `${shineBand},${scene(`<rect width="340" height="92" fill="#4a1420"/>${scatter(120, 13, (r) => coin(r() * 340, 26 + r() * 70, 8 + r() * 4))}${[[60, 40, '#e2402f'], [128, 62, '#4fc3f7'], [206, 44, '#58d68d'], [262, 66, '#b07bff'], [312, 38, '#e2402f'], [22, 72, '#58d68d']].map(([x, y, col]) => `<path d="M${+x - 9} ${y}l5-6h9l5 6-9.500 11z" fill="${col}" stroke="#fff" stroke-width="1.200"/>`).join('')}`)}` },
};
