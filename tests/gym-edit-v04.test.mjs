import test from 'node:test';
import assert from 'node:assert/strict';
import { registerGymNutrition } from '../src/gym-nutrition.js';
import { previousWeight, EXERCISE_CATALOG } from '../src/exercise-catalog.js';

const day = '2026-12-03';
const own = () => ({ id: 'own-row', name: 'Remo propio', muscle: 'Espalda', pattern: 'row', note: 'Conservar metadatos' });
const data = values => { const result = new FormData(); for (const [key, value] of Object.entries(values)) result.set(key, value); return result; };
function field(value) { return { value: String(value), validity: '', setCustomValidity(message) { this.validity = message; }, reportValidity() {}, focus() {}, addEventListener() {} }; }
const form = (name, muscle) => ({ elements: { name: field(name), muscle: field(muscle) } });
function harness(state = {}, { success = true, language = 'es', atomic = true } = {}) {
  const routes = new Map(), forms = new Map(), actions = new Map(), messages = [], commits = [];
  let serial = 0, backs = 0, saves = 0;
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const app = {
    state: { customExercises: [], routines: [], sessions: [], meals: [], mealTemplates: [], ...state },
    today: day, now: `${day}T10:30`, locale: language === 'en' ? 'en-US' : 'es-EC', t: (es, en) => language === 'en' ? en : es,
    esc, icon: () => '', nav: route => `data-route="${route}"`, page: ({ title, body }) => `<h1>${title}</h1>${body}`,
    heading: title => title, empty: (_, title, message) => `${title}: ${message}`, date: value => value,
    shift: (value, offset) => new Date(new Date(`${value}T12:00:00Z`).getTime() + offset * 86400000).toISOString().slice(0, 10),
    register: (name, fn) => routes.set(name, fn), form: (name, fn) => forms.set(name, fn), action: (name, fn) => actions.set(name, fn),
    id: () => `new-${++serial}`, toast: message => messages.push(message), save: message => { saves++; messages.push(message); },
    back: () => { backs++; }, go() {},
  };
  if (atomic) app.commitState = async (next, message) => { commits.push(structuredClone(next)); if (!success) return false; app.state = next; messages.push(message); return true; };
  registerGymNutrition(app);
  return { app, routes, forms, messages, commits, get backs() { return backs; }, get saves() { return saves; },
    submit: (values, name, muscle) => forms.get('exercise-save')(data(values), form(name, muscle)),
  };
}

test('el editor propio precarga y escapa nombre/grupo/patrón e impide editar elementos base', () => {
  const original = { ...own(), name: 'Remo "especial"', muscle: '<Espalda>' };
  const h = harness({ customExercises: [original] });
  const html = h.routes.get('exercise-edit')({ id: original.id });
  assert.match(html, /Editar ejercicio propio/); assert.match(html, /name="id" value="own-row"/);
  assert.match(html, /name="name"[^>]*value="Remo &quot;especial&quot;"/); assert.match(html, /&lt;Espalda&gt;/);
  assert.match(html, /value="row" selected/); assert.match(html, /sesiones anteriores conservarán/);
  assert.doesNotMatch(h.routes.get('exercise-edit')({ id: 'bench-press' }), /data-form="exercise-save"/);
  assert.doesNotMatch(h.routes.get('exercise-edit')({ id: 'missing' }), /data-form="exercise-save"/);
  const en = harness({ customExercises: [own()] }, { language: 'en' });
  assert.match(en.routes.get('exercise-edit')({ id: 'own-row' }), /Edit custom exercise/);
  assert.match(en.routes.get('exercise-new')(), /Register exercise/);
});

test('renombrar conserva ID y metadatos, actualiza rutinas por ID y mantiene sesiones históricas auténticas', async () => {
  const original = own();
  const history = [{ id: 'past', routineId: 'routine', title: 'Rutina anterior', date: '2026-12-02', exercises: [{ exerciseId: original.id, name: original.name, sets: [{ kg: 22.5, reps: 12 }] }] }];
  const sessions = structuredClone(history);
  const h = harness({ customExercises: [original], sessions,
    routines: [{ id: 'routine', title: 'Mi rutina', date: day, time: '18:00', exercises: [{ exerciseId: original.id, name: original.name, sets: 4, rest: 90 }, { name: original.name, sets: 2 }, original.name] }],
  });
  await h.submit({ id: original.id, pattern: 'hinge' }, '  Remo corregido  ', '  Espalda y cadera  ');
  assert.deepEqual(h.app.state.customExercises[0], { ...original, name: 'Remo corregido', muscle: 'Espalda y cadera', pattern: 'hinge' });
  assert.deepEqual(h.app.state.routines[0].exercises, [{ exerciseId: original.id, name: 'Remo corregido', sets: 4, rest: 90 }, { name: original.name, sets: 2 }, original.name]);
  assert.deepEqual(h.app.state.sessions, history); assert.equal(original.name, 'Remo propio');
  assert.equal(previousWeight(h.app.state.sessions, 'Remo corregido', original.id), 22.5);
  assert.match(h.routes.get('session-new')({ id: 'routine' }), /Remo corregido/);
  assert.match(h.routes.get('session-new')({ id: 'routine' }), /22,5 kg/);
  assert.equal(h.backs, 1); assert.equal(h.commits.length, 1); assert.equal(h.saves, 0);
});

test('edición con el mismo nombre es válida y no fabrica un ejercicio duplicado', async () => {
  const h = harness({ customExercises: [own()] });
  await h.submit({ id: 'own-row', pattern: 'row' }, 'Remo propio', 'Dorsales');
  assert.equal(h.app.state.customExercises.length, 1); assert.equal(h.app.state.customExercises[0].id, 'own-row');
  assert.equal(h.app.state.customExercises[0].muscle, 'Dorsales');
});

test('rechaza duplicados propios y nombres del catálogo en ambos idiomas sin alterar datos', async () => {
  const h = harness({ customExercises: [own(), { id: 'second', name: 'Otro remo', muscle: 'Espalda', pattern: 'row' }] });
  const before = structuredClone(h.app.state);
  for (const name of [' OTRO REMO ', 'Press de banca', ' BENCH PRESS ']) await h.submit({ id: 'own-row', pattern: 'row' }, name, 'Espalda');
  assert.deepEqual(h.app.state, before); assert.equal(h.commits.length, 0); assert.equal(h.backs, 0);
  assert.ok(h.messages.every(message => /Ya existe/.test(message)));
});

test('campos vacíos, longitud y patrón inválido se rechazan antes de persistir', async () => {
  const h = harness({ customExercises: [own()] });
  const before = structuredClone(h.app.state);
  const emptyName = form('  ', 'Espalda');
  await h.forms.get('exercise-save')(data({ id: 'own-row', pattern: 'row' }), emptyName);
  assert.match(emptyName.elements.name.validity, /nombre/);
  const emptyMuscle = form('Un nombre', '  ');
  await h.forms.get('exercise-save')(data({ id: 'own-row', pattern: 'row' }), emptyMuscle);
  assert.match(emptyMuscle.elements.muscle.validity, /grupo muscular/);
  await h.submit({ id: 'own-row', pattern: 'not-a-pattern' }, 'Un nombre', 'Espalda');
  await h.submit({ id: 'own-row', pattern: 'row' }, 'x'.repeat(81), 'Espalda');
  await h.submit({ id: 'own-row', pattern: 'row' }, 'Un nombre', 'x'.repeat(51));
  assert.deepEqual(h.app.state, before); assert.equal(h.commits.length, 0);
});

test('un ID retirado o del catálogo nunca crea un nuevo registro por accidente', async () => {
  const h = harness();
  const catalog = structuredClone(EXERCISE_CATALOG);
  for (const id of ['missing', 'bench-press']) await h.submit({ id, pattern: 'row' }, 'No guardar', 'Espalda');
  assert.deepEqual(h.app.state.customExercises, []); assert.deepEqual(EXERCISE_CATALOG, catalog); assert.equal(h.commits.length, 0);
});

test('un fallo al persistir no cambia el ejercicio ni las rutinas ni abandona el editor', async () => {
  const h = harness({ customExercises: [own()], routines: [{ id: 'r', title: 'Rutina', exercises: [{ exerciseId: 'own-row', name: 'Remo propio', sets: 3 }] }] }, { success: false });
  const before = structuredClone(h.app.state);
  await h.submit({ id: 'own-row', pattern: 'row' }, 'Otro nombre', 'Espalda');
  assert.deepEqual(h.app.state, before); assert.equal(h.backs, 0); assert.equal(h.commits.length, 1);
});

test('crear mantiene IDs nuevos y el camino save de embebidos anteriores sigue disponible', async () => {
  const h = harness({}, { atomic: false });
  await h.submit({ pattern: 'row' }, 'Mi remo', 'Espalda');
  await h.submit({ pattern: 'press' }, 'Mi press', 'Pecho');
  assert.deepEqual(h.app.state.customExercises.map(item => item.id), ['new-1', 'new-2']);
  assert.equal(h.backs, 2); assert.equal(h.saves, 2);
});
