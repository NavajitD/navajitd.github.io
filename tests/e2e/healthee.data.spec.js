// What HealThee stores, checked in the page against an in-memory Firestore:
// sign-in and onboarding, one day's edits never landing on another, lists,
// foods, the voice log, and dialogs.
import { test, expect } from '@playwright/test';
import { useFakeFirebase } from './_fake-firebase.js';
import { PAGE, PROFILE, food, open, stored, today } from './_healthee.js';

test.use({ serviceWorkers: 'block' });

test.describe('sign-in', () => {
  test('a new user is counted, onboarded, and starts with today\'s weight', async ({ page }) => {
    await open(page, { profile: null });
    await page.fill('#obHeight', '180');
    await page.fill('#obWeight', '75.5');
    await page.click('.ob-gender-btn:has-text("Female")');
    await page.click('text=Next');
    await page.click('text=Next'); // shows the goal options
    await page.click('.profile-option:has-text("Gain")');
    await page.fill('#obGainRate', '0.4');
    await page.click('text=Next');
    await page.click('.profile-chip:has-text("Haircare")');
    await page.click('text=Finish Setup');
    await page.click('text=Let\'s go!');
    await expect(page.locator('#dateLabel')).toContainText('Today');
    const user = await stored(page, 'users/u1');
    expect(user.profile).toMatchObject({ height: 180, weight: 75.5, gender: 'female', weightGoal: 'gain', gainRate: 0.4, trackHaircare: false, trackSkincare: true, onboardingComplete: true });
    expect(await stored(page, 'metadata/stats')).toEqual({ userCount: 1 });
    await expect.poll(async () => (await stored(page, `users/u1/days/${await today(page)}`))?.body?.weight).toBe(75.5);
  });

  test('when every place is taken, no account is made', async ({ page }) => {
    await open(page, { profile: null, docs: { 'metadata/stats': { userCount: 25 } } });
    await expect(page.locator('#capScreen')).toBeVisible();
    expect(await stored(page, 'users/u1')).toBeUndefined();
  });

  test('a profile from before onboarding goes straight in', async ({ page }) => {
    await open(page, { profile: { height: 165 } });
    expect((await stored(page, 'users/u1')).profile).toMatchObject({ height: 165, gender: 'male', onboardingComplete: true });
  });

  test('signing out from the profile leaves only the login screen', async ({ page }) => {
    await open(page);
    await page.click('#userAvatar');
    await page.click('.profile-modal >> text=Sign Out');
    await expect(page.locator('#loginScreen')).toBeVisible();
    for (const part of ['#mainApp', '#bottomNav', '#floatCta', '.modal-overlay']) await expect(page.locator(part)).toBeHidden();
  });

  test('deleting the account removes every document and frees the place', async ({ page }) => {
    await open(page, { docs: { 'users/u1/days/2026-08-01': { foods: [] }, 'users/u1/meta/gamification': { xp: 1 }, 'users/u2': { profile: {} }, 'metadata/stats': { userCount: 2 } } });
    await page.evaluate(() => openDeleteModal());
    await page.fill('#deleteConfirmInput', 'DELETE');
    await page.click('#deleteConfirmBtn');
    await expect(page.locator('#loginScreen')).toBeVisible();
    expect(await page.evaluate(() => window.__docs)).toEqual({ 'users/u2': { profile: {} }, 'metadata/stats': { userCount: 1 } });
  });

  test('home-screen app: popup, not redirect', async ({ page }) => {
    await page.addInitScript(() => Object.defineProperty(navigator, 'standalone', { get: () => true }));
    await useFakeFirebase(page);
    await page.goto(PAGE);
    await page.evaluate(() => {
      const auth = firebase.auth();
      window.calls = [];
      auth.signInWithPopup = async () => { window.calls.push('popup'); };
      auth.signInWithRedirect = async () => { window.calls.push('redirect'); };
    });
    await page.click('#loginScreen .login-btn');
    expect(await page.evaluate(() => window.calls)).toEqual(['popup']);
  });
});

const activeMl = logs => (logs || []).filter(l => !l.deletedAt).map(l => l.ml);

test.describe('one day at a time', () => {
  test('an edit made just before changing the day is saved on its own day', async ({ page }) => {
    await open(page);
    const key = await today(page);
    await page.evaluate(() => { addWater(300); shiftDate(-1); });
    await expect(page.locator('#dateLabel')).not.toContainText('Today');
    await page.waitForTimeout(800);
    const docs = await page.evaluate(() => window.__docs);
    expect(docs[`users/u1/days/${key}`]?.waterLogs?.map(l => l.ml)).toEqual([300]);
    expect(Object.keys(docs).filter(p => p.includes('/days/'))).toHaveLength(1);
  });

  test('an edit made while another day loads stays on the day it was made on', async ({ page }) => {
    await open(page);
    const key = await today(page);
    await page.evaluate(() => {
      window.__reads = () => new Promise(done => setTimeout(done, 300));
      shiftDate(-1);
      addWater(300);
    });
    await expect(page.locator('#dateLabel')).not.toContainText('Today');
    await page.waitForTimeout(800);
    const days = await page.evaluate(() => Object.keys(window.__docs).filter(p => p.includes('/days/')));
    expect(days).toEqual([`users/u1/days/${key}`]);
    expect(await page.evaluate(() => activeItems(__htDay().waterLogs).length)).toBe(0);
  });

  test('a slow answer for one day never replaces a later one', async ({ page }) => {
    await open(page);
    const [d1, d2] = await page.evaluate(() => {
      const back = n => { const d = new Date(); d.setDate(d.getDate() - n); return localYmd(d); };
      const days = [back(1), back(2)];
      days.forEach((d, i) => { window.__docs[`users/u1/days/${d}`] = { wildcardName: 'day ' + (i + 1) }; });
      window.__reads = path => new Promise(done => setTimeout(done, path.endsWith(days[0]) ? 500 : 20));
      shiftDate(-1); shiftDate(-1);
      return days;
    });
    await page.waitForTimeout(800);
    expect(d2 < d1).toBe(true);
    expect(await page.evaluate(() => [selectedDate, __htDay().wildcardName])).toEqual([d2, 'day 2']);
  });

  test('a refresh that fails keeps the day on screen', async ({ page }) => {
    await open(page, { today: '2026-08-03T12:00:00', docs: { 'users/u1/days/2026-08-03': { foods: [food('Poha')] } } });
    await page.evaluate(async () => { window.__reads = async () => { throw new Error('offline'); }; await loadDay(); addWater(100); });
    await page.waitForTimeout(800);
    expect((await stored(page, 'users/u1/days/2026-08-03')).foods.map(f => f.name)).toEqual(['Poha']);
    await expect(page.locator('#tabContent')).toContainText('Poha');
  });

  test('a change made without a connection survives closing the app', async ({ page }) => {
    const KEY = 'users/u1/days/2026-08-03';
    await open(page, { today: '2026-08-03T12:00:00', docs: { [KEY]: { foods: [food('Poha')], wildcardName: 'Swim' } } });
    await page.evaluate(async key => {
      window.__reads = async path => { if (path === key) throw new Error('offline'); };
      selectedDate = null; dayData = null; // as if opened without a connection
      await loadDay(todayStr());
      addWater(100);
    }, KEY);
    await page.waitForTimeout(800);
    expect((await stored(page, KEY)).waterLogs).toBeUndefined();
    await page.reload(); // with a connection again
    await expect.poll(async () => activeMl((await stored(page, KEY)).waterLogs)).toEqual([100]);
    expect(await stored(page, KEY)).toMatchObject({ wildcardName: 'Swim', foods: [{ name: 'Poha' }], water: 100 });
    await expect(page.locator('#tabContent')).toContainText('Poha');
    await expect(page.locator('.water-head')).toContainText('0.1 /');
    await expect.poll(() => page.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith('HT_unsent')))).toEqual([]);
  });

  test('a change undone while the first one is being sent stays undone', async ({ page }) => {
    const KEY = 'users/u1/days/2026-08-03';
    await open(page, { today: '2026-08-03T12:00:00', docs: { [KEY]: { wildcardName: 'Swim' } } });
    await page.evaluate(async () => {
      window.__reads = () => new Promise(done => setTimeout(done, 200));
      dayData.wildcardName = 'Run'; saveDay(); sendUnsent();
      await new Promise(done => setTimeout(done, 50));
      dayData.wildcardName = 'Swim'; saveDay();
      await sendUnsent();
    });
    expect((await stored(page, KEY)).wildcardName).toBe('Swim');
    expect(await page.evaluate(() => __htDay().wildcardName)).toBe('Swim');
  });

  test('a save does not redraw the screen, unless there is news from elsewhere', async ({ page }) => {
    const KEY = 'users/u1/days/2026-08-03';
    await open(page, { today: '2026-08-03T12:00:00', docs: { [KEY]: { foods: [food('Poha')] } } });
    const mark = () => page.evaluate(() => { document.getElementById('tabContent').firstElementChild.dataset.mark = '1'; });
    const isMarked = () => page.evaluate(() => !!document.querySelector('#tabContent [data-mark]'));
    await page.evaluate(() => addWater(100));
    await mark();
    await expect.poll(async () => activeMl((await stored(page, KEY)).waterLogs)).toEqual([100]);
    await page.waitForTimeout(200);
    expect(await isMarked()).toBe(true);
    await page.evaluate(([key, extra]) => { window.__docs[key].foods.push(extra); addWater(50); }, [KEY, food('Dosa')]);
    await mark();
    await expect(page.locator('#tabContent')).toContainText('Dosa');
    expect(await isMarked()).toBe(false);
  });

  test('merging: only what changed here goes into what is stored', async ({ page }) => {
    await open(page);
    const merge = (base, mine, stored) => page.evaluate(args => mergeChange(...args), [base, mine, stored]);
    const a = { id: 'a', name: 'A', deletedAt: '' }, b = { id: 'b', name: 'B', deletedAt: '' }, gone = { ...a, deletedAt: 'x' };
    expect(await merge([a], [a, b], [a])).toEqual([a, b]);
    expect(await merge([a], [a, b], [gone])).toEqual([gone, b]); // removed there, untouched here
    expect(await merge([a], [gone], [{ ...a, name: 'A2' }])).toEqual([{ ...a, name: 'A2', deletedAt: 'x' }]);
    expect(await merge([], [], [a, b])).toEqual([a, b]);
    const hi = { role: 'user', text: 'hi' }, yes = { role: 'assistant', text: 'yes' }; // chat has no ids
    expect(await merge([hi], [hi, yes, hi], [hi])).toEqual([hi, yes, hi]);
    expect(await merge([hi], [hi, yes], [hi, yes])).toEqual([hi, yes]); // sent before, asked again
    expect(await merge({ x: { v: true, ts: 1 } }, { x: { v: true, ts: 1 }, y: { v: true, ts: 2 } }, { x: { v: false, ts: 3 } })).toEqual({ x: { v: false, ts: 3 }, y: { v: true, ts: 2 } });
    expect(await merge({ weight: null, waist: 80 }, { weight: 70, waist: 80 }, { weight: null, waist: 79 })).toEqual({ weight: 70, waist: 79 });
  });

  test('a change is stored at once when the app goes away', async ({ page }) => {
    await open(page);
    const key = await today(page);
    await page.evaluate(() => { addWater(250); window.dispatchEvent(new Event('pagehide')); });
    expect((await stored(page, `users/u1/days/${key}`)).waterLogs).toHaveLength(1);
  });

  test('trends that arrive late do not replace the tab opened meanwhile', async ({ page }) => {
    await open(page);
    await page.evaluate(() => { window.__reads = () => new Promise(done => setTimeout(done, 300)); switchTab('stats'); switchTab('move'); });
    await page.waitForTimeout(600);
    await expect(page.locator('#tabContent')).toContainText('Steps & Activity');
    await page.evaluate(() => { window.__reads = async () => {}; switchTab('stats'); });
    await expect(page.locator('#tabContent')).toContainText('Calorie Adherence');
  });
});

test.describe('lists', () => {
  test('changing a built-in list keeps the rest of it', async ({ page }) => {
    const { customSkincare, customHaircare, customSupplements, ...older } = PROFILE;
    await open(page, { profile: older });
    const before = await page.evaluate(() => [getUserSkincare(), getUserSupplements(), [0, 1, 2, 3, 4, 5, 6].flatMap(getUserHaircare)].map(l => l.length));
    await page.evaluate(() => switchTab('care'));
    await page.click('summary:has-text("Add step") >> nth=0');
    await page.fill('#scNewLabel', 'Toner');
    await page.locator('#scNewLabel').locator('xpath=ancestor::details').getByText('Add', { exact: true }).click();
    await page.evaluate(() => { document.querySelector('.hcDayCb[value="1"]').checked = true; document.getElementById('hcNewLabel').value = 'Oil'; return addHaircareTask(); });
    await page.evaluate(() => switchTab('fuel'));
    await page.evaluate(() => { document.getElementById('suppNewName').value = 'Zinc'; });
    await page.locator('#suppNewName').locator('xpath=ancestor::details').locator('button').evaluate(b => b.click());
    const after = await page.evaluate(() => [getUserSkincare(), getUserSupplements(), [0, 1, 2, 3, 4, 5, 6].flatMap(getUserHaircare)].map(l => l.length));
    expect(after).toEqual(before.map(n => n + 1));
    const { profile } = await stored(page, 'users/u1');
    expect(profile.customSkincare.at(-1)).toMatchObject({ label: 'AM: Toner', freq: 'daily' });
    expect(profile.customSkincare[0].id).toBe('am_cleanser');
    expect(profile.height).toBe(170);
  });
});

test.describe('dialogs', () => {
  test('a tracking choice shows what will be saved', async ({ page }) => {
    await open(page);
    await page.click('#userAvatar');
    const chip = page.locator('.profile-chip:has-text("Trends")');
    const colour = () => chip.evaluate(el => { el.style.transition = 'none'; return getComputedStyle(el).backgroundColor; });
    const on = await colour();
    await chip.click();
    expect(await colour()).not.toBe(on);
    await page.click('.profile-option:has-text("Maintain")');
    await page.click('.profile-modal >> text=Save');
    expect((await stored(page, 'users/u1')).profile).toMatchObject({ trackTrends: false, weightGoal: 'maintain', customSkincare: [] });
  });

  test('other dialogs still open after the reminders were closed', async ({ page }) => {
    await open(page);
    await page.click('#ntfBellBtn');
    await expect(page.locator('.modal-title')).toHaveText(/Reminders/);
    await page.click('.modal-close');
    await page.click('text=+ custom');
    await expect(page.locator('.modal-title')).toHaveText('Add Custom Food');
    await expect(page.locator('#cfName')).toBeVisible();
    await page.locator('.modal-overlay').click({ position: { x: 5, y: 5 } });
    await expect(page.locator('#cfName')).toHaveCount(0);
  });

  test('reminders keep a new time and an added row', async ({ page }) => {
    await open(page);
    await page.click('#ntfBellBtn');
    await page.fill('#ntfTime_ntf_lunch', '13:15');
    await page.fill('#ntfCustomLabel', 'Stretch');
    await page.click('#modalContainer >> text="Add"');
    await expect(page.locator('.ntf-row-label', { hasText: 'Stretch' })).toBeVisible();
    await page.click('#modalContainer >> text=Save');
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('HT_notifs')));
    expect(saved.enabled).toBe(false);
    expect(saved.reminders.find(r => r.id === 'ntf_lunch')).toMatchObject({ timeHH: 13, timeMM: 15 });
    expect(saved.reminders.at(-1)).toMatchObject({ label: 'Stretch', type: 'time', timeHH: 8, timeMM: 0 });
  });

  test('the theme is HealThee\'s own; one chosen here before is kept', async ({ page }) => {
    await page.addInitScript(() => { if (!sessionStorage.seeded) { sessionStorage.seeded = 1; localStorage.setItem('theme', 'dark'); } });
    await open(page);
    const state = () => page.evaluate(() => [document.body.dataset.theme || '', localStorage.getItem('HT_theme'), localStorage.getItem('theme')]);
    expect(await state()).toEqual(['dark', 'dark', null]);
    await page.click('.theme-toggle');
    expect(await state()).toEqual(['', 'light', null]);
    // MyExpenses' value for the same key means nothing here, and stays.
    await page.evaluate(() => localStorage.setItem('theme', 'colorful'));
    await page.reload();
    expect(await state()).toEqual(['', 'light', 'colorful']);
  });
});

const MICROS = { iron_mg: 2 };
const ESTIMATE = { name: 'x', cal: 420.4, protein: 21.26, carbs: 50, fat: 12, fiber: 6, micros: MICROS };
const foods = page => page.evaluate(() => activeItems(__htDay().foods));

test.describe('foods', () => {
  test('typed macros are kept as typed; the AI only adds micros', async ({ page }) => {
    await open(page, { llm: () => ({ fiber: 4, micros: MICROS }) });
    await page.click('text=+ custom');
    await page.fill('#cfName', 'Idli <2>');
    await page.fill('#cfPro', '10');
    await page.fill('#cfCarb', '20');
    await page.click('#cfBtn');
    await expect(page.locator('.food-name')).toHaveText(['Idli <2>']);
    expect((await foods(page))[0]).toMatchObject({ cal: 120, protein: 10, carbs: 20, fat: 0, fiber: 4, micros: MICROS, estimated: false });
  });

  test('typed macros are logged even when the AI is down', async ({ page }) => {
    await open(page);
    await page.click('text=+ custom');
    await page.fill('#cfName', 'Dosa');
    await page.fill('#cfCal', '180');
    await page.click('#cfBtn');
    await expect(page.locator('.food-name')).toHaveText(['Dosa']);
    expect((await foods(page))[0]).toMatchObject({ cal: 180, estimated: false });
  });

  test('a name alone is estimated; with the AI down the form stays open', async ({ page }) => {
    let down = true;
    await open(page, { llm: () => { if (down) throw new Error(); return ESTIMATE; } });
    await page.click('text=+ custom');
    await page.fill('#cfName', 'Rajma chawal');
    await page.click('#cfBtn');
    await expect(page.locator('#toast')).toContainText('failed');
    await expect(page.locator('#cfBtn')).toBeEnabled();
    down = false;
    await page.click('#cfBtn');
    await expect(page.locator('.food-meta').first()).toContainText('P:21g');
    expect(await foods(page)).toHaveLength(1);
    expect((await foods(page))[0]).toMatchObject({ name: 'Rajma chawal', cal: 420, protein: 21.3, estimated: true });
  });

  test('editing changes the one food, its bedtime slot included', async ({ page }) => {
    await open(page, { today: '2026-08-03T12:00:00', llm: () => ({ micros: MICROS }), docs: { 'users/u1/days/2026-08-03': { foods: [food('Milk', { meal: 'Before Bed' }), food('Poha')] } } });
    await page.click('.food-item:has-text("Milk")');
    await expect(page.locator('#cfMeal')).toHaveValue('Before Bed');
    await page.fill('#cfCal', '150');
    await page.click('#cfBtn');
    await expect(page.locator('.modal-overlay')).toHaveCount(0);
    expect((await foods(page)).map(f => [f.name, f.cal, f.meal, f.id])).toEqual([['Milk', 150, 'Before Bed', 'f_Milk'], ['Poha', 100, 'Lunch', 'f_Poha']]);
  });

  test('a label photo is scaled to the portion, and not used for the next food', async ({ page }) => {
    const asked = await open(page, { llm: body => (body.base64Image ? { name: 'Bar', servingSize: '1 bar', servingSizeG: 40, cal: 200, protein: 10, carbs: 20, fat: 8, fiber: 2, micros: { iron_mg: 1 } } : ESTIMATE) });
    const photo = await page.evaluate(() => { const c = document.createElement('canvas'); c.width = 3000; c.height = 1500; return c.toDataURL('image/png').split(',')[1]; });
    const pick = async () => {
      const chooser = page.waitForEvent('filechooser');
      await page.click('#cfModeLabel');
      await (await chooser).setFiles({ name: 'l.png', mimeType: 'image/png', buffer: Buffer.from(photo, 'base64') });
      await expect(page.locator('#cfPhotoPreview')).toBeVisible();
    };
    await page.click('text=+ custom');
    await pick();
    await page.fill('#cfPortion', '60g');
    await page.click('#cfBtn');
    await expect(page.locator('.food-name')).toHaveText(['Bar']);
    expect((await foods(page))[0]).toMatchObject({ cal: 300, protein: 15, micros: { iron_mg: 1.5 }, estimated: false });
    expect(asked[0].base64Image).toMatch(/^data:image\/jpeg/); // shrunk before sending

    await page.click('text=+ custom');
    await pick();
    await page.click('.modal-close');
    await page.click('text=+ custom');
    await page.fill('#cfName', 'Upma');
    await page.click('#cfBtn');
    await expect(page.locator('.food-name')).toHaveCount(2);
    expect(asked.slice(1).every(body => !body.base64Image)).toBe(true);
  });

  test('ingredients: pieces and litres are weighed right', async ({ page }) => {
    await open(page, { llm: () => ({ micros: MICROS }) });
    const items = await page.evaluate(() => ['2 eggs', '200g chicken breast', '1/2 cup white rice', '1 litre milk', '2 tbsp honey', 'salt'].map(parseIngredientLine));
    expect(items.map(i => Math.round(i.amountG))).toEqual([await page.evaluate(() => 2 * lookupIngredientDB('eggs').serveG), 200, 120, 1000, 30, 100]);
    expect(items.map(i => i.name)).toEqual(['eggs', 'chicken breast', 'white rice', 'milk', 'honey', 'salt']);
    await page.click('text=+ custom');
    await page.click('text=Ingredients list / Recipe');
    await page.fill('#cfDesc', '200g honey');
    await page.click('#cfBtn');
    await expect(page.locator('.food-name')).toHaveText(['Recipe AI']);
    expect((await foods(page))[0]).toMatchObject({ cal: 608, carbs: 164, micros: MICROS });
  });

  test('a planned meal is logged at once with its own fiber; micros follow', async ({ page }) => {
    let down = true;
    await open(page, { llm: async () => { if (down) throw new Error(); return { fiber: 99, micros: MICROS }; } });
    const plan = await page.evaluate(() => MEAL_PLAN[dow(selectedDate)].meals.map(m => m.fiber));
    const add = async i => { await page.click('text=+ from plan'); await page.locator('.plan-item').nth(i).click(); };
    await add(1);
    expect((await foods(page)).map(f => f.fiber)).toEqual([plan[1]]);
    down = false;
    await add(2);
    await expect.poll(async () => (await foods(page))[1].micros).toEqual(MICROS);
    expect((await foods(page))[1].fiber).toBe(plan[2]);
    await page.click('text=+ from plan');
    await page.click('text=Add all remaining');
    expect(await foods(page)).toHaveLength(plan.length);
  });
});

test.describe('by voice and chat', () => {
  // (The floating buttons drift, so those clicks don't wait for them to settle.)
  // A recogniser that hears one sentence and then ends by itself.
  const speak = (page, text) => page.addInitScript(said => {
    window.SpeechRecognition = class {
      start() {
        setTimeout(() => { this.onstart(); this.onresult({ results: [Object.assign([{ transcript: said }], { isFinal: true })] }); if (!this.continuous) this.stop(); }, 20);
      }
      stop() { setTimeout(() => this.onend(), 10); }
    };
  }, text);

  test('a voice log is confirmed before it is saved', async ({ page }) => {
    await speak(page, 'two idlis and a walk');
    await open(page, {
      llm: body => {
        expect(body.prompt).toContain('two idlis');
        return { foods: [{ name: '<b>Idli', meal: 'Breakfast', cal: 80.6, protein: 3 }], water_ml: 500, steps: 4000, exercises: [{ text: 'mopping', kcal: 90 }], body: { weight: 60.04 }, sleep_hours: 7.5, delights: ['walking', 'nope'] };
      },
    });
    await page.click('#floatMicBtn', { force: true });
    await page.click('#vlogMicBtn');
    await expect(page.locator('#vlogStatus')).toContainText('two idlis');
    await page.click('#vlogMicBtn');
    await expect(page.locator('.vlog-item-text').first()).toContainText('<b>Idli');
    await expect(page.locator('.vlog-item')).toHaveCount(7);
    expect(await foods(page)).toHaveLength(0);
    await page.locator('.vlog-item:has-text("4,000 steps") input').uncheck();
    await page.click('#vlogConfirmBtn');
    await expect(page.locator('#toast')).toContainText('Logged 6 items');
    const day = await page.evaluate(() => __htDay());
    expect(day.foods[0]).toMatchObject({ name: '<b>Idli', meal: 'Breakfast', cal: 81, estimated: true });
    expect([day.water, day.steps, day.sleep.hours, day.body.weight]).toEqual([500, 0, 7.5, 60]);
    expect(day.customExercises[0]).toMatchObject({ text: 'mopping', kcal: 90, isNeat: true });
    expect(day.delightChecks.walking.v).toBe(true);
  });

  test('when sorting fails, the words can be edited and sent again', async ({ page }) => {
    await speak(page, 'some water');
    await open(page);
    await page.click('#floatMicBtn', { force: true });
    await page.click('#vlogMicBtn');
    await expect(page.locator('#vlogStatus')).toContainText('some water');
    await page.click('#vlogMicBtn');
    await expect(page.locator('#vlogTranscript')).toHaveValue('some water');
    await expect(page.locator('#vlogParseBtn')).toBeVisible();
  });

  test('a spoken question is sent at the first pause; food in it is logged', async ({ page }) => {
    await speak(page, 'I had a banana');
    await open(page, { llm: body => (body.isJson ? { food: { name: 'Banana', cal: 105, protein: 1.3 } } : '**Nice** choice') });
    await page.click('#floatChatBtn', { force: true });
    await page.click('#popupMicBtn');
    await expect(page.locator('#popupChatMessages .chat-msg')).toHaveText(['I had a banana', 'Nice choice']);
    expect((await foods(page))[0]).toMatchObject({ name: 'Banana', cal: 105 });
    await expect(page.locator('#popupMicBtn')).not.toHaveClass(/recording/);
  });

  test('closing the chat while it listens sends nothing', async ({ page }) => {
    await page.addInitScript(() => {
      window.SpeechRecognition = class {
        start() { setTimeout(() => { this.onstart(); this.onresult({ results: [Object.assign([{ transcript: 'half a sent' }], { isFinal: false })] }); }, 10); }
        stop() { setTimeout(() => this.onend(), 10); }
      };
    });
    await open(page);
    await page.click('#floatChatBtn', { force: true });
    await page.click('#popupMicBtn');
    await expect(page.locator('#popupMicBtn')).toHaveClass(/recording/);
    await page.click('.chat-popup-close');
    await expect(page.locator('#popupMicBtn')).not.toHaveClass(/recording/);
    expect(await page.evaluate(() => __htDay().chatHistory)).toEqual([]);
  });
});

test('events: new ones join those already saved, past ones go', async ({ page }) => {
  await open(page, {
    today: '2026-08-03T12:00:00',
    docs: { 'users/u1': { profile: PROFILE, events: [{ id: 'a', name: 'Old', endDate: '2026-08-01' }, { id: 'b', name: 'Soon', startDate: '2026-08-09' }] } },
    llm: body => (!body.isJson ? 'Go early.' : /booking/.test(body.prompt) ? { bookingRequired: true, bookingInfo: '₹200' } : { name: 'Gig', date: '8 Aug', startDate: '2026-08-08', endDate: '2026-08-08' }),
  });
  const names = async () => (await stored(page, 'users/u1')).events.map(e => e.name);
  expect(await names()).toEqual(['Soon']);
  await page.evaluate(() => openEventsModal());
  const png = await page.evaluate(() => document.createElement('canvas').toDataURL().split(',')[1]);
  await page.setInputFiles('#eventPhotoInput', { name: 'p.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') });
  await expect(page.locator('#eventPhotoPreviews img')).toHaveCount(1);
  await page.click('#analyseEventsBtn');
  await expect(page.locator('#popupChatMessages .chat-msg')).toHaveCount(3);
  await expect(page.locator('#popupChatMessages')).toContainText('book in advance: ₹200');
  expect(await names()).toEqual(['Soon', 'Gig']);
});
