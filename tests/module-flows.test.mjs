import test from 'node:test';
import assert from 'node:assert/strict';
import { registerMoneyNotes, getBudgetSummaries } from '../src/money-notes.js';
import { registerGymNutrition } from '../src/gym-nutrition.js';
import { registerDayModules, reminderStatus } from '../src/day-modules.js';

const today = '2026-12-02';
const escape = (value = '') => String(value ?? '').replace(/[&<>"']/g, (char) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[char]));

function field(value = '') {
  return {
    value: String(value),
    get valueAsNumber() { return this.value === '' ? NaN : Number(this.value); },
    focus() { this.focused = true; },
    setCustomValidity(message) { this.validationMessage = message; },
    reportValidity() {},
    addEventListener() {},
  };
}

function data(values) {
  const result = new FormData();
  for (const [key, value] of Object.entries(values)) result.set(key, value);
  return result;
}

// This harness drives the modules' real route, action and submit handlers. It
// supplies only the DOM fields those handlers read; no main.js or browser is used.
function harness() {
  const routes = new Map();
  const actions = new Map();
  const forms = new Map();
  const listeners = new Map();
  const nodes = new Map();
  const messages = [];
  const saved = [];
  const navigation = [];
  let sequence = 0;
  let active = { name: 'money', params: {} };
  let html = '';
  globalThis.document = {
    addEventListener(name, callback) {
      const group = listeners.get(name) ?? [];
      group.push(callback);
      listeners.set(name, group);
    },
    getElementById: (id) => nodes.get(id),
    querySelectorAll: () => [],
  };
  const app = {
    today,
    now: `${today}T10:30`,
    state: {
      movements: [], budgets: [], notes: [], routines: [], sessions: [],
      meals: [], mealTemplates: [], reminders: [], habits: [],
      medication: [], medicationLog: {}, calendarEvents: [],
    },
    register: (name, handler) => routes.set(name, handler),
    action: (name, handler) => actions.set(name, handler),
    form: (name, handler) => forms.set(name, handler),
    esc: escape,
    icon: (name) => `<i aria-hidden="true">${escape(name)}</i>`,
    nav: (name, params = {}) => `data-route="${escape(name)}" data-params="${escape(JSON.stringify(params))}"`,
    page: ({ title, subtitle = '', body = '' }) => `<h1>${escape(title)}</h1><p>${escape(subtitle)}</p>${body}`,
    heading: (title, detail = '', action = '') => `<h2>${escape(title)}</h2>${escape(detail)}${action}`,
    empty: (_, title, detail = '', action = '') => `${escape(title)}${escape(detail)}${action}`,
    date: (date) => date,
    shift: (date, amount) => new Date(new Date(`${date}T12:00:00Z`).getTime() + amount * 86_400_000).toISOString().slice(0, 10),
    currency: (cents) => '$' + (cents / 100).toFixed(2),
    id: () => `created-${++sequence}`,
    go(name, params = {}, options = {}) {
      navigation.push({ name, params, options });
      active = { name, params };
      this.render();
    },
    back() {},
    render() { html = routes.get(active.name)(active.params); },
    save(message) {
      messages.push(message);
      saved.push(JSON.parse(JSON.stringify(this.state)));
    },
    toast: (message) => messages.push(message),
  };
  registerMoneyNotes(app);
  registerGymNutrition(app);
  registerDayModules(app);
  return {
    app, nodes, messages, saved, navigation,
    get html() { return html; },
    render(name, params = {}) {
      active = { name, params };
      app.render();
      return html;
    },
    action: (name, params = {}, button) => actions.get(name)(params, button),
    submit: (name, values, form = {}, event = {}) => forms.get(name)(data(values), form, event),
    dispatch(name, event) { for (const listener of listeners.get(name) ?? []) listener(event); },
  };
}

function movement(h, values, id = '') {
  h.submit('movement-save', {
    type: 'expense', amount: '68,50', category: 'Alimentación', date: h.app.today,
    memo: 'Compra de comida', ...values,
  }, { dataset: { id }, elements: { amount: field() } });
}

function routineForm(title, exercises, id = '') {
  return {
    dataset: { id },
    elements: { title: field(title), date: field(today), time: field('17:30') },
    querySelectorAll: () => exercises.map(({ name, sets }) => ({
      querySelector: (selector) => field(selector.includes('setCount') ? sets : name),
    })),
  };
}

function sessionForm(routine, exercises) {
  return {
    dataset: { routineId: routine.id, routineTitle: routine.title },
    querySelector: () => field(),
    querySelectorAll: () => exercises.map(({ name, sets }) => ({
      dataset: { exercise: name },
      querySelectorAll: () => sets.map(({ kg, reps }) => ({
        querySelector: (selector) => field(selector.includes('kg') ? kg : reps),
      })),
    })),
  };
}

test('un gasto cambia el balance compartido y editarlo o borrarlo recalcula el mes', () => {
  const h = harness();
  movement(h, { type: 'income', amount: '1000', category: 'Sueldo', memo: 'Sueldo' });
  movement(h);
  const expense = h.app.state.movements.find(({ type }) => type === 'expense');
  assert.deepEqual(h.app.moneyTotals(), { income: 100000, expenses: 6850, balance: 93150 });
  assert.match(h.html, /\$931\.50/);
  assert.match(h.html, /Compra de comida/);
  assert.equal(h.navigation.at(-1).name, 'money');
  assert.equal(h.messages.at(-1), 'Movimiento guardado');
  assert.equal(h.saved.at(-1).movements.length, 2);

  movement(h, { amount: '25.10', memo: 'Importe corregido' }, expense.id);
  assert.equal(h.app.state.movements.length, 2);
  assert.equal(h.app.state.movements.find(({ id }) => id === expense.id).cents, 2510);
  assert.deepEqual(h.app.moneyTotals(), { income: 100000, expenses: 2510, balance: 97490 });
  assert.match(h.render('movement-edit', { id: expense.id }), /Importe corregido/);
  assert.match(h.render('money'), /\$974\.90/);

  h.action('movement-delete-confirm', { id: expense.id });
  assert.deepEqual(h.app.moneyTotals(), { income: 100000, expenses: 0, balance: 100000 });
  assert.match(h.html, /\$1000\.00/);
  assert.doesNotMatch(h.html, /Importe corregido/);
  assert.equal(h.saved.at(-1).movements.length, 1);
  assert.equal(h.messages.at(-1), 'Movimiento eliminado');
});

test('el presupuesto descuenta solo gastos de su categoría y mes, y evita duplicados', () => {
  const h = harness();
  const form = { dataset: { id: '', month: '2026-12' }, elements: { amount: field(), category: field() } };
  h.submit('budget-save', { category: 'Alimentación', amount: '100' }, form);
  movement(h, { amount: '120' });
  movement(h, { amount: '50', category: 'Transporte' });
  movement(h, { amount: '80', date: '2026-11-30' });
  movement(h, { type: 'income', amount: '200', category: 'Alimentación' });
  const [budget] = getBudgetSummaries(h.app.state.budgets, h.app.state.movements, '2026-12');
  assert.equal(budget.spent, 12000);
  assert.equal(budget.available, -2000);
  assert.match(h.render('money', { view: 'budgets' }), /Excedido <strong>\$20\.00/);
  assert.match(h.render('money', { month: '2026-11', view: 'budgets' }), /Sin presupuestos este mes/);

  h.submit('budget-save', { category: 'Alimentación', amount: '150' }, form);
  assert.equal(h.app.state.budgets.length, 1);
  assert.match(h.messages.at(-1), /ya tiene presupuesto/);
  h.submit('budget-save', { category: 'Alimentación', amount: '150' }, {
    ...form, dataset: { ...form.dataset, id: budget.id },
  });
  assert.match(h.html, /Disponible <strong>\$30\.00/);
  h.action('budget-delete-confirm', { id: budget.id });
  assert.equal(h.app.state.budgets.length, 0);
  assert.match(h.html, /Sin presupuestos este mes/);
});

test('Dinero sigue el mes actual al cambiar de fecha y conserva consultas de meses anteriores', () => {
  const h = harness();
  movement(h, { amount: '12', memo: 'Diciembre' });
  h.app.today = '2027-01-01';
  assert.deepEqual(h.app.moneyTotals(), { income: 0, expenses: 0, balance: 0 });
  assert.doesNotMatch(h.render('money'), /Diciembre/);
  assert.match(h.render('movement-new'), /value="2027-01-01"/);
  assert.match(h.render('budget-new'), /data-month="2027-01"/);
  assert.match(h.render('money', { month: '2026-12' }), /Diciembre/);
  assert.match(h.render('movement-new', { month: '2026-12' }), /value="2026-12-01"/);
});

test('una rutina propia finaliza en el historial y mantiene los pesos aunque se edite la rutina', () => {
  const h = harness();
  h.submit('routine-save', {}, routineForm('Fuerza', [
    { name: 'Press de banca', sets: 2 }, { name: 'Remo', sets: 1 },
  ]));
  const routine = h.app.state.routines[0];
  assert.equal((h.render('session-new', { id: routine.id }).match(/data-set-row/g) ?? []).length, 3);
  assert.match(h.html, /Primer registro/);
  h.submit('gym-session', {}, sessionForm(routine, [
    { name: 'Press de banca', sets: [{ kg: 35, reps: 10 }, { kg: 37.5, reps: 8 }] },
    { name: 'Remo', sets: [{ kg: 20, reps: 12 }] },
  ]));
  const session = h.app.state.sessions[0];
  assert.equal(session.date, today);
  assert.equal(session.routineId, routine.id);
  assert.deepEqual(h.navigation.at(-1).params, { tab: 'history' });
  assert.match(h.html, /Fuerza/);
  assert.match(h.html, /3 series/);
  assert.match(h.html, /data-route="session-detail"/);
  assert.equal(h.messages.at(-1), 'Sesión guardada en el historial');
  assert.equal(h.saved.at(-1).sessions.length, 1);
  assert.match(h.render('session-detail', { id: session.id }), /37,5 kg/);
  assert.match(h.html, /<td>8<\/td>/);
  assert.match(h.render('session-new', { id: routine.id }), /Último peso · 37,5 kg/);

  h.submit('routine-save', {}, routineForm('Rutina cambiada', [{ name: 'Sentadilla', sets: 1 }], routine.id));
  assert.equal(session.title, 'Fuerza');
  assert.equal(session.exercises[0].name, 'Press de banca');
  assert.match(h.render('session-detail', { id: session.id }), /Press de banca/);
  assert.doesNotMatch(h.html, /Sentadilla/);
});

test('una sesión sin series no crea una entrada vacía en el historial', () => {
  const h = harness();
  const routine = { id: 'routine', title: 'Fuerza' };
  h.submit('gym-session', {}, sessionForm(routine, [{ name: 'Press', sets: [{ kg: '', reps: '' }] }]));
  assert.equal(h.app.state.sessions.length, 0);
  assert.equal(h.saved.length, 0);
  assert.equal(h.messages.at(-1), 'Registra al menos una serie para finalizar');
});

test('una comida planificada permite ajustar la porción y registrar consumo con macros opcionales', () => {
  const h = harness();
  const values = { title: 'Almuerzo', date: today, time: '13:00', calories: '', protein: '', carbs: '', fat: '' };
  const foodForm = (portion, id = '') => ({
    dataset: { mealId: id, viewDay: today },
    elements: { title: field('Almuerzo') },
    querySelectorAll: () => [{ querySelector: (selector) => field(selector.includes('portion') ? portion : 'Pollo con arroz') }],
  });
  h.submit('meal-save', values, foodForm('1 plato'), { submitter: { value: 'plan' } });
  const meal = h.app.state.meals[0];
  assert.equal(meal.consumed, false);
  assert.deepEqual(meal.nutrients, {});
  assert.equal(h.app.nextMeal().id, meal.id);
  assert.match(h.render('meal-edit', { id: meal.id }), /value="1 plato"/);

  h.submit('meal-save', { ...values, calories: '520', protein: '35', saveRecipe: 'yes' }, foodForm('1,5 platos', meal.id), { submitter: { value: '' } });
  assert.equal(h.app.state.meals.length, 1);
  assert.equal(meal.foods[0].portion, '1,5 platos');
  assert.equal(meal.consumed, true);
  assert.deepEqual(meal.nutrients, { calories: 520, protein: 35 });
  assert.equal(h.app.nextMeal(), null);
  assert.match(h.render('nutrition'), /lm-meal-done/);
  assert.match(h.html, /520/);
  assert.equal(h.saved.at(-1).meals[0].consumed, true);
  assert.equal(h.messages.at(-1), 'Comida registrada y receta guardada');
  assert.equal(h.app.state.mealTemplates.length, 1);
  assert.notEqual(h.app.state.mealTemplates[0].foods, meal.foods);
});

test('una nota guardada aparece en la lista y puede encontrarse por etiqueta o texto', () => {
  const h = harness();
  const write = (title, content, tags) => h.submit('note-save', { title, content, tags }, { dataset: {}, elements: { title: field(title) } });
  write('Lista de compras', 'Comprar avena y fruta.', 'Personal');
  write('Entrega MOVEN', 'Preparar la exposición.', '#Proyecto, proyecto, Universidad');
  assert.equal(h.app.state.notes.length, 2);
  assert.deepEqual(h.app.state.notes[0].tags, ['Proyecto', 'Universidad']);
  assert.match(h.render('notes'), /Entrega MOVEN/);
  assert.match(h.html, /Lista de compras/);
  assert.equal(h.messages.at(-1), 'Nota guardada');
  assert.equal(h.saved.at(-1).notes[0].title, 'Entrega MOVEN');

  const clear = {};
  h.nodes.set('lm-note-search', { value: '', parentElement: { querySelector: () => clear }, focus() {} });
  h.nodes.set('lm-note-results', { innerHTML: '' });
  h.nodes.set('lm-note-filters', { innerHTML: '' });
  h.dispatch('input', { target: { id: 'lm-note-search', value: '#PROYECTO' } });
  assert.match(h.nodes.get('lm-note-results').innerHTML, /Entrega MOVEN/);
  assert.doesNotMatch(h.nodes.get('lm-note-results').innerHTML, /Lista de compras/);
  h.action('notes-clear-search');
  h.action('notes-filter', { tag: 'Universidad' });
  assert.match(h.nodes.get('lm-note-results').innerHTML, /Entrega MOVEN/);
  assert.doesNotMatch(h.nodes.get('lm-note-results').innerHTML, /Lista de compras/);
  h.dispatch('input', { target: { id: 'lm-note-search', value: 'avena' } });
  assert.match(h.nodes.get('lm-note-results').innerHTML, /Lista de compras/);
  assert.doesNotMatch(h.nodes.get('lm-note-results').innerHTML, /Entrega MOVEN/);
});

test('completar un recordatorio y marcar o desmarcar un hábito actualiza sus listas', () => {
  const h = harness();
  h.submit('save-reminder', { title: 'Pagar internet', date: today, time: '11:00' });
  h.app.now = `${today}T11:01`;
  const reminder = h.app.state.reminders[0];
  assert.equal(reminderStatus(reminder, h.app.now), 'overdue');
  assert.match(h.render('reminders'), /Vencidos/);
  h.action('complete-reminder', { id: reminder.id });
  assert.equal(reminderStatus(reminder, h.app.now), 'completed');
  assert.match(h.html, /Completados/);
  assert.doesNotMatch(h.html, /Vencidos/);
  assert.equal(h.saved.at(-1).reminders[0].completed, true);
  assert.equal(h.messages.at(-1), 'Recordatorio completado');

  h.submit('save-habit', { title: 'Caminar 20 minutos' });
  const habit = h.app.state.habits[0];
  assert.deepEqual(habit.history, []);
  assert.match(h.render('habits'), /0 de 1 completados hoy/);
  h.action('toggle-habit', { id: habit.id });
  assert.deepEqual(habit.history, [today]);
  assert.match(h.html, /1 de 1 completados hoy/);
  assert.match(h.html, /aria-pressed="true"/);
  assert.equal(h.saved.at(-1).habits[0].history[0], today);
  h.action('toggle-habit', { id: habit.id });
  assert.deepEqual(habit.history, []);
  assert.match(h.html, /0 de 1 completados hoy/);
  assert.match(h.html, /aria-pressed="false"/);
  assert.equal(h.messages.at(-1), 'Hábito desmarcado');
});
