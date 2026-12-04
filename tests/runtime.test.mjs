import { test } from 'node:test';
import assert from 'node:assert/strict';
import { localClock, emptyState, createPersistence, backDestination, validateState } from '../src/runtime.js';

test('el reloj usa la fecha local, incluido el cambio de año', () => {
  assert.deepEqual(localClock(new Date(2026, 11, 31, 23, 59)), { today: '2026-12-31', now: '2026-12-31T23:59' });
  assert.deepEqual(localClock(new Date(2027, 0, 1, 0, 1)), { today: '2027-01-01', now: '2027-01-01T00:01' });
});

test('primera apertura vacía; demo y personal mantienen almacenes distintos', async () => {
  const values = new Map();
  const adapter = { get: async ({ key }) => ({ value: values.get(key) ?? null }), set: async ({ key, value }) => { values.set(key, value); } };
  const personal = createPersistence(adapter, 'personal');
  const demo = createPersistence(adapter, 'demo');
  const state = emptyState();
  assert.deepEqual(await personal.load(state), state);
  const example = { ...emptyState(), notes: [{ id: 'example', title: 'Ejemplo', content: '', tags: [] }] };
  await demo.load(example);
  await demo.save(example);
  assert.deepEqual(await personal.load(emptyState()), emptyState());
  const loaded = await demo.load(emptyState());
  assert.deepEqual(loaded, validateState(structuredClone(example)));
  assert.deepEqual(loaded.movements, []);
  assert.deepEqual(loaded.sessions, []);
  assert.deepEqual(loaded.notes, example.notes);
  assert.deepEqual(validateState(structuredClone(loaded)), loaded, 'la migración no duplica cuentas ni categorías');
});

test('serializa escrituras y captura cada cambio antes de la siguiente mutación', async () => {
  const writes = [];
  const resolvers = [];
  const adapter = { get: async () => ({ value: null }), set: ({ value }) => new Promise(resolve => { writes.push(JSON.parse(value)); resolvers.push(resolve); }) };
  const store = createPersistence(adapter, 'test');
  await store.load(emptyState());
  const state = emptyState();
  state.habits.push({ id: 'water', title: 'Agua', history: [] });
  const first = store.save(state);
  state.habits[0].history.push('2026-12-02');
  const second = store.save(state);
  await Promise.resolve();
  assert.equal(writes.length, 1);
  assert.deepEqual(writes[0].state.habits[0].history, []);
  resolvers.shift()();
  await first;
  await Promise.resolve();
  assert.equal(writes.length, 2);
  assert.deepEqual(writes[1].state.habits[0].history, ['2026-12-02']);
  resolvers.shift()();
  await second;
});

test('un fallo al guardar se informa y permite reintentar', async () => {
  let fail = true;
  const store = createPersistence({ get: async () => ({ value: null }), set: async () => { if (fail) throw new Error('Disco lleno'); } }, 'test');
  await store.load(emptyState());
  await assert.rejects(store.save(emptyState()), /Disco lleno/);
  fail = false;
  await store.save(emptyState());
});

test('datos ilegibles no se sobrescriben con un estado vacío', async () => {
  let writes = 0;
  const store = createPersistence({ get: async () => ({ value: '{corrupto' }), set: async () => { writes++; } }, 'test');
  await assert.rejects(store.load(emptyState()));
  assert.equal(store.canSave, false);
  await assert.rejects(store.save(emptyState()), /Recarga/);
  assert.equal(writes, 0);
});

test('Android Atrás cierra primero el diálogo y minimiza solo en la raíz', () => {
  assert.equal(backDestination({ dialogOpen: true, depth: 2, native: true }), 'dialog');
  assert.equal(backDestination({ dialogOpen: false, depth: 2, native: true }), 'previous');
  assert.equal(backDestination({ dialogOpen: false, depth: 1, native: true }), 'minimize');
  assert.equal(backDestination({ dialogOpen: false, depth: 1, native: false }), 'modules');
});
