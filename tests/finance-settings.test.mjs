import test from 'node:test';
import assert from 'node:assert/strict';
import { financialPeriod, financialPeriodForMonth, periodLabel, recordCurrency, SUPPORTED_CURRENCIES } from '../src/finance-settings.js';
import { getMoneyTotals, getBudgetSummaries, registerMoneyNotes } from '../src/money-notes.js';
import { registerPlanning, sortCalendarEntries, weekStart } from '../src/planning.js';
import { registerDayModules } from '../src/day-modules.js';

test('financial periods clamp independently across February, leap years and year boundaries', () => {
  assert.deepEqual(financialPeriod('2027-01-30', 31), { key: '2026-12', start: '2026-12-31', end: '2027-01-30', nextStart: '2027-01-31' });
  assert.deepEqual(financialPeriod('2027-01-31', 31), { key: '2027-01', start: '2027-01-31', end: '2027-02-27', nextStart: '2027-02-28' });
  assert.equal(financialPeriod('2027-02-27', 31).key, '2027-01');
  assert.equal(financialPeriod('2027-02-28', 31).key, '2027-02');
  assert.deepEqual(financialPeriodForMonth('2027-02', 31), { key: '2027-02', start: '2027-02-28', end: '2027-03-30', nextStart: '2027-03-31' });
  assert.equal(financialPeriodForMonth('2028-02', 31).start, '2028-02-29');
  assert.equal(financialPeriod('2027-01-01', 15).start, '2026-12-15');
  assert.equal(financialPeriod('2027-01-15', 15).start, '2027-01-15');
  assert.equal(financialPeriod('2027-01', 15).start, '2027-01-15');
  assert.equal(financialPeriodForMonth('2027-12', 31).nextStart, '2028-01-31');
});

test('every day belongs to exactly one adjacent financial period for all configured start days', () => {
  for (let startsOn = 1; startsOn <= 31; startsOn++) {
    let cursor = '2027-01-01';
    for (let index = 0; index < 425; index++) {
      const period = financialPeriod(cursor, startsOn);
      assert.ok(period.start <= cursor && cursor < period.nextStart, `${cursor}, ${startsOn}`);
      assert.equal(financialPeriod(period.nextStart, startsOn).start, period.nextStart);
      cursor = new Date(new Date(`${cursor}T12:00:00Z`).getTime() + 86_400_000).toISOString().slice(0, 10);
    }
  }
});

test('legacy USD totals retain the two argument API and mixed currencies never combine', () => {
  const movements = [
    { type: 'income', cents: 10000, date: '2027-01-31' },
    { type: 'expense', cents: 1000, date: '2027-02-01', currency: 'USD' },
    { type: 'expense', cents: 2000, date: '2027-02-27', currency: 'USD' },
    { type: 'expense', cents: 9000, date: '2027-02-28', currency: 'USD' },
    { type: 'income', cents: 75000, date: '2027-02-04', currency: 'COP' },
  ];
  const original = structuredClone(movements);
  assert.deepEqual(getMoneyTotals(movements, '2027-02-20'), { income: 0, expenses: 12000, balance: -12000 });
  assert.deepEqual(getMoneyTotals(movements, '2027-02-20', { monthStartsOn: 31, currency: 'USD' }), { income: 10000, expenses: 3000, balance: 7000 });
  assert.deepEqual(getMoneyTotals(movements, '2027-01', { monthStartsOn: 31, currency: 'COP' }), { income: 75000, expenses: 0, balance: 75000 });
  assert.deepEqual(getMoneyTotals(movements, '2027-02-20', { monthStartsOn: 31, currency: 'EUR' }), { income: 0, expenses: 0, balance: 0 });
  assert.deepEqual(movements, original);
  assert.equal(recordCurrency({}), 'USD');
  assert.deepEqual(SUPPORTED_CURRENCIES, ['USD', 'EUR', 'COP', 'MXN', 'PEN', 'ARS', 'GBP']);
  assert.match(periodLabel('2027-01', { monthStartsOn: 31 }, 'en-US'), /Jan 31, 2027.*Feb 27, 2027/);
});

test('budgets use the period start month and category plus currency', () => {
  const budgets = [
    { id: 'legacy', month: '2027-01', category: 'Food', limit: 5000 },
    { id: 'euro', month: '2027-01', category: 'Food', limit: 7000, currency: 'EUR' },
    { id: 'next', month: '2027-02', category: 'Food', limit: 9000 },
  ];
  const movements = [
    { type: 'expense', date: '2027-01-30', category: 'Food', cents: 999 },
    { type: 'expense', date: '2027-01-31', category: 'Food', cents: 1000 },
    { type: 'expense', date: '2027-02-27', category: 'Food', cents: 2000, currency: 'EUR' },
    { type: 'expense', date: '2027-02-28', category: 'Food', cents: 999 },
    { type: 'income', date: '2027-02-01', category: 'Food', cents: 999 },
  ];
  assert.deepEqual(getBudgetSummaries(budgets, movements, '2027-01', { monthStartsOn: 31 }).map(({ id, spent, available }) => ({ id, spent, available })), [{ id: 'legacy', spent: 1000, available: 4000 }]);
  const [euro] = getBudgetSummaries(budgets, movements, '2027-01', { monthStartsOn: 31, currency: 'EUR' });
  assert.equal(euro.id, 'euro');
  assert.equal(euro.spent, 2000);
  assert.equal(euro.available, 5000);
});

function harness() {
  const routes = new Map(), actions = new Map(), forms = new Map(), listeners = new Map();
  const messages = [];
  const escape = (value = '') => String(value ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('"', '&quot;');
  globalThis.document = { addEventListener(type, callback) { const list = listeners.get(type) ?? []; list.push(callback); listeners.set(type, list); } };
  let sequence = 0, rendered = '', active = { route: 'money', params: {} };
  const app = {
    today: '2027-02-20',
    state: { settings: { language: 'es', currency: 'USD', monthStartsOn: 31, weekStartsOn: 1, calendarView: 'month', calendarSort: 'time' }, movements: [], budgets: [], notes: [], medication: [], medicationLog: {}, calendarEvents: [], reminders: [], routines: [], sessions: [], habits: [] },
    get settings() { return this.state.settings; },
    get locale() { return this.settings.language === 'en' ? 'en-US' : 'es-EC'; },
    t(es, en) { return this.settings.language === 'en' ? en : es; },
    esc: escape, icon: () => '', nav: (route) => `data-route="${route}"`,
    page: ({ title, subtitle = '', body = '', actions = '' }) => `<h1>${title}</h1>${subtitle}${actions}${body}`,
    heading: (title, detail = '') => `<h2>${title}</h2>${detail}`,
    empty: (_, title, detail = '') => `${title} ${detail}`,
    date: (day) => day,
    currency(cents, currency = this.settings.currency) { return `${currency} ${(cents / 100).toFixed(2)}`; },
    shift: (day, offset) => new Date(new Date(`${day}T12:00:00Z`).getTime() + offset * 86_400_000).toISOString().slice(0, 10),
    register: (name, handler) => routes.set(name, handler), action: (name, handler) => actions.set(name, handler), form: (name, handler) => forms.set(name, handler),
    id: () => `new-${++sequence}`, save: (message) => messages.push(message), toast: (message) => messages.push(message), back() {},
    go(route, params = {}) { active = { route, params }; this.render(); },
    render() { rendered = routes.get(active.route)(active.params); },
  };
  registerMoneyNotes(app); registerPlanning(app); registerDayModules(app);
  return {
    app, messages, get html() { return rendered; },
    render(route, params = {}) { app.go(route, params); return rendered; },
    submit(name, values, dataset = {}) { const data = new FormData(); for (const [key, value] of Object.entries(values)) data.set(key, value); forms.get(name)(data, { dataset, elements: { amount: { focus() {} }, category: { focus() {} } } }); },
    action: (name, data) => actions.get(name)(data),
  };
}

test('new transactions use the selected currency while editing preserves legacy currency and filtering', () => {
  const h = harness();
  h.app.state.movements.push({ id: 'legacy', date: '2027-02-01', type: 'expense', cents: 1234, category: 'Food', memo: 'Original USD' });
  h.app.settings.currency = 'EUR';
  assert.deepEqual(h.app.moneyTotals(), { income: 0, expenses: 0, balance: 0 });
  assert.doesNotMatch(h.render('money'), /Original USD/);
  assert.match(h.render('money', { currency: 'USD' }), /Original USD/);
  assert.match(h.render('movement-edit', { id: 'legacy' }), /value="USD" selected/);
  h.submit('movement-save', { amount: '12.34', type: 'expense', category: 'Food', date: '2027-02-01', memo: 'Edited USD' }, { id: 'legacy' });
  assert.equal(h.app.state.movements[0].currency, 'USD');
  h.submit('movement-save', { amount: '20,25', type: 'income', category: 'Salary', date: '2027-02-20', memo: 'New EUR' });
  assert.equal(h.app.state.movements.find(({ memo }) => memo === 'New EUR').currency, 'EUR');
  assert.deepEqual(h.app.moneyTotals(), { income: 2025, expenses: 0, balance: 2025 });
  assert.match(h.render('movement-new', { month: '2027-02' }), /value="2027-02-28"/);
  const count = h.app.state.movements.length;
  h.submit('movement-save', { amount: '1.234', type: 'income', category: 'Salary', date: '2027-02-20', memo: '' });
  assert.equal(h.app.state.movements.length, count);
});

test('same category budgets can coexist across currencies, and editing retains original currency', () => {
  const h = harness();
  h.submit('budget-save', { amount: '100', category: 'Food', currency: 'USD' }, { month: '2027-01' });
  h.app.settings.currency = 'EUR';
  h.submit('budget-save', { amount: '200', category: 'Food' }, { month: '2027-01' });
  assert.equal(h.app.state.budgets.length, 2);
  const usd = h.app.state.budgets.find(({ currency }) => currency === 'USD');
  h.submit('budget-save', { amount: '125', category: 'Food' }, { month: '2027-01', id: usd.id });
  assert.equal(h.app.state.budgets.find(({ id }) => id === usd.id).currency, 'USD');
  h.submit('budget-save', { amount: '300', category: 'Food' }, { month: '2027-01' });
  assert.equal(h.app.state.budgets.length, 2);
});

test('calendar week starts and sort modes use settings, with an actual multi-day agenda', () => {
  assert.equal(weekStart('2027-01-01', 1), '2026-12-28');
  assert.equal(weekStart('2027-01-01', 0), '2026-12-27');
  assert.equal(weekStart('2027-01-01', 6), '2026-12-26');
  const entries = [{ title: 'Zulu', time: '08:00', kind: 'reminder' }, { title: 'Alpha', time: '09:00', kind: 'event' }];
  assert.equal(sortCalendarEntries(entries, 'time')[0].title, 'Zulu');
  assert.equal(sortCalendarEntries(entries, 'title')[0].title, 'Alpha');
  assert.equal(sortCalendarEntries(entries, 'type')[0].kind, 'event');
  const h = harness();
  h.app.settings.weekStartsOn = 0;
  assert.match(h.render('calendar', { view: 'week' }), /data-day="2027-02-14"/);
  h.app.settings.weekStartsOn = 6;
  assert.match(h.render('calendar', { view: 'week' }), /data-day="2027-02-20"/);
  h.app.state.calendarEvents.push({ id: 'future', title: 'Future title', date: '2027-02-22', time: '10:00', notes: '' });
  h.app.settings.calendarView = 'agenda';
  const html = h.render('calendar');
  assert.match(html, /planning-agenda-day/);
  assert.match(html, /Future title/);
  assert.match(html, /2027-02-22/);
  assert.doesNotMatch(html, /class="planning-calendar-grid"/);
});

test('language changes update module UI immediately and preserve notes and the rolling seven-day habit history', () => {
  const h = harness();
  h.app.state.notes.push({ id: 'note', title: 'Mi título', content: 'Contenido personal', tags: ['Ideas'], updatedAt: '2027-02-01T10:00:00Z' });
  h.app.state.habits.push({ id: 'habit', title: 'Leer', history: ['2027-02-14', '2027-02-20'] });
  const original = structuredClone(h.app.state.notes);
  assert.match(h.render('notes'), /Buscar notas/);
  h.app.settings.language = 'en';
  assert.match(h.render('notes'), /Search notes/);
  assert.match(h.html, /Mi título/);
  assert.match(h.html, /Contenido personal/);
  assert.deepEqual(h.app.state.notes, original);
  const habits = h.render('habits');
  assert.match(habits, /Last 7 days/);
  assert.match(habits, /2 of 7 days/);
  assert.match(habits, /2027-02-14/);
  assert.doesNotMatch(habits, /2027-02-13/);
  assert.match(h.render('calendar'), /Calendar/);
  assert.match(h.render('medication-new'), /Cancel/);
});
