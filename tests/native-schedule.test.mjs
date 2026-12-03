import test from 'node:test';
import assert from 'node:assert/strict';
import { buildNotificationPlan, localScheduleDate, dayISO, shouldDismissDelivered, deepLinkDestination, ownsNotification } from '../src/notification-schedule.js';

const settings = () => ({ language: 'es', notifications: { enabled: true, reminders: true, medication: true, capture: false, captureTime: '20:00' } });
const state = () => ({ reminders: [], medication: [], medicationLog: {} });
const now = () => new Date(2026, 11, 3, 12, 0, 0);
const plan = (records, preferences = settings(), date = now(), options = {}) => buildNotificationPlan(records, preferences, date, { permission: 'granted', horizonDays: 3, ...options });
const medication = (times = ['09:00', '12:00', '20:30']) => ({ id: 'medicine', schedules: [{ start: '2026-12-01', name: 'Medicación diaria', dose: 'Una toma', times }] });

test('OS permission and the saved enable switch are both required', () => {
  const records = { ...state(), medication: [medication()] };
  assert.equal(buildNotificationPlan(records, settings(), now()).notifications.length, 0);
  assert.equal(plan(records, settings(), now(), { permission: 'denied' }).notifications.length, 0);
  assert.equal(plan(records, settings(), now(), { permission: 'prompt' }).notifications.length, 0);
  const off = settings(); off.notifications.enabled = false;
  assert.equal(plan(records, off).notifications.length, 0);
});

test('local wall clock validates calendar dates and 24-hour times', () => {
  for (const time of ['24:00', '12:60', '9:00', '12:00 PM', '', null]) assert.equal(localScheduleDate('2026-12-03', time), null);
  assert.equal(localScheduleDate('2026-02-30', '09:00'), null);
  assert.equal(localScheduleDate('2026-13-01', '09:00'), null);
  assert.equal(localScheduleDate('2026-12-03', '00:00').getHours(), 0);
  assert.equal(localScheduleDate('2026-12-03', '12:00').getHours(), 12);
  assert.equal(localScheduleDate('2026-12-03', '23:59').getHours(), 23);
});

test('past and exactly-now doses do not generate fresh alerts; noon stays noon', () => {
  const records = { ...state(), medication: [medication()] };
  const notifications = plan(records).notifications;
  assert.deepEqual(notifications.filter(item => item.extra.date === '2026-12-03').map(item => item.extra.time), ['20:30']);
  assert.equal(notifications.find(item => item.extra.date === '2026-12-04' && item.extra.time === '12:00').schedule.at.getHours(), 12);
  assert.ok(notifications.every(item => item.schedule.at > now()));
  assert.ok(notifications.every(item => item.isExactNotification === false && item.isExactMandatory === false));
});

test('completed, cancelled and invalid reminders leave the desired schedule', () => {
  const records = { ...state(), reminders: [
    { id: 'valid', title: 'Internet', date: '2026-12-03', time: '18:00' },
    { id: 'done', date: '2026-12-03', time: '18:00', completed: true },
    { id: 'cancelled', date: '2026-12-03', time: '18:00', cancelled: true },
    { id: 'past', date: '2026-12-02', time: '18:00' },
    { id: 'invalid', date: '2026-12-03', time: '29:00' },
  ] };
  const before = plan(records).notifications;
  assert.deepEqual(before.map(item => item.extra.recordId), ['valid']);
  records.reminders[0].completed = true;
  const afterIds = new Set(plan(records).notifications.map(item => item.id));
  assert.ok(before.every(item => !afterIds.has(item.id)), 'reconciliation must cancel these IDs');
  assert.equal(shouldDismissDelivered(before[0], records, settings()), true);
});

test('taken and omitted doses are suppressed, and future schedule edits respect their start day', () => {
  const record = medication(['20:30']);
  record.schedules.push({ start: '2026-12-04', name: 'Nuevo horario', times: ['08:00', '21:00'] });
  const records = { ...state(), medication: [record], medicationLog: { 'medicine|2026-12-03|20:30': 'taken', 'medicine|2026-12-04|08:00': 'omitted' } };
  const notifications = plan(records).notifications;
  assert.deepEqual(notifications.map(item => [item.extra.date, item.extra.time]), [
    ['2026-12-04', '21:00'], ['2026-12-05', '08:00'], ['2026-12-05', '21:00'],
  ]);
  assert.ok(notifications.every(item => item.title === 'Nuevo horario'));
  record.cancelled = true;
  assert.equal(plan(records).notifications.length, 0);
});

test('capture reminders have their own channel, use the configured clock, and cross midnight locally', () => {
  const preferences = settings();
  Object.assign(preferences.notifications, { reminders: false, medication: false, capture: true, captureTime: '00:05' });
  const notifications = plan(state(), preferences, new Date(2026, 11, 3, 23, 59)).notifications;
  assert.equal(notifications[0].extra.date, '2026-12-04');
  assert.equal(notifications[0].schedule.at.getMinutes(), 5);
  assert.equal(notifications[0].channelId, 'moven-capture');
  preferences.notifications.captureTime = 'invalid';
  assert.equal(plan(state(), preferences).notifications.length, 0);
});

test('IDs remain stable, edits replace the old identity, and quota preserves earliest alerts', () => {
  const records = { ...state(), medication: [medication(['20:30'])] };
  const first = plan(records).notifications;
  assert.deepEqual(first.map(item => item.id), plan(records).notifications.map(item => item.id));
  records.medication[0].schedules[0].times = ['21:00'];
  assert.ok(plan(records).notifications.every(item => !first.some(old => old.id === item.id)));
  const limited = plan(records, settings(), now(), { maximum: 1 });
  assert.equal(limited.notifications.length, 1);
  assert.equal(limited.truncated, true);
  assert.equal(limited.notifications[0].extra.date, '2026-12-03');
  assert.equal(ownsNotification(limited.notifications[0]), true);
  assert.equal(ownsNotification({ id: 7 }), false);
});

test('deep links only allow the four read/navigation widget destinations', () => {
  for (const route of ['today', 'money', 'habits', 'capture']) assert.equal(deepLinkDestination(`moven://app/${route}`), route);
  for (const url of ['https://app/today', 'moven://other/today', 'moven://app/delete', 'invalid', undefined]) assert.equal(deepLinkDestination(url), null);
  assert.equal(dayISO(new Date(2026, 11, 3, 0, 1)), '2026-12-03');
});
