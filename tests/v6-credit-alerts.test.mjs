import test from 'node:test';
import assert from 'node:assert/strict';
import { buildNotificationPlan, shouldDismissDelivered } from '../src/notification-schedule.js';
import { createNotificationController } from '../src/notification-controller.js';
import { accountBalance, financeSnapshot } from '../src/finance-ledger.js';
import { registerMoneyNotes } from '../src/money-notes.js';

const state = () => ({ accounts: [{ id: 'card', name: 'Mi tarjeta', type: 'credit', currency: 'USD', openingBalanceCents: -10000, paymentDay: 5, statementDay: null, archived: false }], movements: [], moneyTransfers: [], balanceAdjustments: [], reminders: [], medication: [], calendarEvents: [], medicationLog: {} });
const settings = () => ({ language: 'es', notifications: { enabled: true, credit: true, reminders: true, medication: true, calendar: true, capture: false } });
const plan = (s = state(), prefs = settings(), now = new Date(2026, 11, 3, 12), options = {}) => buildNotificationPlan(s, prefs, now, { permission: 'granted', horizonDays: 5, ...options });

test('card reminders use the optional payment day, previous day and same day at 09:00, without assuming minimum payment', () => {
  const list = plan().notifications.filter(n => n.extra.kind === 'credit');
  assert.equal(list.length, 2);
  assert.deepEqual(list.map(n => [n.extra.date, n.extra.time, n.extra.dueDate]), [['2026-12-04', '09:00', '2026-12-05'], ['2026-12-05', '09:00', '2026-12-05']]);
  assert.ok(list.every(n => n.channelId === 'moven-credit' && n.extra.route === 'money' && n.extra.recordId === 'card'));
  assert.ok(list.every(n => n.schedule.at.getHours() === 9 && !/100[.,]00/.test(n.body)));
  assert.match(list[0].body, /Mañana/);
  assert.match(list[1].body, /Hoy/);
});

test('missing or invalid due dates, ordinary/archived accounts, no debt and explicit opt-out produce no card alerts', () => {
  for (const patch of [{ paymentDay: null }, { paymentDay: 0 }, { paymentDay: 32 }, { paymentDay: 1.5 }, { paymentDay: '5' }, { type: 'bank' }, { archived: true }, { openingBalanceCents: 0 }, { openingBalanceCents: 2500 }]) {
    const s = state(); Object.assign(s.accounts[0], patch);
    assert.equal(plan(s).notifications.length, 0, JSON.stringify(patch));
  }
  const prefs = settings(); prefs.notifications.credit = false;
  assert.equal(plan(state(), prefs).notifications.length, 0);
  prefs.notifications.credit = true; prefs.notifications.enabled = false;
  assert.equal(plan(state(), prefs).notifications.length, 0);
  assert.equal(plan(state(), settings(), undefined, { permission: 'denied' }).notifications.length, 0);
});

test('month-end payment dates clamp in February and their previous-day alerts cross years correctly', () => {
  const s = state(); s.accounts[0].paymentDay = 31;
  const leap = plan(s, settings(), new Date(2028, 1, 27, 8), { horizonDays: 4 }).notifications;
  assert.deepEqual(leap.map(n => n.extra.date), ['2028-02-28', '2028-02-29']);
  s.accounts[0].paymentDay = 1;
  const year = plan(s, settings(), new Date(2026, 11, 30, 12), { horizonDays: 4 }).notifications;
  assert.deepEqual(year.map(n => n.extra.date), ['2026-12-31', '2027-01-01']);
  assert.ok(year.every(n => n.extra.dueDate === '2027-01-01'));
});

test('paying a card reduces its debt without another expense and removes future and delivered card alerts', () => {
  const s = state(), prefs = settings();
  const old = plan(s, prefs).notifications;
  s.accounts.push({ id: 'bank', type: 'bank', name: 'Banco', currency: 'USD', openingBalanceCents: 20000 });
  const expenses = financeSnapshot(s, '2026-12-03').expenses;
  s.moneyTransfers.push({ id: 'payment', fromAccountId: 'bank', toAccountId: 'card', fromCents: 10000, toCents: 10000, date: '2026-12-03' });
  assert.equal(accountBalance(s, 'card'), 0);
  assert.equal(financeSnapshot(s, '2026-12-03').expenses, expenses);
  assert.equal(plan(s, prefs).notifications.length, 0);
  assert.ok(old.every(n => shouldDismissDelivered(n, s, prefs)));
});

test('editing or deleting a card invalidates old alerts; they share earliest-first limits with other modules', () => {
  const s = state(), prefs = settings();
  const old = plan(s, prefs).notifications;
  s.accounts[0].paymentDay = 6;
  assert.ok(old.every(n => shouldDismissDelivered(n, s, prefs)));
  assert.ok(plan(s, prefs).notifications.every(n => !old.some(previous => previous.id === n.id)));
  s.reminders.push({ id: 'task', title: 'Revisar', date: '2026-12-04', time: '08:00', completed: false });
  const limited = plan(s, prefs, undefined, { maximum: 1 });
  assert.equal(limited.notifications[0].extra.kind, 'reminders');
  assert.equal(limited.truncated, true);
  s.accounts = [];
  assert.ok(old.every(n => shouldDismissDelivered(n, s, prefs)));
});

test('past alerts are not regenerated and iOS uses a thread instead of an Android channel', () => {
  const list = plan(state(), settings(), new Date(2026, 11, 5, 9)).notifications;
  assert.equal(list.length, 0);
  const ios = plan(state(), { ...settings(), language: 'en' }, undefined, { platform: 'ios' }).notifications;
  assert.equal(ios.length, 2);
  assert.ok(ios.every(n => n.threadIdentifier === 'moven-credit' && !Object.hasOwn(n, 'channelId')));
  assert.match(ios[0].body, /Tomorrow/);
});

test('native reconciliation creates the credit channel and cancels its scheduled alerts after payment', async () => {
  const s = state(), prefs = settings(), pending = new Map(), channels = [];
  const notifications = {
    checkPermissions: async () => ({ display: 'granted' }), checkExactNotificationSetting: async () => ({ exact_alarm: 'denied' }),
    getPending: async () => ({ notifications: [...pending.values()] }), getDeliveredNotifications: async () => ({ notifications: [] }),
    createChannel: async channel => channels.push(channel), listChannels: async () => ({ channels }),
    schedule: async ({ notifications: list }) => { list.forEach(n => pending.set(n.id, n)); },
    cancel: async ({ notifications: list }) => { list.forEach(n => pending.delete(n.id)); },
  };
  const controller = createNotificationController({ notifications, platform: 'android', getState: () => s, getSettings: () => prefs, now: () => new Date(2026, 11, 3, 12) });
  await controller.sync();
  assert.ok(channels.some(c => c.id === 'moven-credit'));
  assert.ok([...pending.values()].some(n => n.extra.kind === 'credit'));
  s.accounts[0].openingBalanceCents = 0;
  await controller.sync();
  assert.equal(pending.size, 0);
});

test('historical transaction capture preselects its chosen day while editing keeps the original date', () => {
  const routes = new Map();
  globalThis.document = { addEventListener() {} };
  const s = state(); s.settings = { currency: 'USD' }; s.budgets = []; s.notes = [];
  s.accounts[0].type = 'bank';
  s.movements.push({ id: 'purchase', accountId: 'card', type: 'expense', cents: 100, date: '2026-11-20', category: 'Alimentación', currency: 'USD', memo: '' });
  const app = { state: s, today: '2026-12-03', esc: value => String(value ?? ''), icon: () => '', nav: () => '', page: ({ body }) => body, empty: () => '', heading: () => '', currency: value => String(value), date: value => value, register: (name, fn) => routes.set(name, fn), action() {}, form() {} };
  registerMoneyNotes(app);
  assert.match(routes.get('movement-new')({ day: '2026-11-25' }), /name="date" type="date" value="2026-11-25"/);
  assert.match(routes.get('movement-edit')({ id: 'purchase', day: '2026-11-25' }), /name="date" type="date" value="2026-11-20"/);
  assert.match(routes.get('movement-new')({ day: '2026-02-30' }), /name="date" type="date" value="2026-12-03"/);
});
