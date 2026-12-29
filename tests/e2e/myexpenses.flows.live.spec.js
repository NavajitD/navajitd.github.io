// Everything a signed-in user of MyExpenses can do, through the page, against
// the real SDK, rules and AI proxy: entering expenses in every way there is,
// changing and finding them, analytics, the advisor and goals.
import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { liveApp } from './_live-firebase.js';

const PROFILE = {
  paymentMethods: ['Cash', 'GPay UPI', 'Credit card'], creditCards: ['ICICI Sapphiro', 'Tata NeuCard'],
  cardDetails: [{ name: 'ICICI Sapphiro', statementDay: 18, dueDay: 5, last4: '1234' }, { name: 'Tata NeuCard', statementDay: 10, dueDay: 28, last4: '9876' }],
  categories: ['Groceries', 'Eating out', 'Auto/Cab', 'Gift', 'Rent/Maintenance'],
  themes: { 'Cost of living': ['Groceries', 'Rent/Maintenance'], 'Going out': ['Eating out'] },
};
const PHOTO = fileURLToPath(new URL('../fixtures/archihelp/trace-sample.png', import.meta.url));
const TODAY = '2026-11-20T10:00:00+05:30';

test.use({ timezoneId: 'Asia/Kolkata' });

// Signed in with the profile above and the given expenses:
// { id: ['Name', 'YYYY-MM-DD', amount, category, payment, extra] }.
async function open(browser, { expenses = {}, profile = {}, ai, init, today = TODAY } = {}) {
  const app = await liveApp('myexpenses');
  const device = await app.device(browser, 'alice', { ai, init, signIn: false, today });
  const uid = device.uid = await device.signIn(undefined, id => app.store({
    [`users/${id}`]: { ...PROFILE, ...profile }, 'metadata/stats': { userCount: 1 },
    ...Object.fromEntries(Object.entries(expenses).map(([key, [expenseName, day, amount, category = 'Groceries', paymentMethod = 'Cash', extra]]) =>
      [`users/${id}/expenses/${key}`, { expenseName, category, amount, originalAmount: amount, date: new Date(day + 'T00:00:00+05:30'), paymentMethod, shared: 'No', billingCycle: '', ...extra }])),
  }));
  await expect(device.page.locator('#mainApp')).toBeVisible();
  if (Object.keys(expenses).length) await expect(device.page.locator('#recentList .recent-item').first()).toBeVisible();
  return { ...device, stored: async () => Object.values(await app.stored(`users/${uid}/expenses`)), user: () => app.stored(`users/${uid}`) };
}
const names = page => page.locator('#recentList .recent-item-name');
const day = timestamp => new Date(timestamp.toDate().getTime() + 5.5 * 36e5).toISOString().slice(0, 10);

test.describe('entering an expense', () => {
  test('the form: card, billing cycle and a split bill', async ({ browser }) => {
    const { page, stored, errors } = await open(browser);
    await page.click('#arcForm', { force: true });
    await page.fill('#expName', 'Dinner');
    await page.fill('#expAmount', '900');
    await page.fill('#expDate', '2026-11-19');
    await page.selectOption('#expCategory', 'Eating out');
    await page.selectOption('#expPayment', 'Credit card');
    await page.locator('#cardPickerRadios label', { hasText: 'ICICI Sapphiro' }).click();
    await expect(page.locator('#billingInfo')).toContainText(/\w/);
    await page.locator('#expShared').check({ force: true });
    await page.fill('#splitCount', '3');
    await expect(page.locator('#splitInfo')).toHaveText('₹900.00 ÷ 3 = ₹300.00');
    await page.click('#submitBtn');
    await expect(page.locator('#expenseSheet')).not.toHaveClass(/show/);
    await expect(names(page)).toHaveText(['Dinner']);
    await expect.poll(async () => (await stored()).length).toBe(1);
    const [saved] = await stored();
    expect(saved).toMatchObject({ expenseName: 'Dinner', amount: 300, originalAmount: 900, category: 'Eating out', paymentMethod: 'CC - ICICI Sapphiro', shared: 'Yes', splitBetween: 3, splitAmount: 300, month: 'November', year: 2026 });
    expect(day(saved.date)).toBe('2026-11-19');
    expect(saved.billingCycle).not.toBe('');
    expect(errors).toEqual([]);
  });

  test('the form refuses an expense without name, amount or date', async ({ browser }) => {
    const { page, stored } = await open(browser);
    await page.click('#arcForm', { force: true });
    for (const [id, value, message] of [['#expName', '', 'Enter an expense name'], ['#expName', 'Tea', 'Enter a valid amount'], ['#expAmount', '-5', 'Enter a valid amount']]) {
      await page.fill(id, value);
      await page.click('#submitBtn');
      await expect(page.locator('#toast')).toHaveText(message);
    }
    await page.fill('#expAmount', '5');
    await page.fill('#expDate', '');
    await page.click('#submitBtn');
    await expect(page.locator('#toast')).toHaveText('Select a date');
    expect(await stored()).toEqual([]);
  });

  test('pasted text fills the form; the last four digits find the card', async ({ browser }) => {
    const asked = [];
    const { page, stored } = await open(browser, { ai: request => { asked.push(request); return { name: 'Blinkit', amount: 432, date: '2026-11-18', category: 'groceries', paymentMethod: 'Credit card' }; } });
    await page.click('#arcPaste', { force: true });
    await page.click('#parsePasteBtn');
    await expect(page.locator('#captureStatus')).toHaveText('Paste some text first');
    await page.fill('#pasteInput', 'Rs 432 spent at BLINKIT using card ending 9876');
    await page.click('#parsePasteBtn');
    await expect(page.locator('#expenseSheet')).toHaveClass(/show/);
    await expect(page.locator('#expName')).toHaveValue('Blinkit');
    await expect(page.locator('#expDate')).toHaveValue('2026-11-18');
    await expect(page.locator('#expCategory')).toHaveValue('Groceries');
    await expect(page.locator('#cardPickerRadios input:checked')).toHaveValue('Tata NeuCard');
    await page.click('#submitBtn');
    await expect.poll(async () => (await stored())[0]?.paymentMethod).toBe('CC - Tata NeuCard');
    expect(asked[0].response_format).toEqual({ type: 'json_object' });
  });

  test('several expenses paid in different ways are reviewed one after the other', async ({ browser }) => {
    const { page, stored } = await open(browser, { ai: () => [{ name: 'Auto', amount: 80, category: 'Auto/Cab', paymentMethod: 'Cash' }, { name: 'Milk', amount: 60, category: 'Groceries', paymentMethod: 'GPay UPI' }] });
    await page.click('#arcPaste', { force: true });
    await page.fill('#pasteInput', 'auto 80 cash, milk 60 gpay');
    await page.click('#parsePasteBtn');
    await expect(page.locator('#expenseSheetTitle')).toHaveText('Expense 1 of 2');
    await expect(page.locator('#expName')).toHaveValue('Auto');
    await page.click('#submitBtn');
    await expect(page.locator('#expenseSheetTitle')).toHaveText('Expense 2 of 2');
    await expect(page.locator('#expName')).toHaveValue('Milk');
    await page.click('#submitBtn');
    await expect(page.locator('#expenseSheet')).not.toHaveClass(/show/);
    await expect.poll(async () => (await stored()).map(e => [e.expenseName, e.paymentMethod].join()).sort()).toEqual(['Auto,Cash', 'Milk,GPay UPI']);
  });

  test('items paid the same way become one expense', async ({ browser }) => {
    const { page } = await open(browser, { ai: () => [{ name: 'Bread', amount: 40, category: 'Groceries', paymentMethod: 'Cash' }, { name: 'Eggs', amount: '90', category: 'Groceries', paymentMethod: 'cash' }] });
    await page.click('#arcPaste', { force: true });
    await page.fill('#pasteInput', 'bread 40 eggs 90 cash');
    await page.click('#parsePasteBtn');
    await expect(page.locator('#expName')).toHaveValue('Bread, Eggs');
    await expect(page.locator('#expAmount')).toHaveValue('130');
  });

  test('a photo of a bill is shrunk and read', async ({ browser }) => {
    const asked = [];
    const { page } = await open(browser, { ai: request => { asked.push(request); return { name: 'Pharmacy', amount: 210 }; } });
    await page.setInputFiles('#imageCapture', PHOTO);
    await expect(page.locator('#expName')).toHaveValue('Pharmacy');
    expect(asked[0].model).toBe('qwen/qwen3.8-27b');
    expect(asked[0].messages.at(-1).content[1].image_url.url).toMatch(/^data:image\/jpeg;base64,/);
  });

  test('when the AI fails, the reason shows and nothing is stored', async ({ browser }) => {
    const { page, stored } = await open(browser, { ai: () => 'sorry, no idea' });
    await page.click('#arcPaste', { force: true });
    await page.fill('#pasteInput', 'hmm');
    await page.click('#parsePasteBtn');
    await expect(page.locator('#captureStatus')).toHaveClass(/error/);
    await expect(page.locator('#parsePasteBtn')).toBeEnabled();
    expect(await stored()).toEqual([]);
  });

  // A microphone the test speaks through: window.__say('text').
  const microphone = () => {
    window.SpeechRecognition = window.webkitSpeechRecognition = class {
      start() { window.__mic = this; setTimeout(() => this.onstart?.()); }
      stop() { setTimeout(() => this.onend?.()); }
      abort() { this.stop(); }
    };
    window.__say = text => {
      const result = Object.assign([{ transcript: text, confidence: 1 }], { isFinal: true });
      window.__mic.onresult({ resultIndex: 0, results: [result] });
    };
    window.__deny = () => { window.__mic.onerror({ error: 'not-allowed' }); window.__mic.onend(); };
  };

  // Forced clicks: the round buttons float up and down.
  test('speaking: tap, talk, tap, and the form is filled', async ({ browser }) => {
    const asked = [];
    const { page } = await open(browser, { init: microphone, ai: request => { asked.push(request.messages.at(-1).content); return { name: 'Chai', amount: 20 }; } });
    await page.locator('#micBtn').click({ force: true });
    await expect(page.locator('#micStatus')).toHaveText('Listening…');
    await page.evaluate(() => window.__say('chai bees rupaye'));
    await expect(page.locator('#micStatus')).toContainText('chai bees rupaye');
    await page.locator('#micBtn').click({ force: true });
    await expect(page.locator('#expName')).toHaveValue('Chai');
    expect(asked).toEqual(['chai bees rupaye']);
  });

  test('without permission for the microphone it says how to give it', async ({ browser }) => {
    const { page } = await open(browser, { init: microphone });
    await page.locator('#micBtn').click({ force: true });
    await expect(page.locator('#micStatus')).toHaveText('Listening…');
    await page.evaluate(() => window.__deny());
    await expect(page.locator('#permModalTitle')).toHaveText('Microphone access denied');
    await page.click('.perm-btn-dismiss');
    await expect(page.locator('#permModal')).toBeHidden();
  });

  test('the voice language goes round', async ({ browser }) => {
    const { page } = await open(browser);
    const button = page.locator('#langToggle'), seen = [];
    do { seen.push(await button.textContent()); await button.click(); } while (await button.textContent() !== seen[0]);
    expect(seen).toEqual(await page.evaluate(() => VOICE_LANGS.map(l => l.label)));
  });
});

test.describe('the log', () => {
  const expenses = {
    a: ['Veg, "fresh"', '2026-11-20', 200], b: ['Dinner', '2026-11-19', 700, 'Eating out', 'CC - Tata NeuCard'],
    c: ['Old gift', '2026-10-02', 1500, 'Gift', 'CC - Closed Card'], d: ['Rent', '2026-10-01', 9000, 'Rent/Maintenance', 'GPay UPI'],
  };

  test('days are headed with their total', async ({ browser }) => {
    const { page } = await open(browser, { expenses });
    await expect(names(page)).toHaveText(['Veg, "fresh"', 'Dinner', 'Old gift', 'Rent']);
    await expect(page.locator('.recent-date-header').first()).toContainText('Today');
    await expect(page.locator('.recent-date-header').nth(1)).toContainText('Yesterday');
  });

  test('editing: every field, and a card that no longer exists is kept', async ({ browser }) => {
    const { page, stored } = await open(browser, { expenses });
    await names(page).getByText('Old gift').click();
    await expect(page.locator('#editExpPayment')).toHaveValue('CC - Closed Card');
    await page.fill('#editExpName', 'Gift for Ma');
    await page.fill('#editExpAmount', '1600');
    await page.click('#editSaveBtn');
    await expect(names(page)).toHaveText(['Veg, "fresh"', 'Dinner', 'Gift for Ma', 'Rent']);
    await expect.poll(async () => (await stored()).find(e => e.category === 'Gift')).toMatchObject({ expenseName: 'Gift for Ma', amount: 1600, paymentMethod: 'CC - Closed Card' });
  });

  test('a date filter, and clearing it', async ({ browser }) => {
    const { page } = await open(browser, { expenses });
    await page.click('#logFilterDate');
    await page.click('[data-day="2026-11-19"]');
    await expect(names(page)).toHaveText(['Dinner']);
    await page.click('.log-cal-clear');
    await expect(names(page)).toHaveCount(4);
    await expect(page.locator('#logFilterCal')).toBeHidden();
  });

  test('deleting', async ({ browser }) => {
    const { page, stored } = await open(browser, { expenses });
    await names(page).getByText('Dinner').click();
    await page.click('#editDeleteBtn');
    await expect(names(page)).toHaveText(['Veg, "fresh"', 'Old gift', 'Rent']);
    await expect.poll(async () => (await stored()).length).toBe(3);
  });

  test('a category corrected often enough is suggested from then on', async ({ browser }) => {
    const { page, user } = await open(browser, { expenses: Object.fromEntries([1, 2, 3].map(i => [`k${i}`, ['Kiteworld', `2026-11-1${i}`, 200]])) });
    const needed = await page.evaluate(() => LEARN_THRESHOLD);
    for (let i = 0; i < needed; i++) {
      await names(page).nth(i).click();
      await page.selectOption('#editExpCategory', 'Gift');
      await page.click('#editSaveBtn');
    }
    await expect.poll(async () => (await user()).learnedKeywords?.kiteworld?.Gift).toBe(needed);
    await page.reload();
    await expect(names(page).first()).toBeVisible();
    await page.click('#arcForm', { force: true });
    await page.locator('#expName').pressSequentially('Kiteworld');
    await expect(page.locator('#expCategory')).toHaveValue('Gift');
  });

  test('a month as CSV, quotes and all', async ({ browser }) => {
    const { page } = await open(browser, { expenses });
    const download = page.waitForEvent('download');
    await page.locator('.csv-btn', { hasText: 'Nov 2026' }).click();
    const file = await download;
    expect(file.suggestedFilename()).toBe('expenses-November-2026.csv');
    expect(readFileSync(await file.path(), 'utf8').split('\n')).toEqual([
      '"Date","Expense","Category","Amount","Original Amount","Payment Method","Shared","Billing Cycle"',
      '"2026-11-20","Veg, ""fresh""","Groceries","200","200","Cash","No",""',
      '"2026-11-19","Dinner","Eating out","700","700","CC - Tata NeuCard","No",""',
    ]);
  });
});

test.describe('analytics', () => {
  const expenses = {
    a: ['Veg', '2026-11-20', 200], b: ['Dinner', '2026-11-19', 700, 'Eating out', 'CC - Tata NeuCard'], c: ['Lunch', '2026-11-18', 300, 'Eating out'],
    d: ['Rent', '2026-11-01', 9000, 'Rent/Maintenance', 'GPay UPI'], e: ['Fruit', '2026-11-10', 100], f: ['Old', '2026-10-10', 1000, 'Gift'],
  };
  const DIGEST = '• Eating out leads.\n[SUGGESTIONS]\n• Try to keep Eating out under ₹800';

  test('totals, categories, charts, periods, and the digest', async ({ browser }) => {
    const asked = [];
    const { page, errors } = await open(browser, { expenses, ai: request => { asked.push(request); return DIGEST; } });
    await page.click('[data-section=analytics]');
    const metrics = page.locator('#metricsRow .metric-card');
    await expect(metrics.nth(0)).toContainText('₹10,300');
    await expect(metrics.nth(0)).toContainText('November 2026');
    await expect(metrics.nth(2)).toContainText('Eating out'); // rent is on top, but says nothing
    await expect(page.locator('#categoryTable tr').nth(1)).toContainText('87.4%');
    await expect(page.locator('#autoInsightBody')).toContainText('Eating out leads.');

    for (const [tab, chart, labels] of [['payments', 'chartPayments', 3], ['themes', 'chartThemes', 2]]) {
      await page.click(`.sub-tab-btn[data-panel=${tab}]`);
      await expect(page.locator(`#${chart}`)).toBeVisible();
      expect(await page.evaluate(id => _charts[id].data.labels.length, chart)).toBe(labels);
    }
    await page.selectOption('#filterMonth', 'all');
    await expect(metrics.nth(0)).toContainText('₹11,300');
    await page.selectOption('#filterMonth', '9');
    await expect(metrics.nth(0)).toContainText('October 2026');
    await expect(metrics.nth(0)).toContainText('₹1,000');

    // The same period again: from the cache, unless asked for.
    const count = asked.length;
    await page.click('[data-section=logs]');
    await page.selectOption('#filterMonth', '10', { force: true });
    await page.click('[data-section=analytics]');
    await expect(page.locator('#autoInsightBody')).toContainText('Eating out leads.');
    await page.click('#insightRefresh');
    await expect.poll(() => asked.length).toBeGreaterThan(count);
    expect(errors).toEqual([]);
  });

  test('a suggestion can be pinned and dropped', async ({ browser }) => {
    const { page } = await open(browser, { expenses, ai: () => DIGEST });
    await page.click('[data-section=analytics]');
    await page.locator('#autoInsightBody .pin-suggestion-btn').click();
    await expect(page.locator('#autoInsightBody .pin-suggestion-btn')).toHaveText('✓ Pinned');
    await expect(page.locator('#suggestionsBanner')).toContainText('Try to keep Eating out under ₹800');
    await page.locator('#suggestionsBanner .suggestion-remove').click();
    await expect(page.locator('#suggestionsBanner')).toBeHidden();
  });

  test('the advisor gets the data and the question, and remembers the talk', async ({ browser }) => {
    const asked = [];
    const { page, context } = await open(browser, { expenses, ai: request => { asked.push(request.messages.at(-1).content); return 'You spent ₹1,000 eating out.'; } });
    await page.click('[data-section=analytics]');
    await expect(page.locator('#autoInsightBody')).toContainText('₹1,000');
    asked.length = 0;
    await page.fill('#chatInput', 'How much on eating out?');
    await page.click('#chatSendBtn');
    await expect(page.locator('.chat-msg.assistant')).toHaveText(['You spent ₹1,000 eating out.']);
    expect(asked[0]).toContain('How much on eating out?');
    expect(asked[0]).toContain('Eating out');
    await page.click('text=Biggest savings');
    await expect(page.locator('.chat-msg.assistant')).toHaveCount(2);
    expect(asked[1]).toContain('Previous conversation');
    await context.setOffline(true);
    await page.fill('#chatInput', 'And now?');
    await page.click('#chatSendBtn');
    await expect(page.locator('.chat-msg.assistant').last()).toContainText('internet connection');
    expect(asked).toHaveLength(2);
  });
});

test('a rise is offered as a goal; it is kept, warns, and can be removed', async ({ browser }) => {
  const { page, user } = await open(browser, {
    today: '2026-11-03T10:00:00+05:30',
    expenses: { a: ['x', '2026-08-10', 1000, 'Eating out'], b: ['x', '2026-09-10', 1000, 'Eating out'], c: ['x', '2026-10-10', 1200, 'Eating out'] },
  });
  await page.evaluate(() => closeMonthlySummary());
  await page.locator('#goalsArea button', { hasText: /set|goal|₹/i }).first().click();
  await expect.poll(async () => (await user()).categoryGoals?.['Eating out']?.target).toBe(800);
  await page.evaluate(() => removeGoal(encodeURIComponent('Eating out')));
  await expect.poll(async () => Object.keys((await user()).categoryGoals || {})).toEqual([]);
});

test('a new month opens with a look back, once; an offer can wait', async ({ browser }) => {
  const { page } = await open(browser, {
    today: '2026-11-03T10:00:00+05:30',
    expenses: { a: ['x', '2026-08-10', 1000, 'Eating out'], b: ['x', '2026-09-10', 1000, 'Eating out'], c: ['x', '2026-10-10', 1200, 'Eating out'] },
  });
  await expect(page.locator('#monthlySummaryModal')).toHaveClass(/show/);
  await expect(page.locator('#summaryTitle')).toContainText('October');
  await page.click('#summaryToggle');
  await expect(page.locator('#summaryDetails')).toBeVisible();
  await page.click('#monthlySummaryModal .modal-cancel');
  const later = page.locator('#goalsArea button[onclick^=snoozeGoalOffer]');
  await later.click();
  await expect(later).toHaveCount(0);
  await page.reload();
  await expect(names(page).first()).toBeVisible();
  await expect(later).toHaveCount(0);
  await expect(page.locator('#monthlySummaryModal')).not.toHaveClass(/show/);
});

test('onboarding: a category, a card and a theme of one\'s own', async ({ browser }) => {
  const app = await liveApp('myexpenses');
  const { page, uid } = await app.device(browser, 'new');
  await expect(page.locator('#onboardingScreen')).toBeVisible();
  await page.locator('#onboardPayments').getByText('Credit card', { exact: true }).click();
  await page.fill('#customCCInput', 'My Card');
  await page.selectOption('#onboardCCStatement', '12');
  await page.selectOption('#onboardCCDue', '2');
  await page.fill('#onboardCCLast4', '4321');
  await page.click('#onboardAddCardBtn');
  await expect(page.locator('#onboardCCNames')).toContainText('My Card');
  await page.locator('#onboardCategories').getByText('Groceries', { exact: true }).click();
  await page.fill('#customCategoryInput', 'Pets');
  await page.locator('button[onclick*="customCategoryInput"]').click();
  await page.fill('#customThemeInput', 'Fun');
  await page.locator('button[onclick="addCustomTheme()"]').click();
  await expect(page.locator('#onboardThemes')).toContainText('Fun');
  await page.locator('#onboardThemes .suggestion-remove').last().click();
  await expect(page.locator('#onboardThemes')).not.toContainText('Fun');
  await page.click('#onboardSaveBtn');
  await expect(page.locator('#mainApp')).toBeVisible();
  expect(await app.stored(`users/${uid}`)).toMatchObject({
    paymentMethods: ['Credit card'], creditCards: ['My Card'], cardDetails: [{ name: 'My Card', statementDay: 12, dueDay: 2, last4: '4321' }],
    categories: ['Groceries', 'Pets'], themes: { 'Cost of living': ['Groceries'] },
  });
});
