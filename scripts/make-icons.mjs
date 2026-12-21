// Renders the app icon to PNGs for the web app and the Android project.
// Needs Playwright with Chromium (npx playwright install chromium).
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');

// The four tiles, read from the app's own logo so the two can't drift apart.
const source = fs.readFileSync(path.join(root, 'app/src/components/icons.tsx'), 'utf8');
const tiles = new Function(`return ${source.match(/const LOGO_TILES = (\[[\s\S]*?\n\]);/)[1]}`)();
const NIGHT = '#13152b';

// pad: fraction of the canvas left empty around the tiles (maskable/adaptive icons need room).
// bg: background colour ('' for transparent). round: circular background.
const svg = (size, pad, bg = NIGHT, round = false) => {
  const s = (size * (1 - pad * 2)) / 64;
  const o = size * pad;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
  ${bg ? `<rect width="${size}" height="${size}" ${round ? `rx="${size / 2}"` : ''} fill="${bg}"/>` : ''}
  <g transform="translate(${o} ${o}) scale(${s})">${tiles
    .map((t) => `<rect x="${t.x}" y="${t.y + 2.6}" width="29" height="29" rx="6.2" fill="${t.edge}"/><rect x="${t.x}" y="${t.y}" width="29" height="29" rx="6.2" fill="${t.face}"/><path d="${t.d}" fill="${t.ink}"/>`)
    .join('')}</g></svg>`;
};

const targets = [
  ['app/public/icons/icon-192.png', 192, 0.13],
  ['app/public/icons/icon-512.png', 512, 0.13],
  ['app/public/icons/icon-maskable-512.png', 512, 0.22],
];
const androidSizes = { mdpi: 48, hdpi: 72, xhdpi: 96, xxhdpi: 144, xxxhdpi: 192 };
const res = path.join(root, 'android/app/src/main/res');
if (fs.existsSync(res)) {
  for (const [d, px] of Object.entries(androidSizes)) {
    targets.push([`android/app/src/main/res/mipmap-${d}/ic_launcher.png`, px, 0.13]);
    targets.push([`android/app/src/main/res/mipmap-${d}/ic_launcher_round.png`, px, 0.19, true]);
    // Adaptive icon foreground: 108dp canvas, transparent background, mark in the middle 66%.
    targets.push([`android/app/src/main/res/mipmap-${d}/ic_launcher_foreground.png`, Math.round(px * 2.25), 0.28, false, '']);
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

const browser = await chromium.launch();
const page = await browser.newPage();
for (const [file, size, pad, round = false, bg] of targets) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<html><head></head><body style="margin:0;background:transparent">${svg(size, pad, bg ?? NIGHT, round)}</body></html>`);
  fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
  await page.locator('svg').screenshot({ path: path.join(root, file), omitBackground: true });
  console.log('wrote', file);
}
for (const [file, w, h] of splashes) {
  const mark = Math.round(Math.min(w, h) * 0.32);
  await page.setViewportSize({ width: w, height: h });
  await page.setContent(`<html><head></head><body style="margin:0;width:${w}px;height:${h}px;background:#173d38;display:flex;align-items:center;justify-content:center">${svg(mark, 0, '')}</body></html>`);
  // A flat background keeps these small (a gradient makes each one ~2 MB).
  await page.screenshot({ path: path.join(root, file) });
  console.log('wrote', file);
}
await browser.close();
