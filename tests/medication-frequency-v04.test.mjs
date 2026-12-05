import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createMedicationTiming, anchorMedicationTiming, validateMedicationTiming, normalizeMedicationSchedule, medicationOccurrencesForDay, medicationFrequencyLabel } from '../src/medication-schedule.js';
import { registerPlanning, ensureMedicationState, medicationDoseList } from '../src/planning.js';
import { buildNotificationPlan, deepLinkDestination } from '../src/notification-schedule.js';

const today = '2026-12-04';
const base = { name: 'Mi medicación', dose: 'Mis indicaciones', medicationType: 'pill', start: today };
const times = (schedule, day = today) => medicationOccurrencesForDay(schedule, day).map(entry => entry.time);
const schedule = (frequency, timing, custom) => ({ ...base, ...createMedicationTiming(frequency, timing, custom) });
const prefs = { language: 'es', notifications: { enabled: true, medication: true, reminders: false, capture: false } };

function harness(state = {}) {
  const forms = new Map(), routes = new Map(), actions = new Map(), messages = [];
  const app = {
    today, locale: 'es-EC', state: { medication: [], medicationLog: {}, calendarEvents: [], reminders: [], routines: [], sessions: [], ...state },
    register: (name, callback) => routes.set(name, callback), form: (name, callback) => forms.set(name, callback), action: (name, callback) => actions.set(name, callback),
    t: es => es, esc: value => String(value ?? ''), icon: () => '', nav: () => '', page: ({ body }) => body, heading: value => value, empty: (_, value) => value, date: value => value,
    id: () => 'new-med', go() {}, back() {}, render() {}, save: message => messages.push(message), toast: message => messages.push(message),
  };
  registerPlanning(app);
  return { app, messages, routes, actions, submit: values => {
    const data = new FormData();
    for (const [key, value] of Object.entries(values)) for (const item of Array.isArray(value) ? value : [value]) data.append(key, item);
    return forms.get('planning-medication')(data);
  } };
}

test('un respaldo v3 conserva exactamente horas, pauta e historial y migra de forma idempotente', async () => {
  const old = { start: '2026-12-01', name: 'Original', dose: 'Texto libre', times: ['20:30', '09:00'] };
  assert.equal(validateMedicationTiming(old), true);
  const state = { medication: [{ id: 'old', schedules: [structuredClone(old)] }], medicationLog: { 'old|2026-12-03|09:00': 'taken' } };
  ensureMedicationState(state);
  assert.deepEqual(state.medication[0].schedules[0].times, old.times);
  assert.equal(state.medication[0].schedules[0].frequency, 'custom');
  const migrated = structuredClone(state);
  ensureMedicationState(state);
  assert.deepEqual(state, migrated);
  assert.equal(medicationDoseList(state, '2026-12-03')[0].status, 'taken');
  assert.deepEqual(normalizeMedicationSchedule(structuredClone(old)).times, old.times);
});

test('una toma diaria y horarios personalizados tienen horas únicas y validadas', async () => {
  assert.deepEqual(createMedicationTiming('daily', { time: '09:00' }).times, ['09:00']);
  assert.deepEqual(createMedicationTiming('custom', {}, ['22:00', '08:00']).times, ['08:00', '22:00']);
  for (const bad of ['25:00', '9:00', '', null]) assert.equal(createMedicationTiming('daily', { time: bad }), null);
  assert.equal(createMedicationTiming('custom', {}, ['09:00', '09:00']), null);
});

test('cada ocho horas comienza en la primera toma y continúa durante la noche sin inventar tomas previas', async () => {
  const value = schedule('every8h', { anchorTime: '20:00' });
  assert.deepEqual(value.times, ['04:00', '12:00', '20:00']);
  assert.deepEqual(times(value), ['20:00']);
  assert.deepEqual(times(value, '2026-12-05'), ['04:00', '12:00', '20:00']);
  assert.deepEqual(times(value, '2026-12-03'), []);
});

test('cada ocho horas conserva ocho horas reales al cruzar un cambio de horario', async () => {
  const previous = process.env.TZ;
  try {
    process.env.TZ = 'America/New_York';
    const value = { ...schedule('every8h', { anchorTime: '22:00' }), start: '2026-03-07' };
    assert.deepEqual(times(value, '2026-03-08'), ['07:00', '15:00', '23:00']);
    const instants = ['2026-03-07T22:00:00', ...times(value, '2026-03-08').map(time => `2026-03-08T${time}:00`)].map(date => new Date(date).valueOf());
    for (let index = 1; index < instants.length; index++) assert.equal(instants[index] - instants[index - 1], 8 * 60 * 60 * 1000);
    assert.deepEqual(times({ ...value, start: '2026-03-08', timing: { anchorTime: '02:30' } }, '2026-03-08'), []);
  } finally { if (previous === undefined) delete process.env.TZ; else process.env.TZ = previous; }
});

test('la alarma conserva la segunda 01:30 del cambio de horario de otoño y ocho horas exactas', async () => {
  const previous = process.env.TZ;
  try {
    process.env.TZ = 'America/New_York';
    const value = { ...base, start: '2026-10-31', ...createMedicationTiming('every8h', { anchorTime: '18:30', anchorAt: '2026-10-31T22:30:00.000Z' }) };
    const entries = medicationOccurrencesForDay(value, '2026-11-01');
    assert.equal(entries[0].time, '01:30');
    assert.equal(entries[0].at.toISOString(), '2026-11-01T06:30:00.000Z');
    const state = { medication: [{ id: 'med', schedules: [value] }], medicationLog: {} };
    const plan = buildNotificationPlan(state, prefs, new Date('2026-10-31T18:00:00'), { permission: 'granted', horizonDays: 2 });
    const epochs = plan.notifications.map(item => item.schedule.at.valueOf());
    assert.equal(plan.notifications[1].schedule.at.toISOString(), '2026-11-01T06:30:00.000Z');
    for (let index = 1; index < epochs.length; index++) assert.equal(epochs[index] - epochs[index - 1], 8 * 60 * 60 * 1000);
  } finally { if (previous === undefined) delete process.env.TZ; else process.env.TZ = previous; }
});

test('la primera toma UTC se conserva al viajar entre zonas horarias y el intervalo sigue siendo de ocho horas', async () => {
  const helper = new URL('../src/medication-schedule.js', import.meta.url).href;
  const run = (zone, source) => JSON.parse(execFileSync(process.execPath, ['--input-type=module', '-e', source], { env: { ...process.env, TZ: zone }, encoding: 'utf8' }));
  const created = run('America/Guayaquil', `import {createMedicationTiming,anchorMedicationTiming} from ${JSON.stringify(helper)};const timing=anchorMedicationTiming('2026-12-04',createMedicationTiming('every8h',{anchorTime:'20:00'}));console.log(JSON.stringify({start:'2026-12-04',...timing}));`);
  assert.equal(created.timing.anchorAt, '2026-12-05T01:00:00.000Z');
  assert.equal(validateMedicationTiming(created), true);
  const tokyo = run('Asia/Tokyo', `import {medicationOccurrencesForDay,anchorMedicationTiming,createMedicationTiming} from ${JSON.stringify(helper)};const schedule=${JSON.stringify(created)};const days=['2026-12-05','2026-12-06'];const entries=days.flatMap(day=>medicationOccurrencesForDay(schedule,day).map(entry=>({...entry,at:new Date(day+'T'+entry.time+':00').toISOString()})));const kept=anchorMedicationTiming(schedule.start,createMedicationTiming('every8h',{anchorTime:schedule.timing.anchorTime}),schedule);console.log(JSON.stringify({entries,kept}));`);
  assert.deepEqual(tokyo.entries.map(entry => entry.time), ['10:00', '18:00', '02:00', '10:00', '18:00']);
  assert.equal(tokyo.kept.timing.anchorAt, created.timing.anchorAt);
  for (let index = 1; index < tokyo.entries.length; index++) assert.equal(Date.parse(tokyo.entries[index].at) - Date.parse(tokyo.entries[index - 1].at), 8 * 60 * 60 * 1000);
  assert.equal(createMedicationTiming('every8h', { ...created.timing, anchorAt: 'bad timestamp' }), null);
  assert.equal(validateMedicationTiming({ ...created, timing: { ...created.timing, anchorAt: '2026-12-08T01:00:00.000Z' } }), false);
  assert.equal(createMedicationTiming('every8h', created.timing).timing.anchorAt, created.timing.anchorAt);
});

test('el formulario guarda un ancla UTC nueva y no la altera al editar una pauta futura sin cambiar su inicio', async () => {
  const h = harness();
  await h.submit({ ...base, start: '2026-12-05', frequency: 'every8h', anchorTime: '20:00' });
  const original = structuredClone(h.app.state.medication[0].schedules[0]);
  assert.match(original.timing.anchorAt, /Z$/);
  assert.equal(validateMedicationTiming(original), true);
  await h.submit({ ...base, id: 'new-med', name: 'Nombre corregido', start: original.start, frequency: 'every8h', anchorTime: '20:00' });
  assert.equal(h.app.state.medication[0].schedules[0].timing.anchorAt, original.timing.anchorAt);
  const changed = anchorMedicationTiming(original.start, createMedicationTiming('every8h', { anchorTime: '19:00' }), original);
  assert.notEqual(changed.timing.anchorAt, original.timing.anchorAt);
});

test('al despertar y al dormir usa horas del usuario y contexto en ambos idiomas', async () => {
  const value = schedule('wake-sleep', { wakeTime: '06:45', sleepTime: '23:15' });
  assert.deepEqual(times(value), ['06:45', '23:15']);
  assert.deepEqual(medicationOccurrencesForDay(value, today, 'en').map(entry => entry.context), ['On waking', 'At bedtime']);
  assert.equal(createMedicationTiming('wake-sleep', { wakeTime: '08:00', sleepTime: '08:00' }), null);
});

test('después de comidas calcula solo las seleccionadas y valida retrasos, duplicados y medianoche', async () => {
  const value = schedule('after-meals', { meals: [{ meal: 'dinner', time: '19:20', delayMinutes: 20 }, { meal: 'breakfast', time: '07:30', delayMinutes: 0 }] });
  assert.deepEqual(times(value), ['07:30', '19:40']);
  assert.deepEqual(medicationOccurrencesForDay(value, today).map(entry => entry.context), ['Después del desayuno', 'Después de la cena']);
  const invalid = [[], [{ meal: 'breakfast', time: '23:30', delayMinutes: 30 }], [{ meal: 'breakfast', time: '08:00', delayMinutes: -1 }], [{ meal: 'other', time: '08:00', delayMinutes: 1 }], [{ meal: 'lunch', time: '13:00', delayMinutes: '30' }], [{ meal: 'breakfast', time: '08:00', delayMinutes: 30 }, { meal: 'lunch', time: '08:30', delayMinutes: 0 }]];
  for (const meals of invalid) assert.equal(createMedicationTiming('after-meals', { meals }), null);
});

test('el validador de respaldo rechaza metadatos que contradicen las horas o frecuencias desconocidas', async () => {
  const value = schedule('daily', { time: '09:00' });
  assert.equal(validateMedicationTiming(value), true);
  assert.equal(validateMedicationTiming({ ...value, times: ['10:00'] }), false);
  assert.equal(validateMedicationTiming({ ...value, frequency: 'weekly' }), false);
  assert.equal(validateMedicationTiming({ ...base, times: ['09:00'], timing: {} }), false);
});

test('el formulario guarda las cinco frecuencias y conserva horas resueltas para el widget', async () => {
  const examples = [
    { frequency: 'daily', dailyTime: '10:00' },
    { frequency: 'every8h', anchorTime: '07:00' },
    { frequency: 'wake-sleep', wakeTime: '06:30', sleepTime: '22:00' },
    { frequency: 'after-meals', 'meal-lunch-enabled': 'on', 'meal-lunch-time': '13:15', 'meal-lunch-delay': '15' },
    { frequency: 'custom', times: ['21:00', '08:00'] },
  ];
  for (const fields of examples) {
    const h = harness();
    await h.submit({ ...base, ...fields });
    const saved = h.app.state.medication[0].schedules[0];
    assert.equal(saved.frequency, fields.frequency);
    assert.equal(validateMedicationTiming(saved), true);
    assert.equal(h.messages.at(-1), 'Horario guardado');
  }
  const html = harness().routes.get('medication-new')();
  assert.match(html, /name="frequency"/);
  assert.match(html, /MOVEN no detecta automáticamente/);
  assert.match(html, /aunque no registres la comida/);
});

test('editar la frecuencia conserva la pauta efectiva, registros antiguos y fecha futura', async () => {
  const previous = { ...base, start: '2026-12-01', times: ['09:00'] };
  const h = harness({ medication: [{ id: 'med', schedules: [previous] }], medicationLog: { 'med|2026-12-03|09:00': 'taken' } });
  await h.submit({ ...base, id: 'med', start: '2026-12-05', frequency: 'every8h', anchorTime: '20:00' });
  assert.equal(h.app.state.medication[0].schedules.length, 2);
  assert.equal(medicationDoseList(h.app.state, '2026-12-03')[0].status, 'taken');
  assert.deepEqual(medicationDoseList(h.app.state, today).map(entry => entry.time), ['09:00']);
  assert.deepEqual(medicationDoseList(h.app.state, '2026-12-05').map(entry => entry.time), ['20:00']);
});

test('una pauta inválida no modifica registros ni permite confirmar una toma anterior al ancla', async () => {
  const h = harness();
  await h.submit({ ...base, frequency: 'wake-sleep', wakeTime: '08:00', sleepTime: '08:00' });
  assert.equal(h.app.state.medication.length, 0);
  await h.submit({ ...base, frequency: 'every8h', anchorTime: '20:00' });
  await h.actions.get('medication-status')({ id: 'new-med', day: today, time: '04:00', status: 'taken' });
  assert.deepEqual(h.app.state.medicationLog, {});
  await h.actions.get('medication-status')({ id: 'new-med', day: today, time: '20:00', status: 'taken' });
  assert.equal(h.app.state.medicationLog['new-med|2026-12-04|20:00'], 'taken');
});

test('Hoy, historial y notificaciones comparten las mismas ocurrencias y omiten las confirmadas', async () => {
  for (const value of [schedule('daily', { time: '09:00' }), schedule('every8h', { anchorTime: '20:00' }), schedule('wake-sleep', { wakeTime: '07:00', sleepTime: '22:00' }), schedule('after-meals', { meals: [{ meal: 'lunch', time: '13:00', delayMinutes: 30 }] })]) {
    const state = { medication: [{ id: 'med', schedules: [value] }], medicationLog: {} };
    const ui = medicationDoseList(state, today);
    const plan = buildNotificationPlan(state, prefs, new Date(`${today}T00:00:00`), { permission: 'granted', horizonDays: 1 });
    assert.deepEqual(plan.notifications.map(item => item.extra.time), ui.map(item => item.time));
    state.medicationLog[`med|${today}|${ui[0].time}`] = 'taken';
    const updated = buildNotificationPlan(state, prefs, new Date(`${today}T00:00:00`), { permission: 'granted', horizonDays: 1 });
    assert.equal(updated.notifications.length, ui.length - 1);
    if (value.frequency === 'after-meals') assert.match(plan.notifications[0].body, /Después del almuerzo/);
  }
});

test('el widget solo abre destinos conocidos de los módulos; no acepta rutas arbitrarias', async () => {
  for (const route of ['today', 'money', 'habits', 'capture', 'medication', 'gym', 'nutrition', 'reminders']) assert.equal(deepLinkDestination(`moven://app/${route}`), route);
  for (const url of ['moven://app/delete-record', 'https://app/medication', 'moven://other/gym']) assert.equal(deepLinkDestination(url), null);
  assert.equal(medicationFrequencyLabel({ frequency: 'every8h' }, 'en'), 'Every 8 hours');
});
