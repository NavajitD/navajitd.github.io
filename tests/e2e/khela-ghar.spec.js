// Khela Ghar in a browser: each game played through, the tag on someone
// else's site, and the page that shows them all. No other site is contacted;
// Barsega's live weather is made up here.
import { readFileSync } from 'node:fs';
import { test, expect } from '@playwright/test';
import { ME, replay as replayKumir, river } from '../../Projects/KhelaGhar/kumir-danga/engine.js';
import { replay as replayBarsega, skiesFor } from '../../Projects/KhelaGhar/barsega/engine.js';
import { TALES } from '../../Projects/KhelaGhar/betaal/tales.js';
import { play as playSakhi, replay as replaySakhi } from '../../Projects/KhelaGhar/na-sakhi/engine.js';
import { RIDDLES } from '../../Projects/KhelaGhar/na-sakhi/riddles.js';
import { fileFor, FILES, SKILL } from '../../server/llm/functions/agent.js';

const DAY = '2027-01-01';
const HOME = '/Projects/KhelaGhar/';
const host = (tags) => `http://localhost:8765/tests/fixtures/khela-ghar-host.html?tags=${encodeURIComponent(JSON.stringify(tags))}`;

function watch(page) {
  const errors = [];
  // WebKit also reports requests the test blocks, such as the site's own analytics.
  page.on('pageerror', (e) => { if (!/access control checks/.test(e.message)) errors.push(e.message); });
  return errors;
}

/** Four pictures a second, and a clock that only moves when the test says so. */
async function drawSlowly(page, path) {
  await page.clock.install({ time: new Date('2027-01-01T10:00:00') });
  await page.addInitScript(() => Object.defineProperty(window, 'requestAnimationFrame', {
    configurable: true, set() {}, get: () => (draw) => setTimeout(() => draw(performance.now()), 250),
  }));
  await page.goto(HOME + path);
  await page.clock.pauseAt(new Date('2027-01-01T10:01:00'));
}

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
});

/* ── Betaal ─────────────────────────────────────────────────────────────── */

async function hear(frame, tale) {
  await frame.getByRole('button', { name: 'Cut him down' }).click();
  for (const line of tale.lines) {
    await expect(frame.locator('.line')).toHaveText(line);
    await frame.getByRole('button', { name: 'Keep walking' }).click();
  }
  await expect(frame.locator('.ask')).toHaveText(tale.ask);
}

test('Betaal: hear the tale, answer, and see the king’s answer and the count', async ({ page }) => {
  const errors = watch(page);
  await page.goto(`${HOME}betaal/?date=${DAY}`);
  const [tale] = TALES;
  await expect(page.locator('#night')).toHaveText('Night 1 of 10');
  await hear(page, tale);
  await page.getByRole('button', { name: tale.answers[3] }).click();
  await expect(page.locator('.verdict')).toContainText(tale.after);
  await expect(page.locator('.answer.is-yours')).toContainText('You');
  await expect(page.locator('.answer').nth(tale.king)).toContainText('The king');
  await expect(page.locator('.answer.is-yours .share')).toHaveText('1');
  await expect(page.locator('.crowd')).toHaveText('You are the first to answer this one.');
  await expect(page.locator('.old')).toContainText(tale.why);

  await page.reload();
  await expect(page.locator('.answer.is-yours')).toContainText(tale.answers[3]);
  expect(await page.evaluate((id) => JSON.parse(localStorage.getItem(`crowd:betaal-${id}`)), tale.id)).toEqual({ d: 1 });

  // The next tale is there for whoever can't wait.
  await page.getByRole('button', { name: 'Take him down again' }).click();
  await expect(page.locator('#night')).toHaveText('Night 2 of 10');
  expect(errors).toEqual([]);
});

test('Betaal: a head that stays silent bursts into a hundred pieces, and can still answer', async ({ page }) => {
  await page.clock.install();
  await page.goto(`${HOME}betaal/?tale=lion`);
  const tale = TALES.find((t) => t.id === 'lion');
  await hear(page, tale);
  await page.clock.runFor(22000);
  await expect(page.locator('.curse')).toHaveText('Your head is cracking. Say something!');
  await page.clock.runFor(5000);
  await expect(page.locator('.ask')).toHaveText('Your head has burst into a hundred pieces.');
  await expect(page.locator('#bits path')).toHaveCount(100);
  await page.getByRole('button', { name: 'Pick them up and answer' }).click();
  await page.getByRole('button', { name: tale.answers[1] }).click();
  await expect(page.locator('.answer.is-yours')).toContainText('You and the king');
  await expect(page.locator('.crowd')).not.toContainText('head');
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('playground:betaal')));
  expect(saved.lion).toMatchObject({ said: 1, burst: true });
});

test('Betaal: the last tale has no answer, so silence is the right one', async ({ page }) => {
  await page.clock.install();
  await page.goto(`${HOME}betaal/?tale=footprints`);
  const tale = TALES.at(-1);
  await hear(page, tale);
  await page.clock.runFor(28000);
  await expect(page.locator('.verdict')).toContainText(tale.silence);
  await expect(page.locator('#bits path')).toHaveCount(0);
  await expect(page.locator('.old')).toContainText('What the king said: nothing');
  await expect(page.locator('.next')).toHaveText('You carried him all the way.');
});

/* ── Kumir Danga ────────────────────────────────────────────────────────── */

test('Kumir Danga: three dips, and the score a server would give them', async ({ page }) => {
  const errors = watch(page);
  await drawSlowly(page, `kumir-danga/?date=${DAY}`); // a minute of river, without drawing 60 pictures for each second of it
  const dips = river(DAY);
  const pad = page.locator('#pad');
  // Out of the first in time, caught in the first that is after you, and still there when he bites a friend.
  const caught = dips.findLastIndex((one) => one.target === ME);
  const outs = [];
  for (const [i, one] of dips.entries()) {
    await expect(pad).toBeEnabled();
    await pad.dispatchEvent('pointerdown', { button: 0 });
    await expect(pad).toHaveText('Let go to jump out');
    if (one.target === ME && i !== caught) {
      await page.clock.runFor(one.bite - 900);
      await page.evaluate(() => dispatchEvent(new Event('blur'))); // the window went away: that lifts the feet too
      await expect(page.locator('#title')).toHaveText('You are out.');
      await page.clock.runFor(3500);
      await expect(page.locator('#text')).toHaveText(/He came for you 0\.[89] seconds after you left\./);
    } else {
      await page.clock.runFor(one.bite + 2200);
      if (one.target === ME && i < 2) await expect(page.locator('#title')).toHaveText('He got you.');
      else if (i < 2) await expect(page.locator('#title')).toContainText('You never moved.');
    }
    outs.push(await page.evaluate(() => JSON.parse(localStorage.getItem('playground:kumir-danga')).outs.at(-1)));
  }
  const { score } = replayKumir(DAY, outs);
  expect(score).toBeGreaterThan(0);
  await expect(page.locator('#title')).toHaveText(`You muddied ${score}% of his river.`);
  await expect(page.locator('#mud')).toHaveText(`${score}%`);
  await expect(page.locator('.crowd')).toHaveText('You are the first in today’s river.');
  await page.reload();
  await page.clock.runFor(100);
  await expect(page.locator('#title')).toHaveText(`You muddied ${score}% of his river.`);
  await page.getByRole('button', { name: 'Try another river' }).click();
  await expect(page.locator('#title')).toHaveText('Another river.');
  expect(errors).toEqual([]);
});

test('Kumir Danga: a real finger, and a tap that was too short to be a dip', async ({ page }) => {
  await page.goto(`${HOME}kumir-danga/?date=${DAY}`);
  // Down and up in one go: two mouse calls can lie far apart on a busy machine.
  await page.locator('#pad').evaluate((pad) => {
    for (const type of ['pointerdown', 'pointerup']) pad.dispatchEvent(new PointerEvent(type, { bubbles: true, button: 0, pointerId: 1 }));
  });
  await expect(page.locator('#title')).toHaveText('Keep your finger down.');
  const box = await page.locator('#pad').boundingBox();
  await page.mouse.move(box.x + 50, box.y + 20);
  const from = Date.now();
  await page.mouse.down();
  await page.waitForTimeout(900);
  await page.mouse.up();
  const held = Date.now() - from;
  await expect(page.locator('#title')).toHaveText('You are out.');
  await expect(page.locator('#text')).toContainText('seconds', { timeout: 15000 });
  const { outs } = await page.evaluate(() => JSON.parse(localStorage.getItem('playground:kumir-danga')));
  expect(outs).toHaveLength(1);
  expect(outs[0]).toBeGreaterThan(850);
  expect(outs[0]).toBeLessThanOrEqual(held + 50);
});

/* ── Barsega ────────────────────────────────────────────────────────────── */

async function playBarsega(frame, calls) {
  for (const [i, call] of calls.entries()) {
    await frame.getByRole('button', { name: call === 'in' ? 'Bring it in' : 'Leave it out' }).click();
    await frame.getByRole('button', { name: i < 4 ? 'Next sky' : 'See the whole line' }).click({ timeout: 15000 });
  }
}

test('Barsega: five skies, the score a server would give, and it is still there tomorrow morning', async ({ page }) => {
  const errors = watch(page);
  await page.goto(`${HOME}barsega/?date=${DAY}`);
  const skies = skiesFor(DAY);
  await expect(page.locator('#where')).toHaveText(skies[0].place);
  const calls = ['out', 'out', 'in', 'in', 'out'];
  await playBarsega(page, calls);
  const { score, right } = replayBarsega(DAY, calls);
  await expect(page.locator('#panel h2')).toContainText(`${score} of 5.`);
  await expect(page.locator('.five li')).toHaveText(skies.map((s, i) => new RegExp(`${s.place}(${s.wet ? (right[i] ? 'saved' : 'soaked') : right[i] ? 'dry' : 'damp'})`)));
  await expect(page.locator('.crowd')).toHaveText('You are the first on the roof today.');
  await page.reload();
  await expect(page.locator('#panel h2')).toContainText(`${score} of 5.`);
  expect(errors).toEqual([]);
});

test('Barsega: call the sky over any place, and find out three hours later', async ({ page }) => {
  const asked = [];
  const rain = { mm: null };
  await page.route(/open-meteo\.com/, async (route) => {
    const url = new URL(route.request().url());
    asked.push(url.hostname);
    const headers = { 'access-control-allow-origin': '*' };
    if (url.hostname.startsWith('geocoding')) {
      return route.fulfill({ headers, json: { results: [{ name: 'Shillong', country: 'India', admin1: 'Meghalaya', latitude: 25.57, longitude: 91.88 }] } });
    }
    const now = Math.floor(Date.now() / 1000);
    const hour = Math.floor(now / 3600) * 3600;
    const time = Array.from({ length: 48 }, (_, i) => hour - (36 - i) * 3600);
    return route.fulfill({ headers, json: {
      utc_offset_seconds: 19800,
      current: { temperature_2m: 17.6, relative_humidity_2m: 91, cloud_cover_low: 80, cloud_cover_mid: 40, cloud_cover_high: 20, wind_speed_10m: 9.4, pressure_msl: 1009 },
      hourly: { time, pressure_msl: time.map(() => 1012), precipitation: time.map(() => rain.mm) },
    } });
  });
  await page.goto(`${HOME}barsega/`);
  expect(asked).toEqual([]);
  await page.getByRole('tab', { name: 'Your own sky' }).click();
  await page.getByRole('searchbox').fill('Shillong');
  await page.getByRole('button', { name: 'Shillong, Meghalaya, India' }).click();
  await expect(page.locator('#where')).toHaveText('Shillong');
  await expect(page.locator('#facts')).toContainText('Falling');
  await page.getByRole('button', { name: 'Bring it in' }).click();
  await expect(page.locator('#panel')).toContainText('Come back after');

  // Nine hours on, and it poured.
  rain.mm = 2.5;
  await page.evaluate(() => {
    const saved = JSON.parse(localStorage.getItem('playground:barsega'));
    for (const key of ['at', 'from', 'until']) saved.own.sky[key] -= 9 * 3600;
    localStorage.setItem('playground:barsega', JSON.stringify(saved));
  });
  await page.reload();
  await page.getByRole('tab', { name: 'Your own sky' }).click();
  await expect(page.locator('#panel')).toContainText('7.5 mm fell on Shillong in three hours. You were right, 1 in a row.');
});

/* ── Na Sakhi ───────────────────────────────────────────────────────────── */

async function say(frame, text) {
  await frame.getByRole('textbox').fill(text);
  await frame.getByRole('button', { name: 'Ask her' }).click();
}

test('Na Sakhi: wrong guesses bring her next lines, and the score is what a server would give', async ({ page }) => {
  const errors = watch(page);
  await page.goto(`${HOME}na-sakhi/?date=${DAY}`);
  const [riddle] = RIDDLES;
  const lines = page.locator('.verse li');
  const reply = page.locator('.reply');
  await expect(page.locator('#number')).toHaveText('1 of 30');
  await expect(lines.nth(0)).toHaveText(riddle.lines[0]);

  // Everybody's first question is free, and so is anything that isn't a guess.
  await say(page, 'her boyfriend');
  await expect(reply).toContainText('It doesn’t count.');
  await say(page, 'nail or thorn');
  await expect(reply).toContainText('One at a time, sakhi.');
  await say(page, 'thorn in her side');
  await expect(reply).toContainText('Now only his name.');
  await expect(lines.nth(1)).toHaveText('');

  await say(page, 'A stray dog');
  await expect(reply).toHaveText('A stray dog Na sakhi! A dog would have barked.');
  await expect(lines.nth(1)).toHaveText(riddle.lines[1]);
  await expect(page.locator('#voice')).toContainText(riddle.lines[1]);
  await say(page, 'a puppy');
  await expect(reply).toContainText('You asked me that already.');
  await expect(lines.nth(2)).toHaveText('');

  await page.reload();
  await expect(lines.nth(1)).toHaveText(riddle.lines[1]);
  await page.getByRole('button', { name: 'Tell me more' }).click();
  await expect(lines.nth(2)).toHaveText(riddle.lines[2]);
  await say(page, 'a cactus from Rajasthan');
  await expect(page.locator('.under')).toContainText('It rhymes with “torn”.');
  await expect(page.locator('.slots i')).toHaveCount('thorn'.length);
  await say(page, 'কাঁটা');

  await expect(page.locator('#panel h2')).toHaveText('Haan sakhi! A thorn.');
  await expect(lines.nth(3)).toHaveText('Your lover? Na sakhi, a thorn.');
  await expect(page.locator('.lines .is-yours')).toHaveText(/On the last\s*1/);
  await expect(page.locator('.old')).toContainText('राह चलत मोरा अंचरा गहे');
  await expect(page.locator('.old')).toContainText('Credited to Amir Khusrau');
  await expect(page.locator('#thing path').first()).toBeAttached();
  const { saved, votes } = await page.evaluate(() => ({ saved: JSON.parse(localStorage.getItem('playground:na-sakhi')), votes: JSON.parse(localStorage.getItem('crowd:sakhi-1')) }));
  expect(replaySakhi(DAY, saved[1].guesses)).toEqual({ over: true, found: true, line: 4, score: 1, outOf: 4 });
  expect(votes, 'one for the line, one for the dog').toEqual({ d: 1, f: 1 });

  await page.reload();
  await expect(page.locator('#panel h2')).toHaveText('Haan sakhi! A thorn.');
  expect(await page.evaluate(() => localStorage.getItem('crowd:sakhi-1')), 'looking again is not a vote').toBe(JSON.stringify({ f: 1, d: 1 }));
  await page.getByRole('button', { name: 'Tell me about another' }).click();
  await expect(page.locator('#number')).toHaveText('2 of 30');
  await expect(lines.nth(0)).toHaveText(RIDDLES[1].lines[0]);
  expect(errors).toEqual([]);
});

test('Na Sakhi: give up, and she tells you who he was', async ({ page }) => {
  await page.goto(`${HOME}na-sakhi/?riddle=2`);
  for (const name of ['Tell me more', 'Tell me more', 'Tell me more', 'I give up']) await page.getByRole('button', { name }).click();
  await expect(page.locator('#panel h2')).toHaveText('He got away.');
  await expect(page.locator('.verdict')).toHaveText('It was an OTP all along.');
  await expect(page.locator('.lines .is-yours')).toContainText('Never');
});

test('Na Sakhi: with the needle moving, he is unpicked and the thing is sewn in', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto(`${HOME}na-sakhi/?riddle=25`);
  await say(page, 'an elephant');
  await expect(page.locator('#cloth')).toHaveClass(/is-sewing/);
  await expect(page.locator('#panel h2')).toHaveText('Haan sakhi! An elephant.', { timeout: 10000 });
  await expect(page.locator('#him')).toBeHidden();
  await expect(page.locator('#thing')).not.toHaveAttribute('clip-path');
  await expect(page.locator('.verdict')).toHaveText('From one line. Have you two met?');
});

test('Na Sakhi: all thirty pictures are drawn without a mistake', async ({ page }) => {
  const errors = [];
  page.on('console', (m) => { if (/attribute|Expected/.test(m.text())) errors.push(m.text()); });
  await page.goto(`${HOME}na-sakhi/`);
  const sizes = await page.evaluate(async () => {
    const code = await (await fetch(document.querySelector('script[type=module]').src)).text();
    const { names, picture } = await import(code.match(/'([^']*pictures\.js[^']*)'/)[1]);
    const thing = document.getElementById('thing');
    return names.map((name) => { thing.innerHTML = picture(name); const { x, y, width, height } = thing.getBBox(); return { name, x, y, right: x + width, bottom: y + height }; });
  });
  expect(sizes).toHaveLength(30);
  for (const { name, x, y, right, bottom } of sizes) {
    expect(Math.min(x, y), name).toBeGreaterThan(-72);
    expect(Math.max(right, bottom), name).toBeLessThan(72);
    expect(right - x, name).toBeGreaterThan(60);
  }
  expect(errors).toEqual([]);
});

/* ── Slow phones ────────────────────────────────────────────────────────── */

test('Barsega: three hours go by just as fast on a phone that draws slowly', async ({ page }) => {
  await drawSlowly(page, `barsega/?date=${DAY}`);
  await page.getByRole('button', { name: 'Bring it in' }).click();
  await page.clock.runFor(1500); // they take 0.75 seconds with reduced motion
  await expect(page.getByRole('button', { name: 'Next sky' })).toBeVisible();
});

test('Barsega: a device that needs long to paint the sky gets fewer dots to paint', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.addInitScript(() => {
    const read = WebGLRenderingContext.prototype.readPixels;
    WebGLRenderingContext.prototype.readPixels = function slow(...args) {
      const until = performance.now() + 120;
      while (performance.now() < until);
      return read.apply(this, args);
    };
  });
  await page.goto(`${HOME}barsega/?date=${DAY}`);
  test.skip(!(await page.evaluate(() => Boolean(document.createElement('canvas').getContext('webgl')))), 'no WebGL here');
  await expect.poll(() => page.evaluate(() => {
    const sky = document.getElementById('sky');
    return sky.width / sky.getBoundingClientRect().width / Math.min(1.5, devicePixelRatio);
  })).toBeCloseTo(0.35, 1);
});

test('Kumir Danga: he comes just as soon on a phone that draws slowly', async ({ page }) => {
  await drawSlowly(page, `kumir-danga/?date=${DAY}`);
  const rest = river(DAY)[0].bite - 1000;
  await page.locator('#pad').dispatchEvent('pointerdown', { button: 0 });
  await page.clock.runFor(1000);
  await page.evaluate(() => dispatchEvent(new Event('blur')));
  await page.clock.runFor(Math.max(0, rest - 1300) / 4 + Math.min(rest, 1300) + 1500);
  await expect(page.locator('#text')).toContainText('seconds');
});

/* ── The tag, and the page ──────────────────────────────────────────────── */

test('the tag works on another site: events, sizes, the host’s link, and nothing sent elsewhere', async ({ page }) => {
  const errors = watch(page);
  const requests = new Set();
  page.on('request', (r) => requests.add(new URL(r.url()).host));
  const games = ['betaal', 'kumir-danga', 'barsega', 'varjit', 'na-sakhi'];
  await page.goto(host(games.map((game) => ({ id: game, attributes: { game, date: DAY, 'share-url': 'https://example.com/games', crowd: 'off', ...(game === 'betaal' && { tale: 'poison' }), ...(game === 'na-sakhi' && { riddle: '3' }) } }))));
  const heard = () => page.evaluate(() => window.heard);
  await expect.poll(async () => (await heard()).filter((h) => h.type === 'ready').length).toBe(5);
  for (const { id, detail } of await heard()) expect(detail).toMatchObject({ game: id, date: DAY, result: null });

  const frame = page.frameLocator('#betaal iframe');
  const tale = TALES.find((t) => t.id === 'poison');
  await hear(frame, tale);
  await frame.getByRole('button', { name: tale.answers[2] }).click();
  await expect.poll(async () => (await heard()).at(-1).type).toBe('end');
  const { detail } = (await heard()).at(-1);
  expect(detail).toMatchObject({ game: 'betaal', tale: 'poison', answer: tale.answers[2], king: tale.answers[3], agreed: false, burst: false, score: 1, outOf: 1 });
  expect(detail.share).toContain('https://example.com/games');
  expect(detail.share).not.toContain('navajitd.github.io');
  await expect(frame.locator('.crowd')).toHaveText('');
  await expect(frame.locator('.more')).toBeHidden();

  await playBarsega(page.frameLocator('#barsega iframe'), ['in', 'in', 'in', 'in', 'in']);
  await expect.poll(async () => (await heard()).at(-1).type).toBe('end');
  const last = (await heard()).at(-1).detail;
  expect(replayBarsega(last.date, last.calls)).toMatchObject({ over: true, score: last.score });

  await page.locator('#na-sakhi').scrollIntoViewIfNeeded();
  const quilt = page.frameLocator('#na-sakhi iframe');
  await say(quilt, 'a bus');
  await say(quilt, '<i>the train');
  await expect.poll(async () => (await heard()).at(-1).type).toBe('end');
  const him = (await heard()).at(-1).detail;
  expect(him).toMatchObject({ game: 'na-sakhi', riddle: 3, answer: 'the train', found: true, line: 2, label: 'Line 2', mode: 'extra' });
  expect(playSakhi(3, him.guesses)).toMatchObject({ over: true, score: him.score });
  expect(him.share).toContain('I said: a bus. Na sakhi!');
  expect(him.share).not.toContain('train');
  expect((await heard()).filter((h) => h.type === 'guess').map((h) => h.detail.right)).toEqual([false, true]);

  for (const game of games) {
    await page.locator(`#${game}`).scrollIntoViewIfNeeded(); // browsers pause frames that are out of sight
    await expect.poll(async () => {
      const [outer, inner] = [await page.locator(`#${game} iframe`).boundingBox(), await page.frameLocator(`#${game} iframe`).locator('#room').boundingBox()];
      return Math.abs(outer.height - inner.height);
    }, { message: game }).toBeLessThan(2);
  }
  expect([...requests].sort()).toEqual(['127.0.0.1:8765', 'localhost:8765']);
  expect(errors).toEqual([]);
});

for (const [address, source, names] of [
  [`${HOME}kumir-danga/?embed`, 'khela-ghar', { window: 'KhelaGhar', ios: 'KhelaGhar' }],
  ['/Projects/Playground/kumir-danga/?embed', 'playground', { window: 'Playground', ios: 'playground' }], // an app from before the new name
]) {
  test(`a mobile web view gets every message once, as JSON text, from ${address}`, async ({ context }) => {
    for (const kinds of [['rn'], ['window'], ['ios'], ['window', 'ios']]) { // the last is Flutter on iOS
      const page = await context.newPage();
      await page.addInitScript(({ kinds, names }) => {
        window.got = [];
        const handler = { postMessage: (text) => window.got.push(JSON.parse(text)) };
        if (kinds.includes('rn')) window.ReactNativeWebView = handler;
        if (kinds.includes('window')) window[names.window] = handler;
        if (kinds.includes('ios')) window.webkit = { messageHandlers: { [names.ios]: handler } };
      }, { kinds, names });
      await page.goto(address);
      await expect(page.locator('#pad')).toBeVisible();
      const ready = await page.evaluate(() => window.got.filter((message) => message.type === 'ready'));
      expect(ready, kinds.join()).toHaveLength(1);
      expect(ready[0]).toMatchObject({ source, v: 1, data: { game: 'kumir-danga' } });
      await page.close();
    }
  });
}

/* ── Its first name ─────────────────────────────────────────────────────── */

test('links to the first addresses lead to the new ones, with all that comes after', async ({ page }) => {
  for (const [from, to = from] of [[''], ['#barsega'], ['#embed'], ['betaal/?tale=lion'], ['kumir-danga/'], ['na-sakhi/?riddle=2'], ['barsega/?embed&date=2027-01-01', 'barsega/?embed=&date=2027-01-01&as=playground']]) {
    await page.goto(`/Projects/Playground/${from}`);
    await page.waitForURL((url) => url.href.endsWith(`:8765/Projects/KhelaGhar/${to}`));
  }
});

test('a site that embedded games under the first name keeps them: the old file, tag and events', async ({ page }) => {
  const errors = watch(page);
  await page.goto(`${host([{ id: 'sakhi', attributes: { game: 'na-sakhi', riddle: '3', crowd: 'off', 'share-url': 'https://example.com/games' } }, { id: 'varjit', attributes: { game: 'varjit', date: DAY } }])}&old`);
  const heard = () => page.evaluate(() => window.heard);
  await expect.poll(async () => (await heard()).filter((h) => h.type === 'ready').map((h) => h.detail.game).sort()).toEqual(['na-sakhi', 'varjit']);
  await say(page.frameLocator('#sakhi iframe'), 'the train');
  await expect.poll(async () => (await heard()).at(-1).type).toBe('end');
  const { id, detail } = (await heard()).at(-1);
  expect([id, detail.game, detail.label]).toEqual(['sakhi', 'na-sakhi', 'Line 1']);
  expect(detail.share).toContain('https://example.com/games');
  await expect.poll(async () => Math.abs((await page.locator('#sakhi iframe').boundingBox()).height - (await page.frameLocator('#sakhi iframe').locator('#room').boundingBox()).height)).toBeLessThan(2);
  expect(errors).toEqual([]);
});

test('a game played before the new name is still played', async ({ page }) => {
  await page.addInitScript(([tale]) => localStorage.setItem('playground:betaal', JSON.stringify({ [tale]: { said: 1, burst: false } })), [TALES[0].id]);
  await page.goto(`${HOME}betaal/?date=${DAY}`);
  await expect(page.locator('.answer.is-yours')).toContainText(TALES[0].answers[1]);
});

test('the page: matchboxes open games, and results are stamped on them', async ({ page }) => {
  const errors = watch(page);
  await page.goto(`${HOME}#barsega`);
  await expect(page.locator('#play')).toHaveAttribute('game', 'barsega');
  await expect(page.locator('#tag')).toContainText('<khela-ghar game="barsega">');
  await expect(page.locator('[data-about=barsega]')).toBeVisible();
  await expect(page.locator('#run')).toHaveText('0 of 5 played today');

  await page.locator('#box-betaal').click();
  await expect(page.locator('#play')).toHaveAttribute('game', 'betaal');
  expect(new URL(page.url()).hash).toBe('#betaal');
  const frame = page.frameLocator('#play iframe');
  await frame.getByRole('button', { name: 'Cut him down' }).click();
  while (await frame.getByRole('button', { name: 'Keep walking' }).isVisible()) await frame.getByRole('button', { name: 'Keep walking' }).click();
  await frame.locator('button.answer').first().click();
  await expect(page.locator('#box-betaal .stamp')).toHaveText('Answered');
  await expect(page.locator('#run')).toHaveText('1 of 5 played today');
  await page.reload();
  await expect(page.locator('#box-betaal .stamp')).toHaveText('Answered');

  await page.locator('#box-betaal').focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('#box-kumir-danga')).toHaveAttribute('aria-selected', 'true');
  expect(errors).toEqual([]);
});

/* ── The two boxes: the code, and the agent ─────────────────────────────── */

test('the code to embed a game: for the open game or another, and copied as it has to be pasted', async ({ page }) => {
  await page.addInitScript(() => { navigator.clipboard.writeText = async (text) => { window.copied = text; }; });
  await page.goto(`${HOME}#embed`);
  await expect(page.getByRole('heading', { name: 'Put one on your site' })).toBeInViewport();
  await page.getByText('Kumir Danga', { exact: true }).last().click();
  await page.getByRole('button', { name: 'Copy the code' }).click();
  await expect(page.locator('#copy')).toHaveText('Copied');
  const copied = await page.evaluate(() => window.copied);
  expect(copied).toBe(FILES.get('embed.html').code.trim().replace('betaal', 'kumir-danga')); // what the agent gives, too
  await expect(page.locator('#play'), 'the game being played stays').toHaveAttribute('game', 'betaal');
  await page.locator('#box-varjit').click();
  await expect(page.getByRole('radio', { name: 'Varjit' })).toBeChecked();
  await page.getByRole('radio', { name: 'Varjit' }).focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('#tag-game')).toHaveText('na-sakhi');
});

/** The agent's function, made up: what it is asked, and answers that come when the test says so. */
async function agentOf(page, { game = 'betaal' } = {}) {
  await page.addInitScript(() => {
    const real = window.fetch;
    window.asked = [];
    window.fetch = async (url, options) => {
      if (!String(url).endsWith('/khelaGharAgent')) return real(url, options);
      window.asked.push(JSON.parse(options.body));
      if (window.refusal) return Response.json({ error: window.refusal.error }, { status: window.refusal.status });
      if (window.isDown) throw new TypeError('Failed to fetch');
      return new Response(new ReadableStream({
        start(stream) {
          window.send = (text) => stream.enqueue(new TextEncoder().encode(text));
          window.hangUp = () => stream.close();
        },
      }));
    };
  });
  await page.goto(`${HOME}#${game}`);
  return {
    input: page.getByLabel('Your question'),
    last: page.locator('.message').last(),
    asked: () => page.evaluate(() => window.asked),
    async says(...events) {
      await page.waitForFunction(() => window.send);
      for (const event of events) await page.evaluate((e) => window.send(`data: ${JSON.stringify(e)}\n\n`), typeof event === 'string' ? { content: event } : event);
    },
  };
}

test('the agent: a question from a chip, a file to copy while the rest is written, and a second question', async ({ page }) => {
  const errors = watch(page);
  const agent = await agentOf(page, { game: 'na-sakhi' });
  await page.evaluate(() => { navigator.clipboard.writeText = async (text) => { window.copied = text; }; });
  await page.getByRole('button', { name: 'Add it to my React app' }).click();
  await expect(page.locator('.message.user')).toHaveText('Add it to my React app');
  await expect(page.locator('.typing-indicator')).toBeVisible();
  await expect(page.locator('#chips')).toHaveCount(0);
  await expect(agent.input).toBeFocused();
  expect(await agent.asked()).toEqual([{ game: 'na-sakhi', messages: [{ role: 'user', content: 'Add it to my React app' }] }]);

  const file = fileFor('KhelaGhar.jsx', 'na-sakhi');
  await agent.says(`${file}\n\n`);
  await expect(agent.last.locator('.file-name')).toContainText('KhelaGhar.jsx');
  const copy = await agent.last.getByRole('button', { name: 'Copy' }).elementHandle();
  await agent.says('Save it **with** your `components`, ', 'not <b>elsewhere</b>.');
  await copy.click(); // still the same button
  expect(await page.evaluate(() => window.copied)).toBe(file.split('\n').slice(1, -1).join('\n'));
  await expect(agent.last.locator('p')).toHaveText('Save it with your components, not <b>elsewhere</b>.');
  await expect(agent.last.locator('b')).toHaveCount(0);

  await agent.input.fill('And in\nVue?');
  await page.keyboard.press('Enter'); // it is still writing: nothing is sent, and nothing lost
  await expect(agent.input).toHaveValue('And in\nVue?');
  await agent.says({ done: true });
  await expect(page.locator('.typing-indicator')).toHaveCount(0);
  await expect(page.getByRole('status')).toHaveText('The answer is complete');
  await page.evaluate(() => { window.send = null; });
  await page.keyboard.press('Enter');
  await agent.says('Yes.', { done: true });
  await expect(agent.last).toHaveText('Yes.');
  await expect(agent.input).toHaveValue('');
  const [, second] = await agent.asked();
  expect(second.messages.map((m) => m.role)).toEqual(['user', 'assistant', 'user']);
  expect(second.messages[1].content).toBe(`${file}\n\nSave it **with** your \`components\`, not <b>elsewhere</b>.`);
  expect(second.messages[2].content).toBe('And in\nVue?');
  expect(errors).toEqual([]);
});

test('the agent: Enter in the middle of a Hindi or Bengali word does not send it', async ({ page }) => {
  const agent = await agentOf(page);
  await agent.input.fill('কুমি');
  await agent.input.dispatchEvent('keydown', { key: 'Enter', isComposing: true });
  expect(await agent.asked()).toEqual([]);
  await page.keyboard.press('Shift+Enter');
  await expect(agent.input).toHaveValue('কুমি\n');
});

test('the agent: a refusal, a lost connection and an answer that breaks off, each with the question still there', async ({ page }) => {
  const agent = await agentOf(page);
  const ask = async (text) => { await agent.input.fill(text); await page.keyboard.press('Enter'); };
  await page.evaluate(() => { window.refusal = { status: 429, error: 'That is all I can answer for you this hour.' }; });
  await ask('One?');
  await expect(agent.last.locator('.problem')).toHaveText('That is all I can answer for you this hour.');
  await expect(agent.input).toHaveValue('One?');
  await page.evaluate(() => { window.refusal = null; window.isDown = true; });
  await ask('Two?');
  await expect(agent.last.locator('.problem')).toHaveText('I can’t be reached right now. Try again in a moment.');
  await page.evaluate(() => { window.isDown = false; });
  await ask('Three?');
  await agent.says('Half an answer');
  await page.evaluate(() => window.hangUp());
  await expect(agent.last).toHaveText('Half an answerThe answer broke off. Ask me again.');
  await page.evaluate(() => { window.send = null; });
  await ask('Four?');
  await agent.says('Whole.', { done: true });
  await expect(agent.last).toHaveText('Whole.');
  expect((await agent.asked()).at(-1).messages, 'what went wrong is not part of the conversation').toEqual([{ role: 'user', content: 'Four?' }]);
});

test('the agent: a long answer starts at its question, and stops following whoever scrolls', async ({ page }) => {
  const agent = await agentOf(page);
  const fromTop = () => page.evaluate(() => Math.round(document.querySelector('.message.user').getBoundingClientRect().top - document.getElementById('chat').getBoundingClientRect().top));
  await page.getByRole('button', { name: 'Make a leaderboard' }).click();
  for (let i = 0; i < 4; i++) await agent.says(`${fileFor('server.js', 'betaal')}\n\n`);
  await expect.poll(fromTop).toBeLessThan(24);
  expect(await fromTop()).toBeGreaterThan(0);
  await page.locator('#chat').hover();
  await page.mouse.wheel(0, 300);
  await expect.poll(fromTop).toBeLessThan(-200);
  const at = await fromTop();
  await agent.says('The end.', { done: true });
  await expect(page.locator('.typing-indicator')).toHaveCount(0);
  expect(await fromTop()).toBe(at);
});

test('the skill is a download, and the agent says where it goes', async ({ page }) => {
  await agentOf(page);
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('link', { name: 'Download as a skill' }).click()]);
  expect(download.suggestedFilename()).toBe('khela-ghar.zip');
  const zip = readFileSync(await download.path());
  expect(zip.includes(SKILL)).toBe(true);
  await expect(page.locator('.message').last()).toContainText('.claude/skills for Claude Code');
  expect(await page.evaluate(() => window.asked)).toEqual([]);
});

test('blocked storage does not stop the games', async ({ page }) => {
  const errors = watch(page);
  await page.addInitScript(() => Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('denied', 'SecurityError'); } }));
  await page.goto(`${HOME}betaal/?tale=heads`);
  await hear(page, TALES.find((t) => t.id === 'heads'));
  await page.locator('button.answer').first().click();
  await expect(page.locator('.old')).toBeVisible();
  for (const game of ['kumir-danga', 'barsega', 'na-sakhi']) {
    await page.goto(`${HOME}${game}/`);
    await expect(page.locator('.room')).toContainText(/river|washing|sari/);
  }
  expect(errors).toEqual([]);
});

for (const width of [320, 390, 768, 1440]) {
  test(`nothing runs off the side at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    for (const path of ['', '#varjit', '#embed', 'betaal/', 'kumir-danga/', 'barsega/', 'na-sakhi/', 'na-sakhi/?riddle=24']) {
      await page.goto(`${HOME}${path}`);
      await page.waitForLoadState('load');
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), path).toBeLessThanOrEqual(0);
    }
  });
}
