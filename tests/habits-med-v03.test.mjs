import test from 'node:test';
import assert from 'node:assert/strict';
import { ensureHabitState, habitStatus, incrementHabit, setHabitProgress, habitWeekStats } from '../src/habit-progress.js';
import { registerDayModules } from '../src/day-modules.js';
import { medicationDoseList, ensureMedicationState, registerPlanning } from '../src/planning.js';
import { medicationTypes, normalizeMedicationType, medicationIcon, medicationPresentation } from '../src/medication-types.js';

const today = '2026-12-03';
const yesterday = '2026-12-02';
const water = () => ({ id: 'water', title: 'Tomar agua', history: [], target: 2, unit: 'L', step: 0.25, logs: {} });
const formData = (values) => { const data = new FormData(); for (const [name, value] of Object.entries(values)) data.append(name, value); return data; };

function harness(state = {}) {
  const actions = new Map();
  const routes = new Map();
  const forms = new Map();
  const messages = [];
  const esc = (value = '') => String(value ?? '').replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
  const app = {
    today, locale: 'es-EC', state: { habits: [], reminders: [], medication: [], medicationLog: {}, calendarEvents: [], routines: [], sessions: [], ...state },
    esc, icon: (name) => `<i>${esc(name)}</i>`, nav: (name) => `data-route="${name}"`,
    register: (name, fn) => routes.set(name, fn), action: (name, fn) => actions.set(name, fn), form: (name, fn) => forms.set(name, fn),
    t: (es) => es, page: ({ body, title = '', subtitle = '' }) => `${title}${subtitle}${body}`, heading: (title) => title, empty: (_, title) => title,
    date: (day) => day, shift: (day, amount) => new Date(new Date(`${day}T12:00:00Z`).getTime() + amount * 86_400_000).toISOString().slice(0, 10),
    id: () => 'new', render() {}, back() {}, go() {}, save: (message) => messages.push(message), toast: (message) => messages.push(message),
  };
  registerDayModules(app);
  registerPlanning(app);
  return { app, messages, route: (name, params = {}) => routes.get(name)(params), action: (name, params) => actions.get(name)(params), submit: (name, values) => forms.get(name)(formData(values)) };
}

test('1 L de un objetivo de 2 L es 50% y los pasos decimales conservan precisión', () => {
  const habit = water();
  setHabitProgress(habit, today, 1);
  assert.deepEqual(habitStatus(habit, today), { value: 1, target: 2, unit: 'L', percent: 50, completed: false, step: 0.25 });
  incrementHabit(habit, today);
  assert.equal(habitStatus(habit, today).value, 1.25);
  for (let index = 0; index < 3; index++) incrementHabit(habit, today, 0.1);
  assert.equal(habitStatus(habit, today).value, 1.55);
  incrementHabit(habit, today, -100);
  assert.equal(habitStatus(habit, today).value, 0);
});

test('el valor puede superar el objetivo pero la barra y los porcentajes se limitan a 100', () => {
  const habit = water();
  setHabitProgress(habit, today, 3);
  assert.equal(habitStatus(habit, today).value, 3);
  assert.equal(habitStatus(habit, today).percent, 100);
  assert.equal(habitStatus(habit, today).completed, true);
  assert.deepEqual(habit.history, [today]);
  const stats = habitWeekStats([habit], today);
  assert.equal(stats.completionRate, 100);
  assert.equal(stats.days.at(-1).value, 100);
  setHabitProgress(habit, today, 0);
  assert.deepEqual(habit.history, []);
  assert.equal(habitStatus(habit, today).completed, false);
});

test('la migración binaria es idempotente y no deduce cantidades desde el título', () => {
  const state = { habits: [{ id: 'old', title: 'Tomar 2 L de agua', history: [yesterday, today] }] };
  ensureHabitState(state);
  const snapshot = structuredClone(state);
  ensureHabitState(state);
  assert.deepEqual(state, snapshot);
  assert.deepEqual(state.habits[0].logs[yesterday], { value: 1, target: 1, unit: 'vez' });
  assert.equal(state.habits[0].target, 1);
  assert.equal(state.habits[0].unit, 'vez');
  assert.deepEqual(state.habits[0].history, [yesterday, today]);
});

test('migrar y actualizar un log conserva sus metadatos adicionales', () => {
  const habit = water();
  habit.logs[yesterday] = { value: 2, target: 2, unit: 'L', source: 'imported', details: { origin: 'v2' } };
  const extra = structuredClone(habit.logs[yesterday]);
  ensureHabitState({ habits: [habit] });
  assert.deepEqual(habit.logs[yesterday], extra);
  setHabitProgress(habit, yesterday, 1);
  assert.equal(habit.logs[yesterday].source, 'imported');
  assert.deepEqual(habit.logs[yesterday].details, { origin: 'v2' });
});

test('editar objetivo cambia hoy y conserva registros y rachas de días anteriores', () => {
  const habit = water();
  setHabitProgress(habit, yesterday, 2);
  setHabitProgress(habit, today, 1);
  const h = harness({ habits: [habit] });
  h.submit('save-habit', { id: habit.id, title: habit.title, target: 4, unit: 'L', step: 0.5 });
  assert.equal(habitStatus(habit, today).percent, 25);
  assert.deepEqual(habit.logs[yesterday], { value: 2, target: 2, unit: 'L' });
  assert.equal(habitStatus(habit, yesterday).percent, 100);
  assert.equal(habitWeekStats([habit], today).streak, 1);
  assert.match(h.route('habits'), /aria-valuenow="25"/);
  assert.match(h.route('habits'), /data-action="habit-increment"/);
});

test('cambiar unidad exige confirmación y reinicia solo el avance de hoy', () => {
  const habit = water();
  setHabitProgress(habit, yesterday, 2);
  setHabitProgress(habit, today, 1);
  const h = harness({ habits: [habit] });
  const edited = { id: habit.id, title: habit.title, target: 2000, unit: 'ml', step: 250 };
  h.submit('save-habit', edited);
  assert.equal(habit.unit, 'L');
  assert.match(h.messages.at(-1), /Confirma.*0/);
  h.submit('save-habit', { ...edited, resetUnit: 'on' });
  assert.deepEqual(habit.logs[today], { value: 0, target: 2000, unit: 'ml' });
  assert.deepEqual(habit.logs[yesterday], { value: 2, target: 2, unit: 'L' });
  assert.deepEqual(habit.history, [yesterday]);
});

test('toggle compatible completa o desmarca y los insights cuentan avances parciales', () => {
  const habit = water();
  const h = harness({ habits: [habit] });
  h.action('habit-increment', { id: habit.id, amount: '1' });
  assert.equal(h.app.habitInsights().completionRate, 50);
  assert.equal(h.app.habitInsights().completed, 0);
  assert.equal(h.app.habitInsights().days.length, 7);
  h.action('toggle-habit', { id: habit.id });
  assert.equal(habitStatus(habit, today).value, 2);
  h.action('toggle-habit', { id: habit.id });
  assert.equal(habitStatus(habit, today).value, 0);
  assert.equal(h.messages.at(-1), 'Hábito desmarcado');
  h.submit('habit-progress', { id: habit.id, value: '1,5' });
  assert.equal(habitStatus(h.app.state.habits[0], today).percent, 75);
});

test('cada fecha de medicación usa el tipo, nombre y horario efectivos sin alterar el historial', () => {
  const state = { medication: [{ id: 'med', schedules: [
    { start: '2026-12-01', name: 'Nombre original', dose: 'Indicación original', medicationType: 'cream', times: ['08:00'] },
    { start: '2026-12-04', name: 'Nombre nuevo', dose: 'Nueva indicación', medicationType: 'drops', times: ['10:00'] },
  ] }], medicationLog: { 'med|2026-12-02|08:00': 'taken' } };
  assert.equal(medicationDoseList(state, yesterday)[0].medicationType, 'cream');
  assert.equal(medicationDoseList(state, yesterday)[0].name, 'Nombre original');
  assert.equal(medicationDoseList(state, yesterday)[0].status, 'taken');
  assert.equal(medicationDoseList(state, '2026-12-04')[0].medicationType, 'drops');
  assert.equal(medicationDoseList(state, '2026-12-04')[0].time, '10:00');
  const h = harness(state);
  assert.match(h.route('medication', { tab: 'history' }), /Crema/);
  assert.match(h.route('medication', { tab: 'history' }), /Aplicada/);
  assert.match(h.route('medication'), /Confirmar aplicación/);
  h.action('medication-status', { id: 'med', time: '08:00', day: today, status: 'taken' });
  assert.equal(h.messages.at(-1), 'Aplicación confirmada');
});

test('medicación legacy usa pastilla; un tipo desconocido usa Otro y todos los SVG difieren', () => {
  const state = { medication: [{ id: 'legacy', schedules: [{ start: yesterday, name: 'Sin tipo', times: ['09:00'], dose: '' }] }], medicationLog: {} };
  ensureMedicationState(state);
  const snapshot = structuredClone(state);
  ensureMedicationState(state);
  assert.deepEqual(state, snapshot);
  assert.equal(medicationDoseList(state, today)[0].medicationType, 'pill');
  assert.equal(normalizeMedicationType('unknown'), 'other');
  assert.equal(medicationPresentation('unknown', 'en').label, 'Other');
  assert.equal(medicationPresentation('cream', 'en').confirmLabel, 'Confirm application');
  assert.equal(new Set(medicationTypes.map(({ type }) => medicationIcon(type))).size, 8);
  assert.equal(medicationIcon('unknown'), medicationIcon('other'));
  assert.match(harness(state).route('medication-new'), /name="medicationType"/);
});

test('guardar un tipo nuevo conserva la pauta y el registro anteriores hasta la fecha efectiva', () => {
  const state = { medication: [{ id: 'med', schedules: [{ start: yesterday, name: 'Original', dose: '', times: ['09:00'], medicationType: 'pill' }] }], medicationLog: { 'med|2026-12-02|09:00': 'taken' } };
  const h = harness(state);
  h.submit('planning-medication', { id: 'med', name: 'Original', dose: 'Uso indicado', start: '2026-12-04', medicationType: 'cream', times: '11:00' });
  assert.equal(h.app.state.medication[0].schedules.length, 2);
  assert.equal(medicationDoseList(h.app.state, today)[0].medicationType, 'pill');
  assert.equal(medicationDoseList(h.app.state, '2026-12-04')[0].medicationType, 'cream');
  assert.equal(h.app.state.medicationLog['med|2026-12-02|09:00'], 'taken');
});
