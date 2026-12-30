// HealThee offline and on two devices: logging adds to a day, and never replaces
// what the app has not seen. With the real Firebase SDK and rules.
import { test, expect } from '@playwright/test';
import { liveApp } from './_live-firebase.js';

const PROFILE = { height: 170, gender: 'male', weightGoal: 'lose', weightGoalRate: 0.5, exerciseGoal: 5, trackTrends: true, onboardingComplete: true, customSkincare: [], customHaircare: [], customSupplements: [] };
const NOW = '2026-08-04T12:00:00', TODAY = '2026-08-04';
const UNSEEN = '2026-07-22'; // the app fetches this week by itself, so not one of its days
const food = (id, name, addedAt) => ({ id, name, cal: 300, protein: 10, carbs: 40, fat: 8, fiber: 3, meal: 'Lunch', micros: {}, addedAt, deletedAt: '' });
const FULL = {
  foods: [food('f1', 'Poha', '2026-07-22T03:00:00.000Z'), food('f2', 'Dal', '2026-07-22T08:00:00.000Z')],
  waterLogs: [{ id: 'w1', ml: 1000, ts: 1, deletedAt: '' }], water: 1000,
  body: { weight: 70, bodyFat: 18, waist: null, shoulders: null, hips: 95, skeletalMuscle: null, visceralFat: null },
  sleep: { bedtime: '22:30', wakeup: '06:30', hours: 8 },
  supplementChecks: { d3: { v: true, ts: 1 } },
  chatHistory: [{ role: 'user', text: 'yes' }, { role: 'assistant', text: 'Good.' }],
  rev: 7, updatedAt: '2026-08-03T18:00:00.000Z',
};
const SYNC = { timeout: 20000 };
const active = list => (list || []).filter(x => !x.deletedAt);
const names = day => active(day.foods).map(f => f.name).sort();
const ml = day => active(day.waterLogs).map(l => l.ml).sort((a, b) => a - b);

// A device signed in as Alice, whose account and `days` exist.
async function open(app, browser, days = {}) {
  const device = await app.device(browser, 'alice', { signIn: false, today: NOW });
  device.uid = await device.signIn(undefined, async uid => {
    if (await app.stored(`users/${uid}`)) return;
    await app.store({ [`users/${uid}`]: { profile: PROFILE }, 'metadata/stats': { userCount: 1 }, ...Object.fromEntries(Object.entries(days).map(([date, day]) => [`users/${uid}/days/${date}`, day])) });
  });
  await expect(device.page.locator('#dateLabel')).toContainText('Today');
  return { ...device, day: async date => (await app.stored(`users/${device.uid}/days/${date}`)) || {} };
}
const run = (device, action, arg) => device.page.evaluate(action, arg);
const saved = device => run(device, () => { flushSave(); return firebase.firestore().waitForPendingWrites(); });
const water = device => device.page.locator('.water-head');

let app;
test.beforeEach(async () => { app = await liveApp('healthee'); });

test('logging on a day that could not be loaded adds to it', async ({ browser }) => {
  const phone = await open(app, browser, { [UNSEEN]: FULL });
  await phone.context.setOffline(true);
  await run(phone, date => loadDay(date), UNSEEN);
  await run(phone, () => { addWater(250); addFood({ name: 'Idli', cal: 150, meal: 'Breakfast' }); toggleSupp('zinc'); });
  await expect(water(phone)).toContainText('0.3 /');

  await phone.context.setOffline(false);
  await expect.poll(async () => names(await phone.day(UNSEEN)), SYNC).toEqual(['Dal', 'Idli', 'Poha']);
  const day = await phone.day(UNSEEN);
  expect(ml(day)).toEqual([250, 1000]);
  expect(day.water).toBe(1250);
  expect(day.body).toEqual(FULL.body);
  expect(day.sleep).toEqual(FULL.sleep);
  expect(day.chatHistory).toEqual(FULL.chatHistory);
  expect(Object.keys(day.supplementChecks).sort()).toEqual(['d3', 'zinc']);
  // And the screen catches up by itself.
  await expect(water(phone)).toContainText('1.3 /', SYNC);
  await expect(phone.page.locator('#tabContent')).toContainText('Poha');
  expect(phone.errors).toEqual([]);
});

test('a day that is not up to date says so, until it is', async ({ browser }) => {
  const phone = await open(app, browser, { [TODAY]: FULL, [UNSEEN]: FULL });
  const notice = phone.page.locator('#dayNotice');
  await expect(notice).toBeHidden();
  await phone.context.setOffline(true);
  await run(phone, date => loadDay(date), UNSEEN);
  await expect(notice).toContainText('may be missing');
  await run(phone, date => loadDay(date), TODAY); // from what the device has
  await expect(phone.page.locator('#tabContent')).toContainText('Poha');
  await expect(notice).toBeVisible();
  await phone.context.setOffline(false);
  await expect(notice).toBeHidden(SYNC);
});

test('one measurement on a day that could not be loaded leaves the others', async ({ browser }) => {
  const phone = await open(app, browser, { [UNSEEN]: FULL });
  await phone.context.setOffline(true);
  await run(phone, date => loadDay(date), UNSEEN);
  await run(phone, () => switchTab('well'));
  await phone.page.fill('#bWeight', '69.5');
  await run(phone, () => saveBody());
  await phone.context.setOffline(false);
  await expect.poll(async () => (await phone.day(UNSEEN)).body, SYNC).toEqual({ ...FULL.body, weight: 69.5 });
  expect(names(await phone.day(UNSEEN))).toEqual(['Dal', 'Poha']);
});

test('two devices log on the same day, one of them offline: both entries stay', async ({ browser }) => {
  const phone = await open(app, browser), laptop = await open(app, browser);
  await phone.context.setOffline(true);
  await run(phone, () => { addFood({ name: 'Lunch thali', cal: 700, meal: 'Lunch' }); addWater(250); });
  await run(laptop, () => { addFood({ name: 'Banana', cal: 100, meal: 'Snack' }); addWater(500); });
  await saved(laptop);
  await phone.context.setOffline(false);
  await expect.poll(async () => names(await laptop.day(TODAY)), SYNC).toEqual(['Banana', 'Lunch thali']);
  const day = await laptop.day(TODAY);
  expect(ml(day)).toEqual([250, 500]);
  expect(day.water).toBe(750);
});

test('two devices online: the one with an older copy of the day replaces nothing', async ({ browser }) => {
  const phone = await open(app, browser, { [TODAY]: FULL }), laptop = await open(app, browser);
  await run(laptop, () => { addWater(500); dayData.body = { ...dayData.body, weight: 71 }; commitDay(); });
  await saved(laptop);
  await run(phone, () => { addWater(250); });
  await saved(phone);
  const day = await phone.day(TODAY);
  expect(ml(day)).toEqual([250, 500, 1000]);
  expect(day.body.weight).toBe(71);
});

test('a food changed on one device and removed on another is removed, once', async ({ browser }) => {
  const phone = await open(app, browser, { [TODAY]: FULL }), laptop = await open(app, browser);
  for (const { page } of [phone, laptop]) page.on('dialog', d => d.accept());
  await run(phone, () => { removeFood('f1'); });
  await saved(phone);
  await run(laptop, () => { dayData.foods = dayData.foods.map(f => (f.id === 'f1' ? { ...f, name: 'Poha, large' } : f)); commitDay(); });
  await saved(laptop);
  await phone.page.reload();
  await expect(phone.page.locator('#tabContent')).toContainText('Dal');
  expect(await run(phone, () => activeItems(__htDay().foods).map(f => f.name))).toEqual(['Dal']);
});

test('a food changed twice, and by both devices, is there once', async ({ browser }) => {
  const phone = await open(app, browser, { [TODAY]: FULL }), laptop = await open(app, browser);
  const rename = name => { dayData.foods = dayData.foods.map(f => (f.id === 'f1' ? { ...f, name } : f)); commitDay(); };
  await run(phone, rename, 'Poha 1'); await saved(phone);
  await run(phone, rename, 'Poha 2'); await saved(phone);
  expect(names(await phone.day(TODAY))).toEqual(['Dal', 'Poha 2']);
  await run(laptop, rename, 'Poha 3'); await saved(laptop);
  await phone.page.reload();
  await expect(phone.page.locator('#tabContent')).toContainText('Dal');
  expect(await run(phone, () => activeItems(__htDay().foods).map(f => f.name))).toEqual(['Poha 3', 'Dal']);
});

test('the same words said twice in the chat are both kept', async ({ browser }) => {
  const phone = await open(app, browser);
  await run(phone, () => { appendChat('user', 'yes'); appendChat('assistant', 'Noted.'); }); await saved(phone);
  await run(phone, () => appendChat('user', 'yes')); await saved(phone);
  expect((await phone.day(TODAY)).chatHistory.map(m => m.text)).toEqual(['yes', 'Noted.', 'yes']);
});
