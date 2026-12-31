// Renders a share card (1200x630) for social previews: the site's by default.
// Usage: node scripts/render-og.mjs
//        node scripts/render-og.mjs scripts/varjit-card.html Projects/Varjit/og.png
import { chromium } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const [card = 'scripts/og-card.html', image = 'og-image.png'] = process.argv.slice(2);
const cardUrl = 'file://' + resolve(root, card);
const out = resolve(root, image);

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
await page.goto(cardUrl, { waitUntil: 'networkidle' });
await page.evaluate(() => document.fonts.ready);
await page.waitForTimeout(300);
await page.screenshot({ path: out });
await browser.close();
console.log('Wrote', out);
