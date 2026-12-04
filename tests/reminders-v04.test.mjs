import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { registerDayModules, reminderStatus } from '../src/day-modules.js';
import { validReminderDate, minimumReminderMoment, validateReminderSchedule, reminderFormBounds } from '../src/reminder-validation.js';

const now = '2026-12-03T10:30';
const values = object => { const data = new FormData(); for (const [key, value] of Object.entries(object)) data.set(key, value); return data; };
const schedule = (date = '2026-12-03', time = '10:31', extra = {}) => ({ date, time, now, ...extra });

function harness(state = {}, { confirm = true, saves = true } = {}) {
  const routes = new Map(), forms = new Map(), actions = new Map(), listeners = new Map();
  const messages = [], confirmations = [], navigations = [], commits = [];
  let saved = 0, backs = 0, id = 0;
  globalThis.document = { addEventListener(name, fn) { listeners.set(name, [...(listeners.get(name) ?? []), fn]); } };
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const app = {
    state: { habits: [], reminders: [], ...state }, today: '2026-12-03', now, locale: 'es-EC',
    t: es => es, esc, icon: name => `<i>${name}</i>`, nav: name => `data-route="${name}"`,
    register: (name, fn) => routes.set(name, fn), form: (name, fn) => forms.set(name, fn), action: (name, fn) => actions.set(name, fn),
    page: ({ body }) => body, heading: title => title, empty: (_, title) => title,
    date: value => value, shift: date => date, id: () => `new-${++id}`,
    toast: message => messages.push(message), save: () => { saved++; }, back: () => { backs++; }, render() {},
    go: (name, params, options) => navigations.push({ name, params, options }),
    async commitState(next, message) { commits.push(structuredClone(next)); if (!saves) return false; this.state = next; messages.push(message); return true; },
    async confirmDeletion(request) { confirmations.push(request); return confirm ? request.onConfirm() : false; },
  };
  registerDayModules(app);
  return { app, messages, confirmations, navigations, commits, get saved() { return saved; }, get backs() { return backs; },
    route: (name, params = {}) => routes.get(name)(params), submit: (name, object, form) => forms.get(name)(values(object), form), action: (name, params) => actions.get(name)(params),
    dispatch: (event, target) => (listeners.get(event) ?? []).forEach(fn => fn({ target })),
  };
}

test('solo horarios realmente futuros crean recordatorios, incluido el minuto actual', () => {
  assert.equal(validateReminderSchedule(schedule()).valid, true);
  for (const entry of [schedule('2026-12-02', '23:59'), schedule('2026-12-03', '10:29'), schedule('2026-12-03', '10:30')]) {
    assert.deepEqual(validateReminderSchedule(entry), { valid: false, reason: 'past' });
  }
  assert.equal(validateReminderSchedule(schedule('2026-12-04', '00:00')).valid, true);
});

test('fechas imposibles y horas inválidas nunca se normalizan en silencio', () => {
  assert.equal(validReminderDate('2028-02-29'), true);
  for (const date of ['2026-02-29', '2026-02-30', '2026-13-01', '', null]) assert.equal(validReminderDate(date), false);
  assert.equal(validateReminderSchedule(schedule('2026-02-30')).reason, 'date');
  for (const time of ['24:00', '12:60', '9:00', '', null]) assert.equal(validateReminderSchedule(schedule('2026-12-04', time)).reason, 'time');
  assert.equal(validateReminderSchedule(schedule('2026-12-04', '12:00', { now: '' })).reason, 'clock');
});

test('el mínimo cruza medianoche, mes y año sin ofrecer una hora pasada', () => {
  assert.deepEqual(minimumReminderMoment('2026-12-31T23:59'), { date: '2027-01-01', time: '00:00', iso: '2027-01-01T00:00' });
  assert.deepEqual(reminderFormBounds(schedule('2026-12-03', '11:00')), { dateMin: '2026-12-03', timeMin: '10:31' });
  assert.deepEqual(reminderFormBounds(schedule('2026-12-04', '00:00')), { dateMin: '2026-12-03', timeMin: '' });
  const h = harness(); h.app.now = '2026-12-31T23:59'; h.app.today = '2026-12-31';
  const html = h.route('reminder-new');
  assert.match(html, /name="date"[^>]*min="2027-01-01"[^>]*value="2027-01-01"/);
  assert.match(html, /name="time"[^>]*value="00:00"/);
});

test('retitular el histórico conserva su fecha; cambiarlo a otro horario pasado se rechaza', () => {
  for (const completed of [false, true]) {
    const original = { id: 'old', title: 'Anterior', date: '2026-12-01', time: '09:00', completed };
    assert.deepEqual(validateReminderSchedule(schedule(original.date, original.time, { original })), { valid: true, historical: true });
    assert.equal(validateReminderSchedule(schedule(original.date, '09:01', { original })).reason, 'past');
    const h = harness({ reminders: [original] });
    h.submit('save-reminder', { id: original.id, title: 'Título corregido', date: original.date, time: original.time });
    assert.equal(h.app.state.reminders[0].title, 'Título corregido');
    assert.equal(h.app.state.reminders[0].completed, completed);
    assert.equal(reminderStatus(h.app.state.reminders[0], now), completed ? 'completed' : 'overdue');
    h.submit('save-reminder', { id: original.id, title: 'No guardar', date: original.date, time: '10:00' });
    assert.equal(h.saved, 1);
    assert.equal(h.app.state.reminders[0].title, 'Título corregido');
  }
});

test('el handler de guardado rechaza fechas pasadas aun sin validación HTML y usa el reloj actualizado', () => {
  const h = harness();
  const before = structuredClone(h.app.state);
  h.submit('save-reminder', { title: 'Antes', date: '2026-12-03', time: '10:30' });
  assert.deepEqual(h.app.state, before); assert.equal(h.saved, 0); assert.equal(h.backs, 0);
  h.app.now = '2026-12-03T10:32';
  h.submit('save-reminder', { title: 'Ya pasó mientras editaba', date: '2026-12-03', time: '10:31' });
  assert.equal(h.saved, 0);
  h.submit('save-reminder', { title: 'Después', date: '2026-12-03', time: '10:33' });
  assert.equal(h.saved, 1); assert.equal(h.backs, 1);
  assert.equal(h.app.state.reminders[0].time, '10:33');
});

test('cambiar fecha o enfocar actualiza min y limpia el error de validación anterior', () => {
  const h = harness();
  const field = value => ({ value, min: '', validity: 'Anterior', setCustomValidity(message) { this.validity = message; }, removeAttribute(name) { delete this[name]; } });
  const form = { elements: { date: field('2026-12-03'), time: field('10:31') }, dataset: {} };
  const target = { closest: () => form };
  h.dispatch('focusin', target);
  assert.equal(form.elements.date.min, '2026-12-03'); assert.equal(form.elements.time.min, '10:31'); assert.equal(form.elements.time.validity, '');
  form.elements.date.value = '2026-12-04'; h.dispatch('change', target); assert.equal(form.elements.time.min, undefined);
  h.app.now = '2026-12-04T00:00'; h.dispatch('input', target); assert.equal(form.elements.time.min, '00:01');
});

test('el salto horario de verano no cambia silenciosamente 02:30 por 03:30', () => {
  const moduleUrl = new URL('../src/reminder-validation.js', import.meta.url).href;
  const script = `import {validateReminderSchedule,minimumReminderMoment} from ${JSON.stringify(moduleUrl)}; console.log(JSON.stringify([validateReminderSchedule({date:'2026-03-08',time:'02:30',now:'2026-03-07T12:00'}),minimumReminderMoment('2026-03-08T01:59')]));`;
  const result = spawnSync(process.execPath, ['--input-type=module', '-e', script], { encoding: 'utf8', env: { ...process.env, TZ: 'America/New_York' }, windowsHide: true });
  assert.equal(result.status, 0, result.stderr);
  const [validation, minimum] = JSON.parse(result.stdout);
  assert.deepEqual(validation, { valid: false, reason: 'time' });
  assert.equal(minimum.iso, '2026-03-08T03:00');
});

test('eliminar un recordatorio exige confirmar y navega solo tras persistencia correcta', async () => {
  const reminder = { id: 'one', title: 'Pagar', date: '2026-12-04', time: '09:00', completed: false };
  for (const confirm of [false, true]) for (const saves of [false, true]) {
    const h = harness({ reminders: [structuredClone(reminder)] }, { confirm, saves });
    assert.match(h.route('reminder-edit', { id: 'one' }), /data-action="delete-reminder"/);
    assert.doesNotMatch(h.route('reminder-new'), /data-action="delete-reminder"/);
    await h.action('delete-reminder', { id: 'one' });
    assert.equal(h.confirmations.length, 1);
    assert.match(h.confirmations[0].description, /cancelarán sus avisos pendientes/);
    assert.equal(h.commits.length, confirm ? 1 : 0);
    assert.equal(h.app.state.reminders.length, confirm && saves ? 0 : 1);
    assert.equal(h.navigations.length, confirm && saves ? 1 : 0);
  }
});

test('eliminar un hábito elimina solo su historial tras confirmación, conservando los demás registros', async () => {
  const habit = { id: 'water', title: 'Agua', target: 2, step: .5, unit: 'L', history: ['2026-12-02'], logs: { '2026-12-02': { value: 2, target: 2, unit: 'L' } } };
  const other = { ...structuredClone(habit), id: 'other', title: 'Otro' };
  const h = harness({ habits: [habit, other], reminders: [{ id: 'r', title: 'Conservar', date: '2026-12-04', time: '10:00' }] });
  const reminders = structuredClone(h.app.state.reminders), otherSnapshot = structuredClone(other);
  assert.match(h.route('habit-edit', { id: habit.id }), /data-action="delete-habit"/);
  assert.doesNotMatch(h.route('habit-new'), /data-action="delete-habit"/);
  await h.action('delete-habit', { id: habit.id });
  assert.deepEqual(h.app.state.habits, [otherSnapshot]); assert.deepEqual(h.app.state.reminders, reminders);
  assert.equal(h.navigations[0].name, 'habits');
  assert.equal(await h.action('delete-habit', { id: 'missing' }), false);
});
