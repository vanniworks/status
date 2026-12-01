// Bakes the README panels' static layers to pictures (scripts/baked/*.webp), which
// scripts/readme.mjs embeds instead of drawing thousands of 0/1 glyphs on every frame.
// Each layer is drawn by Chrome from the same SVG the panel would draw live, at 2x, with a
// transparent background, so it looks the same.
// Usage: node scripts/readme.mjs --layers && node scripts/bake.mjs   (npm i once; uses your Google Chrome)
import { readFile, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright-core';

const DIR = 'scripts/baked';
const SCALE = 2;
const layers = JSON.parse(await readFile(`${DIR}/layers.json`, 'utf8'));
const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage();
await page.setContent('<html><body style="margin:0;background:transparent"></body></html>');
for (const [name, { w, h, svg }] of Object.entries(layers)) {
  const dataUrl = await page.evaluate(
    async ({ svg, w, h, s }) => {
      const img = new Image();
      img.src = 'data:image/svg+xml;base64,' + btoa(unescape(encodeURIComponent(svg)));
      await img.decode();
      const c = document.createElement('canvas');
      c.width = Math.ceil(w * s);
      c.height = Math.ceil(h * s);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      return c.toDataURL('image/webp', 0.92);
    },
    { svg, w, h, s: SCALE }
  );
  const buf = Buffer.from(dataUrl.split(',')[1], 'base64');
  await writeFile(`${DIR}/${name}.webp`, buf);
  console.log(`${name}.webp ${(buf.length / 1024).toFixed(1)} KB`);
}
await browser.close();
