// Renders PWA icons (PNG) and the favicon from public/icons/brama.svg, the
// approved «Брама» mark (canvas «Логотип 0.1», DESIGN_SYSTEM розд. 11), on the
// `bg` background. Line 5 for large sizes, 8 for the favicon (24 px and less).
// Run: npm run icons (needs Playwright's Chromium).
import { readFileSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';

const BG = '#14110e'; // token `bg`
const svg = readFileSync('public/icons/brama.svg', 'utf8');
const svgUri = `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`;

// [file, size, mark size as share of the icon]
const targets = [
  ['public/icons/icon-192.png', 192, 0.8],
  ['public/icons/icon-512.png', 512, 0.8],
  ['public/icons/icon-maskable-512.png', 512, 0.6], // safe zone for masks
  ['public/icons/apple-touch-icon-180.png', 180, 0.75],
];

const browser = await chromium.launch();
const page = await browser.newPage();
for (const [file, size, share] of targets) {
  await page.setViewportSize({ width: size, height: size });
  const mark = Math.round(size * share);
  await page.setContent(
    `<html><body style="margin:0;width:${size}px;height:${size}px;background:${BG};display:grid;place-items:center">` +
      `<img src="${svgUri}" width="${mark}" height="${mark}"></body></html>`,
  );
  writeFileSync(file, await page.screenshot({ type: 'png' }));
  console.log('wrote', file);
}
await browser.close();

// Favicon: the mark on `bg`, as SVG, with the thick line for small sizes.
const inner = svg.replace(/^[\s\S]*?<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '');
writeFileSync(
  'public/favicon.svg',
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" fill="${BG}"/>` +
    `<g fill="none" stroke="#e6a94e" stroke-width="8" stroke-linecap="round" stroke-linejoin="round">${inner}</g></svg>\n`,
);
console.log('wrote public/favicon.svg');
