import test from 'node:test';
import assert from 'node:assert/strict';
import { ensureFinanceState, accountBalance, balancesByCurrency, financeSnapshot, validTransfer } from '../src/finance-ledger.js';
import { registerMoneyNotes, getMoneyTotals, getBudgetSummaries } from '../src/money-notes.js';

const base = () => ({ settings: { currency: 'USD', language: 'es', monthStartsOn: 1 }, movements: [], budgets: [], notes: [], accounts: [], moneyCategories: [], balanceAdjustments: [], moneyTransfers: [] });
const account = (id, currency, openingBalanceCents = 0) => ({ id, name: id, currency, openingBalanceCents, type: 'bank', archived: false });
const expense = (id, accountId, cents, date = '2027-02-20', currency = 'USD') => ({ id, accountId, type: 'expense', cents, date, currency, category: 'Alimentación', memo: '' });

test('migration links legacy currencies and stable category ids without changing cents or counting twice', () => {
  const state = base();
  state.movements = [{ id: 'income', type: 'income', cents: 10000, category: 'Sueldo', date: '2027-02-01' }, { id: 'expense', type: 'expense', cents: 2500, category: 'Alimentación', date: '2027-02-02' }, { id: 'eur', type: 'expense', cents: 700, category: 'Alimentación', currency: 'EUR', date: '2027-02-03' }];
  state.budgets = [{ id: 'budget', month: '2027-02', category: 'Alimentación', limit: 20000 }];
  const before = getMoneyTotals(state.movements, '2027-02-20');
  ensureFinanceState(state);
  assert.equal(state.movements[0].accountId, 'legacy-USD');
  assert.equal(state.movements[2].accountId, 'legacy-EUR');
  assert.equal(state.movements[1].categoryId, state.budgets[0].categoryId);
  assert.deepEqual(balancesByCurrency(state), { USD: 7500, EUR: -700 });
  assert.ok(state.accounts.every((item) => item.openingBalanceCents === 0));
  assert.deepEqual(getMoneyTotals(state.movements, '2027-02-20'), before);
  assert.equal(getBudgetSummaries(state.budgets, state.movements, '2027-02')[0].spent, 2500);
  const once = structuredClone(state);
  ensureFinanceState(state); ensureFinanceState(state);
  assert.deepEqual(state, once);
});

test('migration avoids id collisions and preserves historical subcategory references idempotently', () => {
  const state = base();
  state.accounts = [account('legacy-USD', 'EUR')];
  state.movements = [{ ...expense('x', undefined, 30), subcategoryId: 'old-sub', subcategory: 'Supermercado' }];
  ensureFinanceState(state);
  assert.equal(state.movements[0].accountId, 'legacy-USD-1');
  const category = state.moneyCategories.find((item) => item.id === state.movements[0].categoryId);
  assert.deepEqual(category.subcategories, [{ id: 'old-sub', name: 'Supermercado', archived: true }]);
  const once = structuredClone(state);
  ensureFinanceState(state);
  assert.deepEqual(state, once);
});

test('long legacy category ids are deterministic, distinct and remap old references while valid ids stay intact', () => {
  const label = 'é'.repeat(60);
  const oldId = `category-expense-${encodeURIComponent(label)}`;
  const validId = 'v'.repeat(256);
  const state = base();
  state.moneyCategories = [{ id: oldId, type: 'expense', name: label, subcategories: [], archived: false }, { id: validId, type: 'expense', name: 'Conservar id existente', subcategories: [], archived: false }];
  state.movements = [{ ...expense('old', undefined, 300), category: label, categoryId: oldId }, { ...expense('same-prefix', undefined, 700), category: label + 'otro' }, { ...expense('valid', undefined, 50), category: 'Conservar id existente', categoryId: validId }];
  state.budgets = [{ id: 'budget', category: label, categoryId: oldId, month: '2027-02', limit: 1000 }];
  const independentlyMigrated = structuredClone(state);
  ensureFinanceState(state); ensureFinanceState(independentlyMigrated);
  const repairedId = state.movements[0].categoryId;
  assert.ok(repairedId.length < 256); assert.match(repairedId, /-[0-9a-f]{8}$/);
  assert.equal(state.budgets[0].categoryId, repairedId);
  assert.notEqual(state.movements[1].categoryId, repairedId);
  assert.equal(state.movements[2].categoryId, validId);
  assert.equal(state.moneyCategories[1].id, validId);
  assert.deepEqual(state, independentlyMigrated);
  const once = structuredClone(state); ensureFinanceState(state); assert.deepEqual(state, once);
});

test('account balances include signed openings, edited/deleted transactions and audited adjustments', () => {
  const state = base();
  state.accounts = [account('bank', 'USD', 20000), account('debt', 'USD', -5000)];
  state.movements = [expense('purchase', 'bank', 2500), { ...expense('salary', 'bank', 10000), type: 'income' }];
  assert.equal(accountBalance(state, 'bank'), 27500);
  state.movements[0].cents = 3000;
  assert.equal(accountBalance(state, 'bank'), 27000);
  state.movements.splice(0, 1);
  assert.equal(accountBalance(state, 'bank'), 30000);
  state.balanceAdjustments.push({ id: 'adjust', accountId: 'bank', deltaCents: -123, date: '2027-02-20', memo: 'Reconciliación' });
  state.accounts[1].archived = true;
  assert.equal(accountBalance(state, 'bank'), 29877);
  assert.deepEqual(balancesByCurrency(state), { USD: 24877 });
  assert.deepEqual(getMoneyTotals(state.movements, '2027-02-20'), { income: 10000, expenses: 0, balance: 10000 });
});

test('same currency transfers conserve totals and cross currency transfers use explicit amounts', () => {
  const state = base();
  state.accounts = [account('bank', 'USD', 10000), account('cash', 'USD'), account('euro', 'EUR', 500)];
  const local = { id: 'local', fromAccountId: 'bank', toAccountId: 'cash', fromCents: 2000, toCents: 2000, date: '2027-02-20', memo: '' };
  assert.equal(validTransfer(state, local), true);
  for (const invalid of [{ ...local, toCents: 1999 }, { ...local, toAccountId: 'bank' }, { ...local, toCents: 0 }, { ...local, fromCents: -1 }, { ...local, fromAccountId: 'missing' }]) assert.equal(validTransfer(state, invalid), false);
  state.moneyTransfers.push(local);
  assert.equal(accountBalance(state, 'bank'), 8000);
  assert.equal(accountBalance(state, 'cash'), 2000);
  assert.deepEqual(balancesByCurrency(state), { USD: 10000, EUR: 500 });
  const foreign = { ...local, id: 'foreign', toAccountId: 'euro', fromCents: 1000, toCents: 925 };
  assert.equal(validTransfer(state, foreign), true);
  state.moneyTransfers.push(foreign);
  assert.deepEqual(balancesByCurrency(state), { USD: 9000, EUR: 1425 });
  const snapshot = financeSnapshot(state, '2027-02-20');
  assert.equal(snapshot.accountBalance, 9000);
  assert.equal(snapshot.income, 0); assert.equal(snapshot.expenses, 0); assert.equal(snapshot.balance, 0);
});

test('snapshots use actual trailing dates and current category identity within the configured period', () => {
  const state = base();
  state.settings.monthStartsOn = 15;
  state.accounts = [account('usd', 'USD', 1000), account('eur', 'EUR', 5000)];
  state.movements = [expense('before', 'usd', 101, '2027-02-13'), expense('older', 'usd', 200, '2027-02-14'), expense('now', 'usd', 300, '2027-02-20'), expense('eur', 'eur', 900, '2027-02-20', 'EUR')];
  ensureFinanceState(state);
  const id = state.movements[2].categoryId;
  state.moneyCategories.find((item) => item.id === id).name = 'Comida';
  const snapshot = financeSnapshot(state, '2027-02-20');
  assert.equal(snapshot.expenses, 300);
  assert.equal(snapshot.accountBalance, 399);
  assert.deepEqual(snapshot.spendingByDay.map((item) => item.day), ['2027-02-14', '2027-02-15', '2027-02-16', '2027-02-17', '2027-02-18', '2027-02-19', '2027-02-20']);
  assert.deepEqual(snapshot.spendingByDay.map((item) => item.value), [200, 0, 0, 0, 0, 0, 300]);
  assert.deepEqual(snapshot.categories, [{ name: 'Comida', cents: 300 }]);
  assert.equal(state.movements[2].category, 'Alimentación');
  assert.equal(financeSnapshot(state, '2027-02-20', { currency: 'EUR', monthStartsOn: 15 }).expenses, 900);
});

function harness() {
  const routes = new Map(), forms = new Map(), actions = new Map();
  globalThis.document = { addEventListener() {} };
  const messages = [];
  let serial = 0;
  const app = {
    today: '2027-02-20', state: base(),
    get settings() { return this.state.settings; },
    t(es, en) { return this.settings.language === 'en' ? en : es; },
    esc: (value = '') => String(value ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('"', '&quot;'),
    icon: () => '', nav: (route) => `data-route="${route}"`, page: ({ title, body }) => `${title}${body}`, heading: (title) => title,
    empty: (_, title, detail = '') => `${title} ${detail}`, date: (day) => day,
    currency: (cents, currency = 'USD') => `${currency} ${(cents / 100).toFixed(2)}`,
    register: (name, fn) => routes.set(name, fn), action: (name, fn) => actions.set(name, fn), form: (name, fn) => forms.set(name, fn),
    id: () => `created-${++serial}`, save: (message) => messages.push(message), toast: (message) => messages.push(message), back() {}, go() {},
  };
  registerMoneyNotes(app);
  return { app, messages, render: (name, params = {}) => routes.get(name)(params), action: (name, data) => actions.get(name)(data), submit(name, values, dataset = {}) {
    const data = new FormData();
    for (const [key, value] of Object.entries(values)) data.set(key, value);
    forms.get(name)(data, { dataset, elements: { amount: { focus() {} }, category: { focus() {} } } });
  } };
}

test('account forms accept debt, adjust the real balance once and preserve used accounts and audit', () => {
  const h = harness();
  h.submit('account-save', { name: 'Tarjeta', type: 'credit', currency: 'USD', amount: '-50,25' });
  const debt = h.app.state.accounts.find((item) => item.name === 'Tarjeta');
  assert.equal(debt.openingBalanceCents, -5025);
  h.submit('movement-save', { type: 'expense', amount: '10', accountId: debt.id, category: 'Compras', date: '2027-02-20', memo: 'Ropa' });
  assert.equal(accountBalance(h.app.state, debt.id), -6025);
  h.submit('account-save', { name: 'Mi tarjeta', type: 'credit', currency: 'EUR', amount: '-55', memo: 'Conciliación' }, { id: debt.id });
  assert.equal(debt.currency, 'USD'); assert.equal(debt.name, 'Mi tarjeta'); assert.equal(debt.openingBalanceCents, -5025);
  assert.equal(accountBalance(h.app.state, debt.id), -5500);
  assert.deepEqual(h.app.state.balanceAdjustments.map(({ accountId, deltaCents, date, memo }) => ({ accountId, deltaCents, date, memo })), [{ accountId: debt.id, deltaCents: 525, date: '2027-02-20', memo: 'Conciliación' }]);
  h.submit('account-save', { name: debt.name, type: debt.type, amount: '-55' }, { id: debt.id });
  assert.equal(h.app.state.balanceAdjustments.length, 1);
  h.action('account-remove', { id: debt.id });
  assert.equal(debt.archived, true); assert.equal(accountBalance(h.app.state, debt.id), -5500);
  h.action('account-remove', { id: debt.id }); assert.equal(debt.archived, false);
  const movement = h.app.state.movements[0];
  h.action('movement-delete-confirm', { id: movement.id });
  assert.equal(accountBalance(h.app.state, debt.id), -4500);
  assert.equal(h.app.state.balanceAdjustments.length, 1);
});

test('unused zero balance accounts can be deleted and the last account is not silently recreated', () => {
  const h = harness();
  const id = h.app.state.accounts[0].id;
  h.action('account-remove', { id });
  ensureFinanceState(h.app.state);
  assert.equal(h.app.state.accounts.length, 0);
  assert.match(h.render('movement-new'), /Primero crea una cuenta/);
  h.submit('account-save', { name: 'Efectivo', type: 'cash', currency: 'USD', amount: '0' });
  assert.equal(h.app.state.accounts.length, 1);
  assert.equal(h.app.state.accounts[0].openingBalanceCents, 0);
});

test('category and subcategory forms preserve history and budgets across renames and archives', () => {
  const h = harness();
  h.submit('money-category-save', { name: 'Mascotas', type: 'expense' });
  const category = h.app.state.moneyCategories.find((item) => item.name === 'Mascotas');
  h.submit('money-category-save', { name: 'Veterinario' }, { categoryId: category.id });
  const sub = category.subcategories[0];
  const values = { type: 'expense', accountId: h.app.state.accounts[0].id, category: category.id, subcategoryId: sub.id, amount: '20', date: '2027-02-20', memo: '' };
  h.submit('movement-save', values);
  h.submit('budget-save', { amount: '100', category: category.id, subcategoryId: sub.id, currency: 'USD' }, { month: '2027-02' });
  h.submit('money-category-save', { name: 'Animales' }, { id: category.id });
  h.submit('money-category-save', { name: 'Clínica' }, { categoryId: category.id, id: sub.id });
  assert.equal(h.app.state.movements[0].category, 'Mascotas');
  assert.equal(h.app.state.movements[0].subcategory, 'Veterinario');
  assert.equal(h.app.state.budgets[0].category, 'Mascotas');
  assert.equal(getBudgetSummaries(h.app.state.budgets, h.app.state.movements, '2027-02')[0].spent, 2000);
  h.action('money-category-remove', { id: sub.id, categoryId: category.id });
  h.action('money-category-remove', { id: category.id });
  assert.equal(sub.archived, true); assert.equal(category.archived, true);
  assert.match(h.render('movement-edit', { id: h.app.state.movements[0].id }), /Clínica/);
  const count = h.app.state.movements.length;
  h.submit('movement-save', values); assert.equal(h.app.state.movements.length, count);
  h.action('money-category-remove', { id: category.id }); assert.equal(category.archived, false);
  h.submit('money-category-save', { name: 'Temporal', type: 'income' });
  const unused = h.app.state.moneyCategories.find((item) => item.name === 'Temporal');
  h.action('money-category-remove', { id: unused.id }); ensureFinanceState(h.app.state);
  assert.ok(!h.app.state.moneyCategories.some((item) => item.id === unused.id));
});

test('movement account dictates currency and transfer form rejects unequal same currency amounts', () => {
  const h = harness();
  h.app.state.accounts.push(account('eur', 'EUR', 10000), account('usd', 'USD', 10000));
  h.submit('movement-save', { type: 'income', accountId: 'eur', currency: 'USD', category: 'Sueldo', amount: '25.50', date: '2027-02-20', memo: '' });
  assert.equal(h.app.state.movements[0].currency, 'EUR');
  h.submit('transfer-save', { fromAccountId: 'usd', toAccountId: h.app.state.accounts[0].id, amount: '10', received: '9', date: '2027-02-20', memo: '' });
  assert.equal(h.app.state.moneyTransfers.length, 0);
  h.submit('transfer-save', { fromAccountId: 'usd', toAccountId: 'eur', amount: '10', received: '9.25', date: '2027-02-20', memo: '' });
  assert.equal(h.app.state.moneyTransfers.length, 1);
  assert.equal(accountBalance(h.app.state, 'usd'), 9000); assert.equal(accountBalance(h.app.state, 'eur'), 13475);
  h.action('transfer-delete', { id: h.app.state.moneyTransfers[0].id });
  assert.equal(accountBalance(h.app.state, 'usd'), 10000);
  h.app.settings.language = 'en';
  assert.match(h.render('money', { view: 'statistics' }), /Last 7 days/);
  assert.match(h.render('account-new'), /Opening balance/);
  assert.match(h.render('money', { view: 'categories' }), /New category/);
});
