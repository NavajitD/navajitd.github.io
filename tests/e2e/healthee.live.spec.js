// HealThee from sign-in to deleting the account, with the real Firebase SDK,
// rules and AI proxy on the local emulators.
import { test, expect } from '@playwright/test';
import { liveApp } from './_live-firebase.js';

const PROFILE = { height: 170, gender: 'male', weightGoal: 'lose', weightGoalRate: 0.5, exerciseGoal: 5, trackTrends: true, onboardingComplete: true, customSkincare: [], customHaircare: [], customSupplements: [] };
const today = page => page.evaluate(() => todayStr());
const active = list => (list || []).filter(x => !x.deletedAt);

// Signs `who` in on a device; the first time, with a finished profile.
async function open(app, browser, who, options = {}) {
  const device = await app.device(browser, who, { ...options, signIn: false });
  device.uid = await device.signIn(undefined, async uid => {
    if (!await app.stored(`users/${uid}`)) await app.store({ [`users/${uid}`]: { profile: PROFILE }, 'metadata/stats': { userCount: 1 } });
  });
  await expect(device.page.locator('#dateLabel')).toContainText('Today');
  const day = `users/${device.uid}/days/${await today(device.page)}`;
  return { ...device, day: async () => (await app.stored(day)) || {} };
}
const water = page => page.locator('.water-head');

let app;
test.beforeEach(async () => { app = await liveApp('healthee'); });

test('first sign-in and onboarding, and the app next time', async ({ browser }) => {
  const { page, uid, errors } = await app.device(browser, 'alice');
  await page.fill('#obHeight', '180');
  await page.fill('#obWeight', '75.5');
  await page.click('.ob-gender-btn:has-text("Female")');
  await page.click('text=Next');
  await page.click('text=Next');
  await page.click('.profile-option:has-text("Gain")');
  await page.click('text=Next');
  await page.click('text=Finish Setup');
  await page.click('text=Let\'s go!');
  await expect(page.locator('#dateLabel')).toContainText('Today');
  expect((await app.stored(`users/${uid}`)).profile).toMatchObject({ height: 180, weight: 75.5, gender: 'female' });
  expect(await app.stored('metadata/stats')).toEqual({ userCount: 1 });
  await page.reload();
  await expect(page.locator('#dateLabel')).toContainText('Today');
  expect(errors).toEqual([]);
});

test('what is logged is there after a reload and on another device', async ({ browser }) => {
  const phone = await open(app, browser, 'alice');
  await phone.page.click('text=+ 250 ml');
  await expect.poll(async () => active((await phone.day()).waterLogs).length).toBe(1);
  await phone.page.reload();
  await expect(water(phone.page)).toContainText('0.3 /');

  const laptop = await open(app, browser, 'alice');
  await expect(water(laptop.page)).toContainText('0.3 /');
  await laptop.page.click('text=+ 250 ml');
  await expect.poll(async () => active((await phone.day()).waterLogs).length).toBe(2);
  await phone.page.reload();
  await expect(water(phone.page)).toContainText('0.5 /');
});

test('logged offline, stored once back online', async ({ browser }) => {
  const { page, context, day } = await open(app, browser, 'alice');
  await context.setOffline(true);
  await page.click('text=+ 250 ml');
  await expect(water(page)).toContainText('0.3 /');
  expect(active((await day()).waterLogs)).toEqual([]);
  await context.setOffline(false);
  await expect.poll(async () => active((await day()).waterLogs).length, { timeout: 20000 }).toBe(1);
});

test('a food estimated by the AI proxy', async ({ browser }) => {
  const { page, day, aiStatuses } = await open(app, browser, 'alice', { ai: () => ({ name: 'Dosa', cal: 250, protein: 6, carbs: 40, fat: 8, fiber: 2, micros: { iron: 1 } }) });
  await page.click('text=+ custom');
  await page.fill('#cfName', 'Dosa');
  await page.locator('#modalContainer .btn-primary').click();
  await expect.poll(async () => active((await day()).foods)).toMatchObject([{ name: 'Dosa', cal: 250 }]);
  expect(new Set(aiStatuses)).toEqual(new Set([200]));
});

test('another person on the same browser starts with nothing of the first', async ({ browser }) => {
  const { page, signIn } = await open(app, browser, 'alice');
  await page.click('text=+ 250 ml');
  await expect(water(page)).toContainText('0.3 /');
  await page.evaluate(() => signOut());
  await expect(page.locator('#loginScreen')).toBeVisible();
  await signIn('bob', uid => app.store({ [`users/${uid}`]: { profile: PROFILE } }));
  await expect(page.locator('#dateLabel')).toContainText('Today');
  await expect(water(page)).toContainText('0.0 /');
});

test('deleting the account removes everything and frees the place', async ({ browser }) => {
  const { page, uid, day } = await open(app, browser, 'alice');
  await page.click('text=+ 250 ml');
  await expect.poll(async () => active((await day()).waterLogs).length).toBe(1);
  await page.evaluate(() => openDeleteModal());
  await page.fill('#deleteConfirmInput', 'DELETE');
  await page.click('#deleteConfirmBtn');
  await expect(page.locator('#loginScreen')).toBeVisible();
  expect(await app.stored(`users/${uid}`)).toBeNull();
  expect(await app.stored(`users/${uid}/days`)).toEqual({});
  expect(await app.stored('metadata/stats')).toEqual({ userCount: 0 });
});
