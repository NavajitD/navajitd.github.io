// Varjit in a browser: the page, the tag on someone else's site, and web views.
import { test, expect } from '@playwright/test';
import { findWaysOut, makePack, play, replay, start, toKey } from '../../Projects/Varjit/engine.js';
import { TOPICS } from '../../Projects/Varjit/topics.js';

const DAY = '2026-12-31';
const BASE = 'http://127.0.0.1:8765';
const packOf = (id) => makePack(TOPICS.find((t) => t.id === id));

/** The letters that win a game, with "." where Done has to be pressed. */
function winningMoves(pack, seed) {
  const game = start(pack, { seed });
  while (game.status === 'playing') {
    const [way] = findWaysOut(game, 1);
    const before = game.words.length;
    for (const letter of toKey(way.spelled)) {
      play(game, letter);
      if (game.words.length > before) break;
    }
    if (game.words.length === before) play(game, '.');
  }
  return game;
}

async function tap(frame, moves) {
  for (const move of moves) {
    if (move === '.') await frame.locator('#done').click();
    else await frame.locator(`.key[data-letter=${move}]`).click();
  }
}

function watch(page) {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  return errors;
}

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date(`${DAY}T10:00:00`));
  await page.emulateMedia({ reducedMotion: 'reduce' });
});

test('a game won in the embed reaches the page’s own scoreboard and survives a reload', async ({ page }) => {
  const errors = watch(page);
  await page.goto('/Projects/Varjit/');
  const frame = page.frameLocator('#game iframe');
  await expect(frame.locator('#says')).toContainText('Spell any mithai.');
  await expect(page.locator('#scores')).toContainText('Played0');

  const won = winningMoves(packOf('mithai'), DAY);
  await tap(frame, won.moves);
  await expect(frame.locator('#says')).toContainText(`Four words. You got past me ${won.score} times.`);
  await expect(frame.locator('.tally li')).toHaveCount(4);
  await expect(page.locator('#scores')).toHaveText(`Played1Won1Streak1Best${won.score}`);
  await expect(page.locator('#feed li').last()).toContainText('varjit:end');

  await page.reload();
  await expect(frame.locator('#says')).toContainText('You have beaten me today.');
  await expect(page.locator('#scores')).toHaveText(`Played1Won1Streak1Best${won.score}`);
  expect(errors).toEqual([]);
});

test('a missed day ends the streak', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('varjit-scores', JSON.stringify({
    '2026-12-27': { won: true, score: 9 }, '2026-12-28': { won: true, score: 12 },
  })));
  await page.goto('/Projects/Varjit/');
  await expect(page.locator('#scores')).toHaveText('Played2Won2Streak0Best12');
});

test('the code shown under Keep score is the code that runs', async ({ page }) => {
  await page.goto('/Projects/Varjit/');
  const [shown, runs] = await page.evaluate(() => [
    document.getElementById('scoreboard-source').textContent, document.getElementById('scoreboard').textContent.trim()]);
  expect(shown).toBe(runs);
  expect(shown).toContain('varjit:end');
});

test('a forbidden key is refused, and the rest of a fast word does not cost lamps', async ({ page }) => {
  await page.goto('/Projects/Varjit/play.html');
  const forbidden = await page.locator('#signLetter').textContent();
  await page.keyboard.type(`${forbidden}XQ`);
  await expect(page.locator('#says')).toHaveText(new RegExp(`${forbidden} is forbidden\\.`));
  await expect(page.locator('#lamps')).toHaveAttribute('aria-label', '3 lamps lit');
  await expect(page.locator(`.key[data-letter=${forbidden}]`)).toHaveAttribute('aria-label', `${forbidden}, forbidden`);
});

test('dead ends and giving up cost lamps; the third ends the game and says why', async ({ page }) => {
  await page.goto('/Projects/Varjit/play.html');
  await page.keyboard.press('x');
  await expect(page.locator('#says')).toContainText('I know no mithai that starts with X. That cost you a lamp.');
  await page.waitForTimeout(550);
  await page.locator('#giveUp').click();
  await expect(page.locator('#says')).toContainText('You could have said');
  await page.locator('#giveUp').click();
  await expect(page.locator('#says')).toContainText('That was your last lamp. You got past me 0 times.');
  await expect(page.locator('.lamp.is-out')).toHaveCount(3);
  await expect(page.locator('#tally')).toContainText('No words this time');
  await page.getByRole('button', { name: 'Country' }).click();
  await expect(page.locator('#says')).toContainText('Spell any country.');
  await expect(page.locator('.lamp.is-out')).toHaveCount(0);
});

test('Enter never types a clicked key again', async ({ page }) => {
  await page.goto('/Projects/Varjit/play.html');
  const [letter] = winningMoves(packOf('mithai'), DAY).moves;
  await page.locator(`.key[data-letter=${letter}]`).click();
  await page.keyboard.press('Enter');
  await expect(page.locator('#word')).toHaveAttribute('aria-label', `Spelled so far: ${letter}`);
  await expect(page.locator('#lamps')).toHaveAttribute('aria-label', '3 lamps lit');
});

test('the longest names stay on the board', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  const words = ['Democratic Republic of the Congo', 'Dominica', 'Benin'];
  const pack = encodeURIComponent(JSON.stringify({ name: 'Long', words }));
  await page.goto(`/Projects/Varjit/play.html#pack=${pack}`);
  const game = start(makePack({ name: 'Long', words }), { seed: DAY });
  if (game.ban.letter === 'D') await page.keyboard.type('BENIN', { delay: 20 });
  await page.keyboard.type('DEMOCRATICREPUBLICOFTHECONG', { delay: 5 });
  await expect(page.locator('#word .cell')).toHaveCount(28);
  const [letters, board] = await page.evaluate(() => ['.letters', '#board'].map((s) => document.querySelector(s).getBoundingClientRect().width));
  expect(letters).toBeLessThanOrEqual(board);
});

const host = (tags) => `http://localhost:8765/tests/fixtures/varjit-host.html?tags=${encodeURIComponent(JSON.stringify(tags))}`;

test('the tag works on another site: events, own words, share link, and a score a server can check', async ({ page }) => {
  const errors = watch(page);
  const requests = [];
  page.on('request', (r) => requests.push(new URL(r.url()).host));
  const own = { name: 'Board game', words: ['ludo', 'carrom', 'chess, shatranj', 'scrabble', 'pachisi, chaupar', 'monopoly'] };
  await page.goto(host([{ id: 'a', attributes: { 'share-url': 'https://example.com/games' }, pack: own }]));
  const frame = page.frameLocator('#a iframe');
  await expect(frame.locator('#says')).toContainText('Spell any board game.');

  const pack = makePack(own);
  await tap(frame, winningMoves(pack, DAY).moves);
  await expect.poll(() => page.evaluate(() => heard.at(-1).type)).toBe('end');
  const heard = await page.evaluate(() => heard);
  expect(heard[0].type).toBe('ready');
  expect(heard.filter(({ type }) => type === 'word')).toHaveLength(4);
  const end = heard.at(-1).detail;
  expect(end).toMatchObject({ v: 1, topic: 'custom', name: 'Board game', date: DAY, day: 1, seed: DAY, mode: 'daily', won: true, lamps: 3 });
  expect(end.share).toContain('https://example.com/games');
  expect(end.share).not.toContain('navajitd.github.io');
  expect(replay(pack, end)).toMatchObject({ valid: true, over: true, won: true, score: end.score });

  // The frame takes the height of the game, and nothing goes to a third party.
  const [outer, inner] = [await page.locator('#a iframe').boundingBox(), await frame.locator('#room').boundingBox()];
  expect(Math.abs(outer.height - inner.height)).toBeLessThan(2);
  expect([...new Set(requests)].sort()).toEqual(['127.0.0.1:8765', 'localhost:8765']);
  expect(errors).toEqual([]);
});

test('Share copies the result from inside another site’s frame', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: BASE });
  await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: 'http://localhost:8765' });
  await page.goto(host([{ id: 'a' }]));
  const frame = page.frameLocator('#a iframe');
  const won = winningMoves(packOf('mithai'), DAY);
  await tap(frame, won.moves);
  await frame.locator('#share').click();
  await expect(frame.locator('#share')).toHaveText('Copied');
  const text = await page.evaluate(() => navigator.clipboard.readText());
  expect(text.split('\n')[0]).toBe('Varjit No. 1: Mithai');
  expect(text).toContain(`Got past her ${won.score} times 🪔🪔🪔`);
  expect(text.match(/🚫/gu)).toHaveLength(won.score);
  for (const word of won.words) expect(text).not.toContain(word.spelled);
});

test('changing an attribute loads that game; two tags on a page do not hear each other', async ({ page }) => {
  await page.goto(host([{ id: 'a', attributes: { topic: 'country', theme: 'plain' } }, { id: 'b', attributes: { topic: 'animal' } }]));
  const [a, b] = ['#a', '#b'].map((id) => page.frameLocator(`${id} iframe`));
  await expect(a.locator('body')).toHaveClass(/is-plain/);
  await expect(b.locator('#says')).toContainText('Spell any animal');
  await tap(a, winningMoves(packOf('country'), DAY).moves[0]);
  const letters = () => page.evaluate(() => heard.filter((h) => h.type === 'letter').map((h) => h.id).join());
  await expect.poll(letters).toBe('a');

  await page.evaluate(() => document.getElementById('a').setAttribute('topic', 'dish'));
  await expect(a.locator('#says')).toContainText('Spell any Indian dish');
});

for (const kinds of [['rn'], ['window'], ['ios'], ['window', 'ios']]) { // the last is Flutter on iOS
  test(`a mobile web view gets every message once, as JSON text: ${kinds.join(' and ')}`, async ({ page }) => {
    await page.addInitScript((kinds) => {
      window.got = [];
      const handler = { postMessage: (text) => window.got.push(JSON.parse(text)) };
      if (kinds.includes('rn')) window.ReactNativeWebView = handler;
      if (kinds.includes('window')) window.Varjit = handler;
      if (kinds.includes('ios')) window.webkit = { messageHandlers: { varjit: handler } };
    }, kinds);
    await page.goto('/Projects/Varjit/play.html?embed');
    await page.keyboard.press(winningMoves(packOf('mithai'), DAY).moves[0]);
    const got = await page.evaluate(() => window.got);
    for (const { source } of got) expect(source).toBe('varjit');
    for (const type of ['ready', 'letter']) expect(got.filter((m) => m.type === type), type).toHaveLength(1);
  });
}

test('blocked storage does not stop the game', async ({ page }) => {
  const errors = watch(page);
  await page.addInitScript(() => Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('denied', 'SecurityError'); } }));
  await page.goto('/Projects/Varjit/play.html');
  await page.keyboard.press(winningMoves(packOf('mithai'), DAY).moves[0]);
  await expect(page.locator('#word .cell')).toHaveCount(2);
  expect(errors).toEqual([]);
});

for (const width of [320, 390, 768, 1440]) {
  test(`nothing runs off the side at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.goto('/Projects/Varjit/');
    const frame = page.frameLocator('#game iframe');
    await expect(frame.locator('#says')).toContainText('Spell any mithai.');
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    expect(await frame.locator('html').evaluate((html) => html.scrollWidth - html.clientWidth)).toBeLessThanOrEqual(0);
  });
}
