// Capture → form → list: what happens to an expense from the moment it is read
// or typed until it is on screen, with the network slow, absent or gone.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { createApp, plain } from './_expenses-harness.js';

const PROFILE = { categories: ['Groceries', 'Eating out'], paymentMethods: ['UPI', 'Cash', 'Credit card'], creditCards: ['Millennia'] };

// The app signed in, with dropdowns that hold the profile's choices.
function app(expenses = []) {
  const a = createApp();
  a.el = a.getById;
  a.t.setCurrentUser({ uid: 'u1' });
  a.t.setUserProfile(structuredClone(PROFILE));
  a.t.setExpenses(expenses);
  const options = values => values.map(value => ({ value }));
  a.el('expCategory').options = options(PROFILE.categories);
  a.el('expPayment').options = options(PROFILE.paymentMethods);
  a.ctx.document.querySelectorAll = () => [];
  return a;
}
const reply = (a, content) => {
  a.requests = [];
  a.ctx.fetch = async (url, { body }) => { a.requests.push(JSON.parse(body)); return { ok: true, status: 200, json: async () => ({ content }) }; };
};
const fields = a => ({
  name: a.el('expName').value, amount: Number(a.el('expAmount').value),
  category: a.el('expCategory').value, payment: a.el('expPayment').value,
});
const typeExpense = (a, prefix = 'exp') => {
  a.el(`${prefix}Name`).value = 'Dal';
  a.el(`${prefix}Amount`).value = '120';
  a.el(`${prefix}Date`).value = '2026-03-01';
  a.el(`${prefix}Category`).value = 'Groceries';
  a.el(`${prefix}Payment`).value = 'UPI';
};

describe('reading an expense into the form', () => {
  const two = (first, second) => [
    { name: 'Milk', amount: 60, category: 'Groceries', paymentMethod: first },
    { name: 'Dosa', amount: 140, category: 'Eating out', paymentMethod: second },
  ];

  test('several expenses paid the same way become one, and the status says so', async () => {
    const a = app();
    reply(a, two('UPI', 'UPI'));
    await a.ctx.captureExpense({ text: '60 milk 140 dosa' });
    assert.deepEqual(fields(a), { name: 'Milk, Dosa', amount: 200, category: 'Groceries', payment: 'UPI' });
    assert.match(a.el('captureStatus').textContent, /2 items consolidated \(₹200\)/);
    assert.ok(a.el('expenseSheet').classList.contains('show'));
  });

  test('a photo with several expenses is reviewed one by one, like text', async () => {
    const a = app();
    a.ctx.shrinkPhoto = async () => 'data:image/jpeg;base64,AAAA';
    reply(a, two('UPI', 'Cash'));
    await a.ctx.captureExpense({ photo: {} });
    assert.equal(a.requests[0].base64Image, 'data:image/jpeg;base64,AAAA');
    assert.equal(fields(a).name, 'Milk');
    assert.equal(a.el('expenseSheetTitle').textContent, 'Expense 1 of 2');

    a.el('expDate').value = '2026-03-01';
    a.ctx.addExpense();
    assert.equal(fields(a).name, 'Dosa');
    assert.equal(a.el('submitBtn').textContent, 'Save (last one)');
    a.el('expDate').value = '2026-03-01';
    a.ctx.addExpense();
    assert.deepEqual(a.t.getExpenses().map(e => e.expenseName).sort(), ['Dosa', 'Milk']);
    assert.equal(a.el('submitBtn').textContent, 'Add Expense', 'the queue is over');
    assert.ok(!a.el('expenseSheet').classList.contains('show'));
  });

  test('a reply with nothing in it is an error, not an empty form', async () => {
    const a = app();
    reply(a, '[]');
    await a.ctx.captureExpense({ text: 'hello' });
    assert.match(a.el('captureStatus').textContent, /no expense found/);
    assert.ok(!a.el('expenseSheet').classList.contains('show'));
  });

  test('a failed Hindi parse is retried on another model, once', async () => {
    const a = app();
    const models = [];
    a.ctx.fetch = async (url, { body }) => {
      models.push(JSON.parse(body).model);
      return { ok: false, status: 503, text: async () => '{"error":"overloaded"}' };
    };
    await a.ctx.captureExpense({ text: 'आज 300 सब्ज़ी' });
    assert.deepEqual(models, ['gpt-oss-120b', 'llama-3.3-70b-versatile']);
    assert.match(a.el('captureStatus').textContent, /overloaded/);
  });
});

describe('saving without a connection', () => {
  // Offline, Firestore keeps a write's promise pending until it is back.
  const pending = () => new Promise(() => {});
  const offline = expenses => {
    const a = app(expenses);
    const calls = [];
    a.ctx.navigator.onLine = false;
    const doc = id => ({ id, set: pending, update: d => { calls.push(['update', id, d]); return pending(); }, delete: () => { calls.push(['delete', id]); return pending(); } });
    a.ctx.getCollection = () => ({ doc: (id = 'new') => doc(id) });
    a.calls = calls;
    return a;
  };
  const stored = { id: 'e1', expenseName: 'Old', category: 'Groceries', amount: 10, originalAmount: 10, date: new Date(2026, 1, 1), paymentMethod: 'UPI', shared: 'No' };

  test('an added expense shows at once and the form is ready for the next', () => {
    const a = offline();
    typeExpense(a);
    a.ctx.addExpense();
    assert.equal(a.t.getExpenses()[0].expenseName, 'Dal');
    assert.equal(a.el('expName').value, '');
    assert.equal(a.el('submitBtn').disabled, false);
  });

  const edit = a => {
    a.el('editExpCategory').insertAdjacentHTML = a.el('editExpPayment').insertAdjacentHTML = () => {};
    a.ctx.openEditModal('e1');
  };

  test('an edit closes the dialog and shows the change', () => {
    const a = offline([stored]);
    edit(a);
    typeExpense(a, 'editExp');
    a.ctx.saveEditedExpense();
    assert.equal(a.t.getExpenses()[0].expenseName, 'Dal');
    assert.ok(!a.el('editExpenseModal').classList.contains('show'));
    assert.equal(a.calls[0][0], 'update');
    assert.equal(a.calls[0][1], 'e1');
  });

  test('a delete closes the dialog and removes the row', () => {
    const a = offline([stored]);
    edit(a);
    a.ctx.deleteExpenseFromModal();
    assert.equal(a.t.getExpenses().length, 0);
    assert.ok(!a.el('editExpenseModal').classList.contains('show'));
    assert.deepEqual(plain(a.calls), [['delete', 'e1']]);
  });
});

describe('CSV export', () => {
  test('the local day, with commas and quotes kept inside their field', () => {
    const a = app();
    const csv = a.ctx.buildCSV([{
      date: new Date(2026, 2, 1), expenseName: 'Dal "special"', category: 'Food, home', amount: 120,
      paymentMethod: 'CC - A, B', shared: 'No', billingCycle: 'Feb 25 - Mar 25',
    }]);
    assert.equal(csv.split('\n')[1], '"2026-03-01","Dal ""special""","Food, home","120","120","CC - A, B","No","Feb 25 - Mar 25"');
  });
});

describe('names with quotes in inline handlers', () => {
  const handlers = html => [...html.matchAll(/onclick="([^"]*)"/g)].map(m => m[1].replace(/&#39;/g, "'").replace(/&quot;/g, '"'));

  test("a goal for \"Mom's\" can be dismissed or removed", () => {
    const a = app();
    a.ctx.getGoalOfferCandidate = () => ({ category: "Mom's", baseMin: 100, target: 80, prevTotal: 100, lastTotal: 200, rosePct: 100, prevName: 'a', lastName: 'b' });
    a.ctx.isGoalAchievable = () => true;
    a.ctx.renderGoals();
    const calls = handlers(a.el('goalsArea').innerHTML);
    assert.ok(calls.length >= 2);
    for (const code of calls) assert.doesNotThrow(() => new Function(code), code);
    assert.ok(calls.some(code => decodeURIComponent(code).includes("Mom's")));
  });

  test('a theme with an apostrophe can be removed during onboarding', () => {
    const a = app();
    a.el('customThemeInput').value = "Mom's";
    a.ctx.initOnboarding();
    a.el('customThemeInput').value = "Mom's";
    a.ctx.addCustomTheme();
    const [last] = handlers(a.el('onboardThemes').innerHTML).slice(-1);
    a.ctx.removeTheme(Number(last.match(/\d+/)[0]));
    assert.ok(!a.el('onboardThemes').innerHTML.includes('Mom'));
  });
});
