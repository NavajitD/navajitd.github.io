// HealThee signed in against the in-memory Firestore (_fake-firebase.js).
import { expect } from '@playwright/test';
import { useFakeFirebase } from './_fake-firebase.js';

export const PAGE = '/Projects/HealThee/health.html';
export const USER = { uid: 'u1', displayName: 'Test', email: '', photoURL: '', metadata: { creationTime: '2026-01-01T00:00:00Z' } };
export const PROFILE = { height: 170, gender: 'male', weightGoal: 'lose', weightGoalRate: 0.5, exerciseGoal: 5, trackTrends: true, onboardingComplete: true, customSkincare: [], customHaircare: [], customSupplements: [] };
export const food = (name, extra) => ({ id: 'f_' + name, name, meal: 'Lunch', cal: 100, protein: 5, carbs: 10, fat: 2, fiber: 1, micros: {}, addedAt: '2026-08-03T08:00:00Z', deletedAt: '', ...extra });

// Signs in with the given documents. `llm` answers each AI request, or throws.
export async function open(page, { docs = {}, profile = PROFILE, llm = () => { throw new Error('no AI in this test'); }, today } = {}) {
  if (today) await page.clock.setFixedTime(new Date(today));
  await useFakeFirebase(page, { user: USER, docs: { ...(profile && { 'users/u1': { profile } }), ...docs } });
  const asked = [];
  await page.route(/cloudfunctions\.net/, async route => {
    const body = route.request().postDataJSON();
    asked.push(body);
    try {
      const answer = await llm(body);
      await route.fulfill({ json: { content: typeof answer === 'string' ? answer : JSON.stringify(answer) } });
    } catch { await route.fulfill({ status: 500, body: 'down' }); }
  });
  await page.goto(PAGE, { waitUntil: 'load' });
  if (profile) await expect(page.locator('#dateLabel')).toContainText('Today');
  return asked;
}
export const stored = (page, path) => page.evaluate(p => window.__docs[p], path);
export const today = page => page.evaluate(() => todayStr());
