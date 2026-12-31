// Every page opens on a phone and a desktop without an error, a missing file
// or sideways scrolling, and shows what it is for. No other site is contacted.
import { test, expect } from '@playwright/test';

test.use({ serviceWorkers: 'block' });

const PAGES = {
  '/': 'Navajit',
  '/projects.html': 'Projects',
  '/blog.html': 'Blog',
  '/blog-post.html': '',
  '/404.html': 'not found',
  '/admin.html': 'Google',
  '/Projects/MyExpenses/expenses.html': 'Google',
  '/Projects/HealThee/health.html': 'Google',
  '/Projects/ArchiHelp/planner.html': 'ArchiHelp',
  '/Projects/Playground/': 'Playground',
  '/Projects/Playground/betaal/': 'Vikram',
  '/Projects/Playground/kumir-danga/': 'Kumir Danga',
  '/Projects/Playground/barsega/': 'Will it rain',
  '/Projects/Playground/na-sakhi/': 'Na Sakhi',
  '/Projects/Varjit/': 'Varjit',
  '/Projects/Varjit/play.html': 'mithai|city|animal|dish|country|produce|instrument',
  '/Projects/quiz-scoring.html': 'Quiz',
  '/Projects/whatsapp-scheduler.html': 'WhatsApp',
  '/Projects/Sketches/letter-hunt.html': 'Letter Hunt',
};
const SIZES = { phone: { width: 360, height: 740 }, desktop: { width: 1280, height: 800 } };

async function watch(page) {
  const problems = [];
  page.on('pageerror', e => problems.push(e.message));
  page.on('response', r => { if (r.status() >= 400 && r.url().startsWith('http://127.0.0.1:8765')) problems.push(`${r.status()} ${r.url()}`); });
  await page.route(url => url.hostname !== '127.0.0.1', route => route.abort());
  return problems;
}

for (const [path, text] of Object.entries(PAGES)) {
  for (const [size, viewport] of Object.entries(SIZES)) {
    test(`${path} on a ${size}`, async ({ page }) => {
      await page.setViewportSize(viewport);
      const problems = await watch(page);
      await page.goto(path, { waitUntil: 'load' });
      await expect(page).toHaveTitle(/\S/);
      await expect.poll(() => page.evaluate(() => document.body.innerText)).toMatch(new RegExp(text, 'i'));
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), 'pixels past the right edge').toBeLessThanOrEqual(0);
      expect(problems).toEqual([]);
    });
  }
}

test('recipes.html leads to the blog', async ({ page }) => {
  await watch(page);
  await page.goto('/recipes.html');
  await page.waitForURL(/blog/);
});

test('every link on the home and projects pages that stays here opens', async ({ page, request }) => {
  await watch(page);
  for (const path of ['/', '/projects.html']) {
    await page.goto(path);
    const links = await page.$$eval('a[href]', all => all.map(a => a.href.replace('https://navajitd.github.io', location.origin)).filter(h => h.startsWith(location.origin)));
    expect(links.length).toBeGreaterThan(0);
    for (const link of new Set(links.map(l => l.split('#')[0]))) {
      if (/\/(blog|recipes)\/[^/]+/.test(link)) continue; // built from the posts at deploy
      expect((await request.get(link)).status(), `${path} → ${link}`).toBe(200);
    }
  }
});
