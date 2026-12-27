import test from 'node:test';
import assert from 'node:assert/strict';
import { creditPayments } from '../src/credit-payments.js';
import { registerPlanning } from '../src/planning.js';
import { renderHome } from '../src/home.js';
import { defaultSettings } from '../src/preferences.js';
import { buildNotificationPlan } from '../src/notification-schedule.js';

const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const card = (id, paymentDay = 5, patch = {}) => ({ id, name: id, type: 'credit', currency: 'USD', openingBalanceCents: -10000, paymentDay, archived: false, ...patch });
const state = () => ({ settings: defaultSettings(), accounts: [card('Tarjeta principal')], movements: [], moneyTransfers: [], balanceAdjustments: [], habits: [], reminders: [], medication: [], medicationLog: {}, calendarEvents: [], routines: [], sessions: [], meals: [] });
function harness(day = '2026-12-04') {
  const routes = new Map();
  globalThis.document = { addEventListener() {} };
  const app = { state: state(), today: day, now: `${day}T08:00`, locale: 'es-EC', get settings() { return this.state.settings; },
    t: es => es, esc, icon: () => '', nav: (route, params = {}) => `data-route="${route}" data-params="${esc(JSON.stringify(params))}"`,
    date: value => value, currency: value => `$${(value / 100).toFixed(2)}`, periodLabel: () => 'diciembre', heading: title => `<h2>${title}</h2>`,
    empty: (_, title) => title, page: ({ body }) => body, register: (name, fn) => routes.set(name, fn), action() {}, form() {},
    nextRoutine: () => null, nextMeal: () => null, moneyTotals: () => ({ income: 0, expenses: 0, balance: 0 }) };
  registerPlanning(app);
  return { app, routes };
}

test('credit due dates are derived without mutations, clamp shorter months and filter unavailable debt/date records', () => {
  const s = state(); s.accounts = [card('A', 31), card('B', 31, { archived: true }), card('C', null), card('D', 3, { openingBalanceCents: 0 }), card('E', 4, { type: 'bank' })];
  const before = structuredClone(s);
  assert.deepEqual(creditPayments(s, { from: '2028-02-01', to: '2028-03-31' }).map(p => [p.accountId, p.date]), [['A', '2028-02-29'], ['A', '2028-03-31']]);
  assert.deepEqual(s, before);
  assert.deepEqual(creditPayments(s, { from: '2026-02-30', to: '2026-03-31' }), []);
  assert.deepEqual(creditPayments(s, { from: '2026-03-31', to: '2026-03-01' }), []);
});

test('Hoy shows today, tomorrow and the nearest later card payment in a short list without an amount due', () => {
  const { app } = harness();
  app.state.accounts = [card('Tarjeta mañana', 5), card('Tarjeta hoy', 4), card('Tarjeta próxima', 10), card('Tarjeta lejana', 20)];
  const html = renderHome(app);
  assert.match(html, /Pilas con tus tarjetas/);
  assert.match(html, /Tarjeta hoy/);
  assert.match(html, /Tarjeta mañana/);
  assert.match(html, /Tarjeta próxima/);
  assert.doesNotMatch(html, /Tarjeta lejana/);
  assert.match(html, /Hoy · Fecha de pago/);
  assert.match(html, /Mañana · Fecha de pago/);
  assert.match(html, /2026-12-10 · Fecha de pago/);
  assert.match(html, /&quot;collection&quot;:&quot;accounts&quot;/);
  assert.match(html, /Revisa el monto a pagar con tu banco/);
  app.state.settings.hiddenHomeSections = ['money'];
  assert.doesNotMatch(renderHome(app), /Pilas con tus tarjetas/);
});

test('calendar card payments open the same account and never create a duplicate reminder/event', () => {
  const { app, routes } = harness();
  app.state.calendarEvents.push({ id: 'birthday', title: 'Cumpleaños', date: '2026-12-05', time: '', notes: '', important: true });
  const before = structuredClone(app.state);
  const entries = app.calendarEntries('2026-12-05');
  const payment = entries.find(entry => entry.kind === 'credit');
  assert.ok(payment);
  assert.equal(payment.title, 'Tarjeta principal');
  assert.equal(payment.detail, 'Fecha de pago de tarjeta');
  assert.equal(payment.route, 'record-detail');
  assert.deepEqual(payment.params, { collection: 'accounts', id: 'Tarjeta principal' });
  assert.equal(entries.filter(entry => entry.kind === 'credit').length, 1);
  assert.deepEqual(app.state, before);
  assert.match(routes.get('calendar')({ day: '2026-12-05', view: 'agenda' }), /Fecha de pago de tarjeta/);
  app.state.moneyTransfers.push({ id: 'pay', fromAccountId: 'bank', toAccountId: 'Tarjeta principal', fromCents: 10000, toCents: 10000, date: '2026-12-04' });
  assert.equal(app.calendarEntries('2026-12-05').some(entry => entry.kind === 'credit'), false);
});

test('notifications and calendar agree on a year-boundary due date even when alerts are switched off in the UI', () => {
  const { app } = harness('2026-12-31'); app.state.accounts[0].paymentDay = 1;
  app.state.settings.notifications.enabled = true;
  const plan = buildNotificationPlan(app.state, app.settings, new Date(2026, 11, 31, 8), { permission: 'granted', horizonDays: 3 });
  const due = creditPayments(app.state, { from: '2026-12-31', to: '2027-01-02' })[0];
  assert.equal(due.date, '2027-01-01');
  assert.ok(plan.notifications.filter(n => n.extra.kind === 'credit').every(n => n.extra.dueDate === due.date));
  assert.ok(app.calendarEntries(due.date).some(entry => entry.kind === 'credit'));
  app.state.settings.notifications.credit = false;
  assert.ok(app.calendarEntries(due.date).some(entry => entry.kind === 'credit'));
  const off = buildNotificationPlan(app.state, app.settings, new Date(2026, 11, 31, 8), { permission: 'granted', horizonDays: 3 });
  assert.equal(off.notifications.some(n => n.extra.kind === 'credit'), false);
});

test('paying, removing the date, archiving or deleting an account updates both visible surfaces immediately', () => {
  for (const patch of [{ paymentDay: null }, { archived: true }, { openingBalanceCents: 0 }, { openingBalanceCents: 200 }]) {
    const { app } = harness(); Object.assign(app.state.accounts[0], patch);
    assert.doesNotMatch(renderHome(app), /Pilas con tus tarjetas/);
    assert.equal(app.calendarEntries('2026-12-05').some(entry => entry.kind === 'credit'), false);
  }
  const { app } = harness(); app.state.accounts = [];
  assert.doesNotMatch(renderHome(app), /Pilas con tus tarjetas/);
  assert.equal(app.calendarEntries('2026-12-05').some(entry => entry.kind === 'credit'), false);
});
