// What a signed-in user of HealThee can log and change on each tab, and that
// it is stored (in-memory Firestore; healthee.live.spec.js uses the real SDK).
import { test, expect } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import { food, open, PROFILE, stored, today } from './_healthee.js';

test.use({ serviceWorkers: 'block', timezoneId: 'Asia/Kolkata' });

const PHOTO = fileURLToPath(new URL('../fixtures/archihelp/trace-sample.png', import.meta.url));
const MONDAY = '2026-08-03T13:00:00+05:30';
const dayDoc = async page => (await stored(page, `users/u1/days/${await today(page)}`)) || {};
const tab = async (page, name) => { await page.click(`.nav-item[data-tab=${name}]`); };
// Opens every folded section of the tab.
const unfold = page => page.evaluate(() => document.querySelectorAll('#tabContent details').forEach(d => { d.open = true; }));
const active = list => (list || []).filter(x => !x.deletedAt);
const checks = map => Object.entries(map || {}).filter(([, c]) => c.v).map(([id]) => id);

test.describe('fuel', () => {
  test('water by the glass and by amount, and undone', async ({ page }) => {
    await open(page, { today: MONDAY });
    await page.click('text=+ 250 ml');
    await page.click('text=+ 250 ml');
    await expect(page.locator('.water-head')).toContainText('0.5 /');
    await expect.poll(async () => active((await dayDoc(page)).waterLogs).map(w => w.ml)).toEqual([250, 250]);
    const [first] = active((await dayDoc(page)).waterLogs);
    await page.evaluate(id => removeLog('waterLogs', id), first.id);
    await expect(page.locator('.water-head')).toContainText('0.3 /');
    await expect.poll(async () => active((await dayDoc(page)).waterLogs)).toHaveLength(1);
  });

  test('the whole plan at once, each meal only once', async ({ page }) => {
    await open(page, { today: MONDAY });
    const planned = await page.evaluate(() => MEAL_PLAN[dow(selectedDate)].meals.map(m => m.name));
    await page.click('text=+ from plan');
    await page.click('text=Add all remaining');
    await expect(page.locator('#tabContent')).toContainText(planned[0]);
    await expect.poll(async () => active((await dayDoc(page)).foods).map(f => f.name)).toEqual(planned);
    await page.click('text=+ from plan');
    await expect(page.locator('.plan-item.added')).toHaveCount(planned.length);
    await page.click('text=Add all remaining');
    expect(active((await dayDoc(page)).foods)).toHaveLength(planned.length);
  });

  test('a food is removed only when confirmed', async ({ page }) => {
    await open(page, { today: MONDAY, docs: { 'users/u1/days/2026-08-03': { foods: [food('Poha')] } } });
    page.once('dialog', d => d.dismiss());
    await page.click('.food-remove');
    await expect(page.locator('#tabContent')).toContainText('Poha');
    page.once('dialog', d => d.accept());
    await page.click('.food-remove');
    await expect(page.locator('.food-remove')).toHaveCount(0);
    await expect.poll(async () => active((await dayDoc(page)).foods)).toEqual([]);
  });

  test('a recent food is logged again with one tap', async ({ page }) => {
    await open(page, { today: MONDAY, docs: { 'users/u1/days/2026-08-02': { foods: [food('Paneer roll', { cal: 420 })] } } });
    await page.click('text=+ custom');
    const recent = page.locator('#modalContainer .food-item', { hasText: 'Paneer roll' });
    await page.locator('#modalContainer details').first().evaluate(d => { d.open = true; });
    await recent.click();
    await expect.poll(async () => active((await dayDoc(page)).foods)).toMatchObject([{ name: 'Paneer roll', cal: 420 }]);
  });

  test('a dish from ingredients the table does not know asks the AI for those only', async ({ page }) => {
    const asked = await open(page, { today: MONDAY, llm: ({ prompt }) => (/combined total/.test(prompt) ? { cal: 300, protein: 10, carbs: 40, fat: 8, fiber: 3 } : { fiber: 3, micros: { iron: 2 } }) });
    await page.click('text=+ custom');
    await page.fill('#cfName', 'Thali');
    await page.locator('#cfIsRecipe').check();
    await page.fill('#cfDesc', '200g zorblax');
    await page.locator('#modalContainer .btn-primary').click();
    await expect.poll(async () => active((await dayDoc(page)).foods)).toMatchObject([{ name: 'Thali', cal: 300, protein: 10 }]);
    expect(asked[0].prompt).toContain('200g zorblax');
  });

  test('a photo of a meal: what is seen, times its macros', async ({ page }) => {
    await open(page, {
      today: MONDAY,
      llm: ({ base64Image, prompt }) => (base64Image ? { items: [{ name: 'Rice', weightG: 200 }, { name: 'Dal', weightG: 100 }] }
        : /per 100g/.test(prompt) ? { items: [{ name: 'dal', cal: 100, protein: 7, carbs: 15, fat: 1, fiber: 4 }, { name: 'rice', cal: 130, protein: 3, carbs: 28, fat: 0, fiber: 0 }] } : { micros: {} }),
    });
    await page.click('text=+ custom');
    await page.setInputFiles('#cfPhotoUpload', PHOTO);
    await expect(page.locator('#cfPhotoPreview')).toBeVisible();
    await page.locator('#cfPhotoPreview button').click(); // taken off again
    await expect(page.locator('#cfPhotoPreview')).toBeHidden();
    await page.setInputFiles('#cfPhotoUpload', PHOTO);
    await expect(page.locator('#cfPhotoPreview')).toBeVisible();
    await page.locator('#modalContainer .btn-primary').click();
    await expect.poll(async () => active((await dayDoc(page)).foods)).toMatchObject([{ name: 'Rice + Dal', cal: 360, protein: 13 }]);
  });

  test('hungry with room left: the next planned meal answers it', async ({ page }) => {
    await open(page, { today: MONDAY });
    await page.click('text=I\'m hungry');
    const meal = await page.locator('#modalContainer .plan-meal-name').textContent();
    await page.locator('.plan-item[onclick^=addPlannedNow]').click();
    await expect.poll(async () => active((await dayDoc(page)).foods)).toMatchObject([{ name: meal, fromPlan: true }]);
    expect(active((await dayDoc(page)).hungerLogs)).toMatchObject([{ level: 2, resolvedWith: meal }]);
  });

  test('hungry with nothing left: wait, or something almost free', async ({ page }) => {
    await page.clock.install({ time: new Date(MONDAY) });
    await open(page, { docs: { 'users/u1/days/2026-08-03': { foods: [food('Feast', { cal: 4000 })] } } });
    await page.click('text=I\'m hungry');
    await page.click('text=Ravenous');
    await page.click('text=Wait 15 min');
    await expect(page.locator('#hgWaitSpan')).toContainText('15:00');
    await page.clock.runFor(16 * 60_000);
    await expect(page.locator('#hgWaitSpan')).toContainText('15 min done');
    const rescue = page.locator('.plan-item[onclick^=addRescueFood]').first();
    const name = await rescue.locator('div div').first().textContent();
    await rescue.click();
    await expect.poll(async () => active((await dayDoc(page)).foods)).toMatchObject([{ name: 'Feast' }, { name, fromRescue: true }]);
    expect(active((await dayDoc(page)).hungerLogs)).toMatchObject([{ level: 3, resolvedWith: name }]);
  });

  test('supplements are ticked and unticked', async ({ page }) => {
    const profile = { ...PROFILE, customSupplements: [{ id: 'd3', name: 'Vitamin D3', dose: '1' }] };
    await open(page, { today: MONDAY, profile });
    const item = page.locator('.supp-item', { hasText: 'Vitamin D3' });
    await unfold(page);
    await item.click();
    await expect(item).toHaveClass(/taken/);
    await expect.poll(async () => checks((await dayDoc(page)).supplementChecks)).toEqual(['d3']);
    await item.click();
    await expect.poll(async () => checks((await dayDoc(page)).supplementChecks)).toEqual([]);
  });
});

test.describe('move', () => {
  test('steps, a workout, its form guide, and an activity of one\'s own', async ({ page }) => {
    const asked = await open(page, { today: MONDAY, llm: () => ({ kcal: 180 }) });
    await tab(page, 'move');
    await unfold(page);
    await page.fill('#stepsInput', '4200');
    await page.click('button[onclick="addStepEntry()"]');
    await expect.poll(async () => active((await dayDoc(page)).stepLogs).map(s => s.steps)).toEqual([4200]);

    const slot = page.locator('.check-item[onclick="toggleExerciseSlot(0)"]');
    await slot.click({ position: { x: 5, y: 5 } });
    await expect(slot.locator('input')).toBeChecked();
    await expect.poll(async () => checks((await dayDoc(page)).exerciseChecks)).toHaveLength(1);
    expect((await dayDoc(page)).exerciseCal).toBeGreaterThan(0);
    await slot.click({ position: { x: 5, y: 5 } });
    await expect.poll(async () => checks((await dayDoc(page)).exerciseChecks)).toHaveLength(0);

    await page.evaluate(() => showExTip(0));
    await expect(page.locator('.modal-body')).toContainText('form guide');
    await page.click('.modal-close');

    await page.fill('#cxText', '20 min swimming');
    await page.click('button[onclick="addCustomExercise()"]');
    await expect.poll(async () => active((await dayDoc(page)).customExercises)).toMatchObject([{ text: '20 min swimming', kcal: 180, isNeat: false }]);
    await page.fill('#cxText', 'cleaning');
    await page.fill('#cxKcal', '50');
    await page.click('button[onclick="addCustomExercise()"]');
    await expect.poll(async () => active((await dayDoc(page)).customExercises).at(-1)).toMatchObject({ text: 'cleaning', kcal: 50, isNeat: true });
    expect(asked).toHaveLength(1);
  });
});

test.describe('well and care', () => {
  test('sleep across midnight, body, delights and a wildcard', async ({ page }) => {
    await open(page, { today: MONDAY });
    await tab(page, 'well');
    await unfold(page);
    await page.fill('#sleepBed', '23:30');
    await page.fill('#sleepWake', '06:15');
    await page.click('button[onclick="saveSleep()"]');
    await expect.poll(async () => (await dayDoc(page)).sleep).toEqual({ bedtime: '23:30', wakeup: '06:15', hours: 6.8 });

    await unfold(page);
    await page.fill('#bWeight', '72.46');
    await page.fill('#bWaist', '80');
    await page.click('button[onclick="saveBody()"]');
    await expect.poll(async () => (await dayDoc(page)).body).toMatchObject({ weight: 72.5, waist: 80, hips: null });
    await expect(page.locator('#tabContent')).toContainText('Overweight'); // 72.5 kg at 170 cm: a BMI of 25.1

    await unfold(page);
    await page.locator('.delight-item', { hasText: 'Fellowship' }).click();
    await page.fill('#wildcardInput', 'Sea breeze');
    await page.click('button[onclick="saveWildcard()"]');
    await expect.poll(async () => checks((await dayDoc(page)).delightChecks).sort()).toEqual(['fellowship', 'wildcard']);
    await page.locator('.delight-item', { hasText: 'Sea breeze' }).click();
    await expect.poll(async () => (await dayDoc(page)).wildcardName).toBe('');
  });

  test('skincare steps are ticked', async ({ page }) => {
    await open(page, { today: MONDAY, profile: { ...PROFILE, trackSkincare: true, customSkincare: [{ id: 'spf', label: 'AM: Sunscreen', amPm: 'am', freq: 'daily', req: true }] } });
    await tab(page, 'care');
    await unfold(page);
    await page.locator('.check-item', { hasText: 'Sunscreen' }).locator('input').check();
    await expect.poll(async () => checks((await dayDoc(page)).skincareChecks)).toEqual(['spf']);
  });

  test('a photo in the chat goes with the question', async ({ page }) => {
    const asked = await open(page, { today: MONDAY, llm: () => 'Looks **healthy**.' });
    await tab(page, 'care');
    await page.setInputFiles('#chatPhotoInput', PHOTO);
    await expect(page.locator('#chatPhotoPreviewContainer')).toBeVisible();
    await page.fill('#chatInput', 'Is this fine?');
    await page.click('#chatSendBtn');
    await expect(page.locator('#chatMessages .assistant').last()).toHaveText('Looks healthy.');
    const withPhoto = asked.find(a => a.base64Image);
    expect(withPhoto.prompt).toContain('Is this fine?');
    await expect(page.locator('#chatPhotoPreviewContainer')).toBeHidden();
  });
});

test.describe('trends', () => {
  // 40 days of 1500 to 1539 kcal and slowly falling weight.
  const docs = Object.fromEntries(Array.from({ length: 40 }, (_, i) => {
    const key = new Date(Date.parse('2026-08-03T12:00:00Z') - i * 864e5).toISOString().slice(0, 10);
    return [`users/u1/days/${key}`, { foods: [food(`f${i}`, { cal: 1500 + i, protein: 80 })], sleep: { hours: 7 }, body: { weight: 70 + i / 10, bodyFat: 20 }, stepLogs: [{ id: 's', steps: 5000 }], water: 2000 }];
  }));

  test('weeks and periods, from what was logged', async ({ page }) => {
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await open(page, { today: MONDAY, docs });
    await tab(page, 'stats');
    await expect(page.locator('.filter-btn.active')).toHaveText(['This Week', 'Last 7 days']);
    await page.click('text=Last Week');
    await expect(page.locator('.filter-btn.active').first()).toHaveText('Last Week');
    // Longer periods are drawn as weekly averages. Only 40 days have sleep.
    for (const [period, points] of [['Last 7 days', 7], ['Last 30 days', 6], ['Last 90 days', 7]]) {
      await page.click(`text=${period}`);
      await expect(page.locator('.filter-btn.active').last()).toHaveText(period);
      await unfold(page);
      const sleep = page.locator('details[data-key=tSleep] .chart-pt');
      await expect(sleep.first()).toBeVisible();
      await expect(sleep).toHaveCount(points);
    }
    await expect(page.locator('#tabContent')).not.toContainText(/NaN|undefined|Infinity/);
    expect(errors).toEqual([]);
  });

  test('no days yet: says so instead of failing', async ({ page }) => {
    await open(page, { today: MONDAY });
    await tab(page, 'stats');
    await expect(page.locator('.filter-btn').first()).toBeVisible();
    await expect(page.locator('#tabContent')).not.toContainText(/NaN|undefined|Infinity|Failed/);
  });
});

test.describe('profile', () => {
  const profileOf = async page => (await stored(page, 'users/u1')).profile;

  test('goals and tracking; what the form does not show is kept', async ({ page }) => {
    await open(page, { profile: { ...PROFILE, mode: 'vanilla', calRamp: null, weight: 71 } });
    await page.click('#userAvatar');
    await page.fill('#profHeight', '176');
    await page.click('.profile-option:has-text("Gain")');
    await page.fill('#profGainRate', '0.2');
    await page.locator('#profExGoal').fill('3');
    await page.locator('.profile-modal').getByText('Save', { exact: true }).click();
    await expect(page.locator('.profile-modal')).toHaveCount(0);
    expect(await profileOf(page)).toMatchObject({ height: 176, weightGoal: 'gain', gainRate: 0.2, exerciseGoal: 3, weight: 71, onboardingComplete: true });
  });

  test('the ease-in ramp raises today\'s target, and off puts it back', async ({ page }) => {
    await open(page, { today: MONDAY });
    const target = () => page.evaluate(() => getCalTarget());
    const usual = await target();
    await page.click('#userAvatar');
    await page.click('text=14 days');
    expect((await profileOf(page)).calRamp).toEqual({ start: '2026-08-03', days: 14, startPct: 1.18 });
    expect(await target()).toBeGreaterThan(usual);
    await page.locator('.profile-modal .equip-seg').getByText('Off', { exact: true }).click();
    expect((await profileOf(page)).calRamp).toBeNull();
    expect(await target()).toBe(usual);
  });

  test('a supplement is removed from the list', async ({ page }) => {
    await open(page, { profile: { ...PROFILE, customSupplements: [{ id: 'a', name: 'Omega' }, { id: 'b', name: 'Zinc' }] } });
    await page.click('#userAvatar');
    await page.click('button[onclick="removeFromList(\'customSupplements\',\'a\')"]');
    expect((await profileOf(page)).customSupplements.map(s => s.id)).toEqual(['b']);
  });

  test('gamified mode goes on and off', async ({ page }) => {
    await open(page);
    await page.evaluate(() => setGameMode('gamified'));
    await expect.poll(async () => (await profileOf(page)).mode).toBe('gamified');
    await page.evaluate(() => setGameMode('vanilla'));
    await expect.poll(async () => (await profileOf(page)).mode).toBe('vanilla');
  });
});

test('onboarding: the AI suggests goals; going back keeps what was typed', async ({ page }) => {
  const asked = await open(page, { profile: null, llm: () => ({ weightGoal: 'recompose', recomposeMusclePct: 32.4, exerciseGoal: 9 }) });
  await page.fill('#obHeight', '165');
  await page.fill('#obWeight', '60');
  await page.click('.ob-gender-btn:has-text("Male")');
  await page.click('text=Next');
  await page.fill('#obGoalText', 'Get stronger');
  await page.click('text=Back');
  await expect(page.locator('#obHeight')).toHaveValue('165');
  await page.click('text=Next');
  await expect(page.locator('#obGoalText')).toHaveValue('Get stronger');
  await page.click('#obAiBtn');
  await expect(page.locator('#obMusclePct')).toHaveValue('32');
  await expect(page.locator('#obExGoal')).toHaveValue('7');
  expect(asked[0].prompt).toContain('Get stronger');
  expect(asked[0].isJson).toBe(true);
});

test.describe('reminders', () => {
  // Shown notifications end up in window.__shown.
  const notifications = permission => {
    window.__shown = [];
    window.Notification = class { constructor(title, { body, tag }) { window.__shown.push({ title, body, tag }); } static requestPermission = async () => permission; };
    window.Notification.permission = permission;
  };

  test('one comes at its time, once, with today\'s numbers', async ({ page }) => {
    await page.addInitScript(notifications, 'granted');
    await page.clock.install({ time: new Date('2026-08-03T21:20:00+05:30') });
    await open(page);
    await page.click('#ntfBellBtn');
    await page.locator('#ntfMasterToggle').check();
    await page.evaluate(() => document.querySelectorAll('[id^=ntfEn_]').forEach(box => { box.checked = box.id === 'ntfEn_ntf_guardrail'; }));
    await page.fill('#ntfTime_ntf_guardrail', '21:30');
    await page.click('#modalContainer >> text=Save');
    await expect(page.locator('#ntfBadge')).toBeVisible();
    await page.clock.runFor(8 * 60_000);
    expect(await page.evaluate(() => window.__shown)).toEqual([]);
    await page.clock.runFor(30 * 60_000);
    const shown = await page.evaluate(() => window.__shown);
    expect(shown).toHaveLength(1);
    expect(shown[0].body).toMatch(/kcal left/);
  });

  test('one whose time has long passed is not shown late', async ({ page }) => {
    await page.addInitScript(notifications, 'granted');
    await page.addInitScript(() => localStorage.setItem('HT_notifs', JSON.stringify({ enabled: true, reminders: [{ id: 'mine', label: 'Walk', icon: 'bell', type: 'time', timeHH: 9, timeMM: 0, enabled: true, lastFiredTs: 0, snoozedUntilTs: 0 }] })));
    await page.clock.install({ time: new Date('2026-08-03T10:00:00+05:30') });
    await open(page);
    const mine = () => page.evaluate(() => window.__shown.filter(n => n.tag === 'mine').length);
    await page.clock.runFor(10 * 60_000);
    expect(await mine()).toBe(0);
    await page.clock.runFor(23 * 3_600_000); // tomorrow it comes
    expect(await mine()).toBe(1);
  });

  test('blocked by the browser: it says so and stays off', async ({ page }) => {
    await page.addInitScript(notifications, 'denied');
    await open(page);
    await page.click('#ntfBellBtn');
    await page.locator('#ntfMasterToggle').check();
    await page.click('#modalContainer >> text=Save');
    await expect(page.locator('#toast')).toContainText('blocked');
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem('HT_notifs')).enabled)).toBe(false);
  });

  test('an interval of one\'s own is added and removed', async ({ page }) => {
    await open(page);
    await page.click('#ntfBellBtn');
    await page.fill('#ntfCustomLabel', 'Posture');
    await page.selectOption('#ntfCustomType', 'interval');
    await page.fill('#ntfCustomInterval', '45');
    await page.click('#modalContainer >> text="Add"');
    const row = page.locator('.ntf-row', { hasText: 'Posture' });
    await expect(row.locator('input[type=number]')).toHaveValue('45');
    await row.locator('.ntf-delete-btn').click();
    await expect(row).toHaveCount(0);
  });
});
