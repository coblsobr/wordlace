// Renders the app icon to PNGs for the web app and the Android project.
// Needs Playwright with Chromium (npx playwright install chromium).
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');

// pad: fraction of the canvas left empty around the mark (maskable/adaptive icons need room).
// bg: background colour ('' for transparent). round: circular background.
const svg = (size, pad, bg = '#173d38', round = false) => {
  const inner = size * (1 - pad * 2);
  const s = inner / 64;
  const o = size * pad;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
  <defs>
    <radialGradient id="felt" cx="50%" cy="30%" r="80%"><stop offset="0" stop-color="#2b625b"/><stop offset="1" stop-color="#123430"/></radialGradient>
    <linearGradient id="face" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fbeed4"/><stop offset="1" stop-color="#edd3a3"/></linearGradient>
    <filter id="soft" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="2.2"/></filter>
  </defs>
  ${bg ? `<rect width="${size}" height="${size}" ${round ? `rx="${size / 2}"` : ''} fill="url(#felt)"/>` : ''}
  <g transform="translate(${o} ${o}) scale(${s})">
    <rect x="7" y="13" width="50" height="48" rx="10" fill="#000" opacity=".28" filter="url(#soft)"/>
    <rect x="7" y="9" width="50" height="50" rx="10" fill="#a8713f"/>
    <rect x="7" y="3" width="50" height="50" rx="10" fill="url(#face)"/>
    <rect x="9" y="4.5" width="46" height="2" rx="1" fill="#fff" opacity=".6"/>
    <text x="32" y="43" text-anchor="middle" font-family="Fraunces, Georgia, serif" font-weight="900" font-size="36" fill="#46290f" style="font-variation-settings: 'SOFT' 100, 'WONK' 1">W</text>
    <path d="M2 50 C 15 46, 18 21, 32 23 S 51 13, 62 8" fill="none" stroke="#7a2412" stroke-width="5.5" stroke-linecap="round" opacity=".35"/>
    <path d="M2 49 C 15 45, 18 20, 32 22 S 51 12, 62 7" fill="none" stroke="#d8452a" stroke-width="4" stroke-linecap="round"/>
  </g></svg>`;
};

const targets = [
  ['app/public/icons/icon-192.png', 192, 0.12],
  ['app/public/icons/icon-512.png', 512, 0.12],
  ['app/public/icons/icon-maskable-512.png', 512, 0.22],
];
const androidSizes = { mdpi: 48, hdpi: 72, xhdpi: 96, xxhdpi: 144, xxxhdpi: 192 };
const res = path.join(root, 'android/app/src/main/res');
if (fs.existsSync(res)) {
  for (const [d, px] of Object.entries(androidSizes)) {
    targets.push([`android/app/src/main/res/mipmap-${d}/ic_launcher.png`, px, 0.12]);
    targets.push([`android/app/src/main/res/mipmap-${d}/ic_launcher_round.png`, px, 0.16, true]);
    // Adaptive icon foreground: 108dp canvas, transparent background, mark in the middle 66%.
    targets.push([`android/app/src/main/res/mipmap-${d}/ic_launcher_foreground.png`, Math.round(px * 2.25), 0.27, false, '']);
  }
}

// Splash screens: the mark centred on the app's paper colour, at every size the template ships.
const splashes = [];
if (fs.existsSync(res)) {
  for (const dir of fs.readdirSync(res)) {
    const file = path.join(res, dir, 'splash.png');
    if (!fs.existsSync(file)) continue;
    const buf = fs.readFileSync(file);
    splashes.push([path.relative(root, file), buf.readUInt32BE(16), buf.readUInt32BE(20)]);
  }
}

// Embed the slab font so the "W" renders in it.
const fontFile = path.join(root, 'node_modules/@fontsource-variable/fraunces/files/fraunces-latin-full-normal.woff2');
const fontCss = fs.existsSync(fontFile)
  ? `@font-face{font-family:'Fraunces';font-weight:100 900;src:url(data:font/woff2;base64,${fs.readFileSync(fontFile).toString('base64')}) format('woff2-variations');}`
  : '';

const browser = await chromium.launch();
const page = await browser.newPage();
for (const [file, size, pad, round = false, bg] of targets) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<html><head><style>${fontCss}</style></head><body style="margin:0;background:transparent">${svg(size, pad, bg ?? '#173d38', round)}</body></html>`);
  await page.evaluate(() => document.fonts.ready);
  fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
  await page.locator('svg').screenshot({ path: path.join(root, file), omitBackground: true });
  console.log('wrote', file);
}
for (const [file, w, h] of splashes) {
  const mark = Math.round(Math.min(w, h) * 0.32);
  await page.setViewportSize({ width: w, height: h });
  await page.setContent(`<html><head><style>${fontCss}</style></head><body style="margin:0;width:${w}px;height:${h}px;background:#173d38;display:flex;align-items:center;justify-content:center">${svg(mark, 0, '')}</body></html>`);
  await page.evaluate(() => document.fonts.ready);
  // A flat background keeps these small (a gradient makes each one ~2 MB).
  await page.screenshot({ path: path.join(root, file) });
  console.log('wrote', file);
}
await browser.close();
