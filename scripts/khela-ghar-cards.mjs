// Renders Khela Ghar's share pictures (1200x630) from the games themselves.
//
//   node scripts/khela-ghar-cards.mjs

import { spawn } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import { chromium } from '@playwright/test';

const PORT = 8799;
const HOME = `http://127.0.0.1:${PORT}/Projects/KhelaGhar/`;
const OUT = new URL('../Projects/KhelaGhar/og/', import.meta.url).pathname;

const server = spawn('node', [new URL('../tests/server.mjs', import.meta.url).pathname, String(PORT)], { stdio: 'ignore' });
for (let i = 0; i < 50; i++) {
  try { await fetch(HOME); break; } catch { await new Promise((r) => setTimeout(r, 100)); }
}
await mkdir(OUT, { recursive: true });
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist'] });

/** Open a page, turn it into a card with some CSS and some words, and save it. */
async function card(name, path, { css, words, arrange, picture: [part, least] }) {
  // Taller than the card: at 630 px the games would lay themselves out for a short phone.
  const page = await browser.newPage({ viewport: { width: 1200, height: 900 } });
  await page.route((url) => url.hostname !== '127.0.0.1', (route) => route.abort());
  await page.goto(HOME + path);
  await page.addStyleTag({ content: `
    html, body { width: 1200px !important; height: 630px !important; max-width: none !important; margin: 0 !important; padding: 0 !important; overflow: hidden !important; transition: none !important; }
    .words { position: absolute; }
    ${css}` });
  await page.evaluate((html) => document.body.insertAdjacentHTML('beforeend', html), words);
  if (arrange) await page.evaluate(arrange);
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(700);
  const { height } = await page.locator(part).first().boundingBox();
  if (height < least) throw new Error(`${name}: the picture is only ${Math.round(height)} px high, it should be ${least}`);
  await page.screenshot({ path: `${OUT}${name}.png`, clip: { x: 0, y: 0, width: 1200, height: 630 } });
  await page.close();
  console.log(`Wrote og/${name}.png`);
}

await card('betaal', 'betaal/?date=2027-01-01', {
  picture: ['.stage svg', 625],
  css: `
    .room > :not(.stage) { display: none; }
    .room { max-width: none; margin: 0; }
    .stage { position: absolute; left: 0; top: 0; width: 720px; height: 630px; border: 0; }
    .stage svg { width: 731px; }
    .words { left: 772px; top: 92px; width: 390px; }
    .words h1 { font: 800 88px/1 'Eczar Deva'; color: #F0A03C; margin: 0; }
    .words h2 { font: 700 47px/1.16 'Eczar'; margin: 34px 0 0; text-wrap: balance; }
    .words p { font: 500 30px/1.3 'Eczar'; color: #B79A72; margin: 26px 0 0; }`,
  words: '<div class="words"><h1>बेताल</h1><h2>Answer the ghost, or your head bursts.</h2><p>Betaal. A new question every night.</p></div>',
});

await card('kumir-danga', 'kumir-danga/?date=2027-01-01', {
  picture: ['#big', 860],
  css: `
    .room { display: none; }
    #big { position: absolute; left: 0; top: -146px; width: 720px; }
    body { background: #A32A1C; }
    .words { left: 762px; top: 82px; width: 400px; color: #FBF3E2; }
    .words h1 { font: 700 82px/1.02 'Atma Beng'; color: #F9D44B; margin: 0; }
    .words h2 { font: 700 46px/1.15 'Atma'; margin: 34px 0 0; text-wrap: balance; }
    .words p { font: 600 30px/1.3 'Atma'; margin: 22px 0 0; }`,
  words: '<canvas id="big" width="720" height="868"></canvas><div class="words"><h1>কুমির ডাঙা</h1><h2>If you can see him, he can’t bite.</h2><p>Kumir Danga. How long do you dare to stand in his river?</p></div>',
  arrange: async () => {
    const load = async (path) => import(path);
    const pond = await load('/Projects/KhelaGhar/kumir-danga/pond.js');
    await document.fonts.ready;
    pond.paint(document.getElementById('big').getContext('2d'), 720 / 390, {
      time: 1400, dip: { target: 9 }, t: 900, where: () => ({ kind: 'seen', x: 1.62, y: 0.13, u: 0.5, age: 900 }),
      banked: 0, fresh: 0.24, wet: [1, 1, 1, 0, 1], crocs: new Set([0]), names: ['', '', '', '', ''], bite: -1, bitten: false, still: true,
    });
  },
});

await card('barsega', 'barsega/?date=2027-01-26', {
  picture: ['.roof svg', 680],
  css: `
    .room > :not(.roof) { display: none; }
    .room { max-width: none; overflow: visible; }
    .roof { position: absolute; left: 0; top: 0; width: 720px; height: 630px; aspect-ratio: auto; }
    .roof svg { height: 687px; top: -57px; }
    .where, .when { display: none; }
    .words { left: 758px; top: 96px; width: 410px; }
    .words h1 { font: 400 104px/1 'Modak'; color: #1F5F9E; margin: 0; }
    .words h2 { font: 700 45px/1.16 'Mukta'; margin: 30px 0 0; text-wrap: balance; }
    .words p { font: 500 29px/1.3 'Mukta'; color: #56606E; margin: 20px 0 0; }`,
  words: '<div class="words"><h1>बरसेगा?</h1><h2>The washing is out. Will it rain?</h2><p>Barsega. Five real skies a day, from anywhere on Earth.</p></div>',
});

await card('na-sakhi', 'na-sakhi/?date=2027-01-01', {
  picture: ['.scene', 405],
  css: `
    body { background: #B5125B; }
    .room { max-width: none; padding: 0; }
    .room > :not(.cloth) { display: none; }
    .cloth { position: absolute; left: 0; top: 0; width: 748px; height: 630px; border: 0; display: grid; align-items: center; }
    .scene { width: 748px; }
    .words { left: 786px; top: 70px; width: 384px; color: #fff; }
    .words h1 { font: 700 84px/1.1 'Laila'; color: #FFD873; margin: 0; }
    .words h2 { font: 700 37px/1.3 'Laila'; margin: 26px 0 0; }
    .words p { font: 700 40px/1.2 'Laila'; color: #FFD873; margin: 24px 0 0; }`,
  words: '<div class="words"><h1>ना सखि</h1><h2>He caught my sari in the lane, and when I pulled, he pulled again.</h2><p>Who is he?</p></div>',
  arrange: () => { for (const part of [2, 3, 4]) document.getElementById(`him-${part}`).style.display = ''; },
});

await card('khela-ghar', '', {
  picture: ['.box', 200],
  css: `
    body { background: #FCF9F1 !important; }
    body > header, body > footer, main > .pair, khela-ghar, .about, .run, .intro > h1, .lead { display: none !important; }
    .stage { display: block; margin: 0; }
    .shelf { position: absolute; left: 46px; top: 74px; width: 1150px; grid-template-columns: repeat(3, 1fr); gap: 44px 10px; margin: 0; }
    .box[aria-selected="true"] .sleeve { transform: translateX(11%); }
    .words { left: 826px; top: 372px; width: 340px; color: #2A1A0C; }
    .words h1 { font: 700 62px/1 'Mukta'; letter-spacing: -0.01em; margin: 0; color: #C4231C; }
    .words p { font: 700 31px/1.25 'Mukta'; margin: 18px 0 0; text-wrap: balance; }`,
  words: '<div class="words"><h1>Khela Ghar</h1><p>Small daily games from the parts of India that never got an app</p></div>',
});

await browser.close();
server.kill();
