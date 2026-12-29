// MyExpenses from sign-in to deleting the account, with the real Firebase SDK,
// rules and AI proxy on the local emulators.
import { test, expect } from '@playwright/test';
import { liveApp } from './_live-firebase.js';

let app;
test.beforeEach(async () => { app = await liveApp('myexpenses'); });

async function onboard(page) {
  await expect(page.locator('#onboardingScreen')).toBeVisible();
  for (const chip of ['Cash', 'GPay UPI', 'Groceries', 'Eating out']) await page.locator('#onboardingScreen').getByText(chip, { exact: true }).first().click();
  await page.click('#onboardSaveBtn');
  await expect(page.locator('#mainApp')).toBeVisible();
}

async function add(page, name, amount, date) {
  await page.evaluate(() => openFormSheet());
  await page.fill('#expName', name);
  await page.fill('#expAmount', String(amount));
  if (date) await page.fill('#expDate', date);
  await page.click('#submitBtn');
  await expect(names(page).first()).toBeVisible();
}
const names = page => page.locator('#recentList .recent-item-name');
const reopen = async page => { await page.reload(); await expect(page.locator('#mainApp')).toBeVisible(); await expect(names(page).first()).toBeVisible(); };
// Loading has finished (it goes on after the first list is on screen).
const loaded = page => expect.poll(() => page.evaluate(() => _sync?.ready)).toBe(true);
const serverReads = page => page.evaluate(() => window.__serverReads);
const expenses = async uid => Object.values(await app.stored(`users/${uid}/expenses`));

test('first sign-in, onboarding, an expense, and it is there next time', async ({ browser }) => {
  const { page, uid, errors } = await app.device(browser, 'alice');
  await onboard(page);
  expect(await app.stored('metadata/stats')).toEqual({ userCount: 1 });
  await add(page, 'Chai & <samosa>', 40.5);
  await expect.poll(async () => (await expenses(uid)).length).toBe(1);
  expect((await expenses(uid))[0]).toMatchObject({ expenseName: 'Chai & <samosa>', amount: 40.5, shared: 'No' });
  await reopen(page);
  await expect(names(page)).toHaveText(['Chai & <samosa>']);
  expect(errors).toEqual([]);
});

test('opening the app again reads nothing that is already on the device', async ({ browser }) => {
  const { page, uid } = await app.device(browser, 'alice');
  await onboard(page);
  await loaded(page);
  for (const [name, date] of [['One', '2026-01-05'], ['Two', '2026-02-05'], ['Three', '2026-02-06']]) await add(page, name, 10, date);
  await expect.poll(async () => (await expenses(uid)).length).toBe(3);
  await reopen(page);
  await loaded(page);
  await expect(names(page)).toHaveText(['Three', 'Two', 'One']);
  expect(await serverReads(page)).toBe(0);

  // After a week it checks everything once.
  await page.evaluate(() => { const kept = readStored('expenseSync'); writeStored('expenseSync', { ...kept, loadedAt: kept.loadedAt - 8 * 864e5 }); });
  await reopen(page);
  await loaded(page);
  expect(await serverReads(page)).toBe(3);
  await reopen(page);
  await loaded(page);
  expect(await serverReads(page)).toBe(0);
});

test('another device\'s adds, edits and deletes arrive, reading only their months', async ({ browser }) => {
  const phone = await app.device(browser, 'alice');
  await onboard(phone.page);
  await loaded(phone.page);
  for (const [name, date] of [['Jan', '2026-01-05'], ['Feb A', '2026-02-05'], ['Feb B', '2026-02-06'], ['Mar', '2026-03-05']]) await add(phone.page, name, 10, date);
  await expect.poll(async () => (await expenses(phone.uid)).length).toBe(4);

  const laptop = await app.device(browser, 'alice');
  await expect(names(laptop.page)).toHaveText(['Mar', 'Feb B', 'Feb A', 'Jan']);
  await loaded(laptop.page);
  const change = (name, action) => laptop.page.evaluate(([name, action]) => {
    openEditModal(allExpenses.find(e => e.expenseName === name).id);
    if (action === 'delete') { deleteExpenseFromModal(); return; }
    document.getElementById('editExpName').value = 'Feb, moved to April';
    document.getElementById('editExpDate').value = '2026-04-01';
    saveEditedExpense();
  }, [name, action]);
  await change('Feb A', 'move');
  await change('Mar', 'delete');
  await add(laptop.page, 'April', 5, '2026-04-02');
  await expect.poll(async () => (await expenses(phone.uid)).map(e => e.expenseName).sort()).toEqual(['April', 'Feb B', 'Feb, moved to April', 'Jan']);

  await reopen(phone.page);
  await expect(names(phone.page)).toHaveText(['April', 'Feb, moved to April', 'Feb B', 'Jan']);
  await loaded(phone.page);
  expect(await serverReads(phone.page)).toBe(3); // February's one and April's two; not January's
  await reopen(phone.page);
  await loaded(phone.page);
  await expect(names(phone.page)).toHaveText(['April', 'Feb, moved to April', 'Feb B', 'Jan']);
  expect(await serverReads(phone.page)).toBe(0);
});

test('devices that both added since they last met end up the same', async ({ browser }) => {
  const a = await app.device(browser, 'alice');
  await onboard(a.page);
  await loaded(a.page);
  await add(a.page, 'Shared', 1, '2026-05-01');
  await expect.poll(async () => (await expenses(a.uid)).length).toBe(1);
  const b = await app.device(browser, 'alice');
  await expect(names(b.page)).toHaveText(['Shared']);
  await loaded(b.page);
  await add(b.page, 'From B', 1, '2026-05-03');
  await add(a.page, 'From A', 1, '2026-05-02');
  await expect.poll(async () => (await expenses(a.uid)).length).toBe(3);
  for (const { page } of [a, b]) {
    await reopen(page);
    await expect(names(page)).toHaveText(['From B', 'From A', 'Shared']);
  }
});

test('an expense added offline is stored once back online', async ({ browser }) => {
  const { page, context, uid } = await app.device(browser, 'alice');
  await onboard(page);
  await context.setOffline(true);
  await add(page, 'On the train', 60);
  await expect(names(page)).toHaveText(['On the train']);
  expect(await expenses(uid)).toEqual([]);
  await context.setOffline(false);
  await expect.poll(async () => (await expenses(uid)).map(e => e.expenseName), { timeout: 20000 }).toEqual(['On the train']);
});

test('one person never sees another\'s expenses, even on the same browser', async ({ browser }) => {
  const { page, signIn } = await app.device(browser, 'alice');
  await onboard(page);
  await add(page, 'Secret', 100);
  await page.evaluate(() => signOut());
  await expect(page.locator('#loginScreen')).toBeVisible();
  await signIn('bob');
  await onboard(page);
  await expect(page.locator('#recentList')).not.toContainText('Secret');
  await add(page, 'Bob\'s', 1);
  await expect(names(page)).toHaveText(['Bob\'s']);
});

test('deleting the account removes everything and frees the place', async ({ browser }) => {
  const { page, uid } = await app.device(browser, 'alice');
  await onboard(page);
  await add(page, 'Gone', 1);
  await expect.poll(async () => (await expenses(uid)).length).toBe(1);
  await page.evaluate(() => openDeleteModal());
  await page.fill('#deleteConfirmInput', 'DELETE');
  await page.click('#deleteConfirmBtn');
  await expect(page.locator('#loginScreen')).toBeVisible();
  expect(await expenses(uid)).toEqual([]);
  expect(await app.stored(`users/${uid}`)).toBeNull();
  expect(await app.stored('metadata/stats')).toEqual({ userCount: 0 });
});

test('text is read by the AI proxy, for a signed-in user only', async ({ browser }) => {
  const { page, aiStatuses } = await app.device(browser, 'alice', {
    ai: ({ messages }) => { expect(messages.at(-1).content).toContain('auto 120'); return { expense_name: 'Auto', amount: 120, category: 'Transport' }; },
  });
  const ask = () => page.evaluate(() => requestLLM({ prompt: 'auto 120', model: 'llama-3.1-8b-instant' }).catch(e => e.message));
  expect(await ask()).toMatchObject({ expense_name: 'Auto', amount: 120 });
  await page.evaluate(() => signOut());
  await expect(page.locator('#loginScreen')).toBeVisible();
  expect(await ask()).toBe('Sign in to use the AI');
  expect(aiStatuses).toEqual([200, 401]);
});
