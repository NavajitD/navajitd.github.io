// End-to-end: both apps open without a network, and neither touches the other's
// cache. Everything goes through the real service workers.
import { test, expect } from '@playwright/test';

const APPS = [
  { name: 'MyExpenses', page: '/Projects/MyExpenses/expenses.html', cache: 'expenses-app', old: 'expense-tracker-v16', probe: 'renderGoals' },
  { name: 'HealThee', page: '/Projects/HealThee/health.html', cache: 'healthee-app', old: 'healthee-v10', probe: 'renderWaterModal' },
];

const cacheNames = page => page.evaluate(() => caches.keys());

// Opens the page and waits until its worker is in charge and has stored the page.
async function install(page, app) {
  await page.goto(app.page, { waitUntil: 'load' });
  await expect.poll(() => page.evaluate(async ({ cache, page }) =>
    !!navigator.serviceWorker.controller && !!await (await caches.open(cache)).match(page), app), { timeout: 20000 }).toBe(true);
}

for (const app of APPS) {
  test(`${app.name} opens offline, with its styles, scripts and SDK`, async ({ page, context }) => {
    await install(page, app);
    await context.setOffline(true);
    await page.goto('about:blank');
    await page.goto(app.page, { waitUntil: 'load' });
    expect(await page.evaluate(probe => [typeof window[probe], typeof toast, typeof firebase, getComputedStyle(document.getElementById('toast')).position], app.probe))
      .toEqual(['function', 'function', 'object', 'fixed']);
    await expect(page.locator('#loginScreen')).toBeVisible({ timeout: 8000 });
  });
}

test('each app replaces its own old cache and leaves every other one alone', async ({ page }) => {
  await page.goto('/404.html');
  await page.evaluate(async names => { for (const name of names) await (await caches.open(name)).put('/x', new Response('x')); },
    [...APPS.map(app => app.old), 'share-incoming-v1', 'archihelp-test']);
  for (const app of APPS) await install(page, app);
  expect((await cacheNames(page)).sort()).toEqual(['archihelp-test', 'expenses-app', 'healthee-app', 'share-incoming-v1']);
});

test('text shared to MyExpenses is kept for the app to pick up', async ({ page }) => {
  await install(page, APPS[0]);
  await page.evaluate(() => {
    const form = document.createElement('form');
    Object.assign(form, { method: 'post', enctype: 'multipart/form-data', action: location.pathname });
    form.innerHTML = '<input name="share_title" value="Paid"><input name="share_text" value="250 to Swiggy">';
    document.body.append(form);
    form.submit();
  });
  await page.waitForURL(/incoming-share=1/);
  expect(await page.evaluate(async () => (await (await caches.open('share-incoming-v1')).match('shared-text')).text())).toBe('Paid 250 to Swiggy');
});
