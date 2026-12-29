// End-to-end: the date, payment-method and category filters above the logs.
// Clock frozen at 10 Nov 2026.

import { test, expect } from '@playwright/test';

const PAGE = '/Projects/MyExpenses/expenses.html';
const NOW = new Date('2026-11-10T12:00:00');

const EXPENSES = [
  ['Dinner', 'Eating out', 500, [2026, 11, 10], 'CC - Millennia'],
  ['Veg', 'Groceries', 200, [2026, 11, 10], 'Cash'],
  ['Lunch', 'Eating out', 300, [2026, 11, 9], 'Cash'],
  ['Milk', 'Groceries', 100, [2026, 11, 5], 'Cash'],
  ['Cafe', 'Eating out', 150, [2026, 10, 30], 'CC - Millennia'],
];

async function open(page, expenses = EXPENSES) {
  await page.clock.setFixedTime(NOW);
  await page.route(/firestore\.googleapis\.com|identitytoolkit|securetoken/, r => r.abort());
  await page.goto(PAGE, { waitUntil: 'domcontentloaded' });
  await expect(page.locator('#loginScreen')).toBeVisible({ timeout: 8000 });
  await page.evaluate(expenses => {
    userProfile = { categories: ['Groceries', 'Eating out'], paymentMethods: ['Cash'], categoryGoals: {}, learnedKeywords: {} };
    allExpenses = expenses.map(([name, category, amount, [y, m, d], paymentMethod], i) =>
      ({ id: `e${i}`, expenseName: name, category, amount, date: new Date(y, m - 1, d, 12), paymentMethod }));
    applyUserProfile();
    document.getElementById('loginScreen').style.display = 'none';
    document.getElementById('mainApp').style.display = 'block';
    renderRecent();
  }, expenses);
}

const names = page => page.locator('#recentList .recent-item-name').allTextContents();
const day = (page, ymd) => page.locator(`#logCalGrid [data-day="${ymd}"]`);

test.describe('MyExpenses — log filters', () => {
  for (const width of [1280, 390, 320]) {
    test(`sits centred right above Today, in order, without overflow at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await open(page);
      await expect(page.locator('#logFilters .log-filter-text')).toHaveText(['Date', 'Payment method', 'Category']);
      await page.evaluate(() => document.fonts.ready.then(() => 0)); // the web font changes the widths
      const boxes = await page.locator('#logFilters .log-filter').evaluateAll(els => els.map(e => e.getBoundingClientRect().toJSON()));
      const list = await page.locator('#recentList').boundingBox();
      const firstRow = boxes.filter(b => b.top === boxes[0].top);
      const mid = (firstRow[0].left + firstRow.at(-1).right) / 2;
      expect(Math.abs(mid - (list.x + list.width / 2))).toBeLessThan(1);
      expect(Math.max(...boxes.map(b => b.bottom))).toBeLessThanOrEqual(list.y);
      await expect(page.locator('#recentList .recent-date-header').first()).toHaveText('Today — ₹700.00');

      await page.locator('#logFilterDate').click();
      const cal = await page.locator('#logFilterCal').boundingBox();
      expect(cal.x).toBeGreaterThanOrEqual(0);
      expect(cal.x + cal.width).toBeLessThanOrEqual(width);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    });
  }

  test('payment method and category combine, and totals follow', async ({ page }) => {
    await open(page);
    await expect(page.locator('#logFilterSummary')).toBeHidden();
    await page.locator('#logFilterPayment').selectOption('Cash');
    expect(await names(page)).toEqual(['Veg', 'Lunch', 'Milk']);
    await expect(page.locator('#recentList .recent-date-header').first()).toHaveText('Today — ₹200.00');
    await page.locator('#logFilterCategory').selectOption('Groceries');
    expect(await names(page)).toEqual(['Veg', 'Milk']);
    await expect(page.locator('#logFilterSummary')).toContainText('2 expenses · ₹300.00');
    await expect(page.locator('#logFilters .log-filter-text')).toHaveText(['Date', 'Cash', 'Groceries']);

    await page.getByRole('button', { name: 'Clear filters' }).click();
    expect(await names(page)).toHaveLength(5);
    await expect(page.locator('#logFilterSummary')).toBeHidden();
  });

  test('calendar: one pick filters a day, a second makes an inclusive range', async ({ page }) => {
    await open(page);
    await page.locator('#logFilterDate').click();
    await expect(page.locator('#logCalTitle')).toHaveText('November 2026');
    await day(page, '2026-11-09').click();
    await expect(page.locator('#logFilterCal')).toBeVisible();
    expect(await names(page)).toEqual(['Lunch']);
    await expect(page.locator('#logFilterDateText')).toHaveText('9 Nov');

    await day(page, '2026-11-05').click(); // earlier than the first pick
    await expect(page.locator('#logFilterCal')).toBeHidden();
    expect(await names(page)).toEqual(['Lunch', 'Milk']);
    await expect(page.locator('#logFilterDateText')).toHaveText('5 Nov – 9 Nov');
  });

  test('calendar: range across months, then Clear', async ({ page }) => {
    await open(page);
    await page.locator('#logFilterDate').click();
    await page.getByRole('button', { name: 'Previous month' }).click();
    await expect(page.locator('#logCalTitle')).toHaveText('October 2026');
    await day(page, '2026-10-30').click();
    await page.getByRole('button', { name: 'Next month' }).click();
    await day(page, '2026-11-05').click();
    expect(await names(page)).toEqual(['Milk', 'Cafe']);

    await page.locator('#logFilterDate').click();
    await page.locator('.log-cal-clear').click();
    expect(await names(page)).toHaveLength(5);
    await expect(page.locator('#logFilterDateText')).toHaveText('Date');
  });

  test('calendar: weekdays line up; Escape and outside clicks close it', async ({ page }) => {
    await open(page);
    await page.locator('#logFilterDate').click();
    // 10 Nov 2026 is a Tuesday: third column.
    const tue = await page.locator('.log-cal-dow').nth(2).boundingBox();
    const tenth = await day(page, '2026-11-10').boundingBox();
    expect(Math.abs(tue.x - tenth.x)).toBeLessThan(1);
    await page.keyboard.press('Escape');
    await expect(page.locator('#logFilterCal')).toBeHidden();
    await page.locator('#logFilterDate').click();
    await page.locator('.section-nav').click({ position: { x: 400, y: 5 } });
    await expect(page.locator('#logFilterCal')).toBeHidden();
  });

  test('no matches, stale choices and an empty log', async ({ page }) => {
    await open(page);
    await page.locator('#logFilterDate').click();
    await day(page, '2026-11-01').click();
    await expect(page.locator('#recentList')).toHaveText('No expenses match these filters');
    await page.keyboard.press('Escape'); // the open calendar covers the summary line
    await page.getByRole('button', { name: 'Clear filters' }).click();

    // Deleting the last expense with the chosen value drops that filter.
    await page.locator('#logFilterPayment').selectOption('CC - Millennia');
    await page.evaluate(() => { allExpenses = allExpenses.filter(e => e.paymentMethod === 'Cash'); renderRecent(); });
    expect(await names(page)).toEqual(['Veg', 'Lunch', 'Milk']);

    await page.evaluate(() => { allExpenses = []; renderRecent(); });
    await expect(page.locator('#logFilters')).toBeHidden();
    await expect(page.locator('#recentList')).toContainText('No expenses recorded yet');
  });
});
