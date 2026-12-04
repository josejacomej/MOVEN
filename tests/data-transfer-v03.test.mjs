import test from 'node:test';
import assert from 'node:assert/strict';
import { BACKUP_SCHEMA_VERSION, BackupError, createBackup, exportJSON, exportMarkdown, parseBackup, prepareImport, registerDataTransfer } from '../src/data-transfer.js';
import { ensureFinanceState, accountBalance, balancesByCurrency } from '../src/finance-ledger.js';

const at = '2026-12-03T12:00:00.000Z';
const copy = value => JSON.parse(JSON.stringify(value));
const base = () => ({ movements: [], budgets: [], notes: [], routines: [], sessions: [], meals: [], mealTemplates: [], reminders: [], habits: [], medication: [], calendarEvents: [], medicationLog: {}, settings: { currency: 'USD' } });
const account = (id, currency = 'USD', openingBalanceCents = 0) => ({ id, name: id, currency, openingBalanceCents, type: 'bank', archived: false });
const category = (id, type = 'expense') => ({ id, type, name: id, archived: false, subcategories: [] });
const envelope = (state, schemaVersion = 2) => JSON.stringify({ format: 'moven-backup', schemaVersion, exportedAt: at, state });
const rejects = (run, code) => assert.throws(run, error => error instanceof BackupError && error.code === code);

function fixture() {
  const state = base();
  state.accounts = [account('bank', 'USD', 10000), { ...account('debt', 'USD', -5025), archived: true }, account('euro', 'EUR', 1500)];
  state.moneyCategories = [category('food'), category('salary', 'income')];
  state.moneyCategories[0].subcategories.push({ id: 'groceries', name: 'Supermercado', archived: false }, { id: 'old-sub', name: 'Anterior', archived: true });
  state.movements = [{ id: 'income', type: 'income', cents: 50000, currency: 'USD', category: 'Sueldo anterior', categoryId: 'salary', accountId: 'bank', date: '2026-12-01', memo: '' }, { id: 'expense', type: 'expense', cents: 1300, currency: 'USD', category: 'Comida anterior', categoryId: 'food', accountId: 'bank', subcategoryId: 'groceries', subcategory: 'Nombre histórico', date: '2026-12-02', memo: 'Compra' }];
  state.budgets = [{ id: 'budget', month: '2026-12', category: 'Comida anterior', categoryId: 'food', subcategoryId: 'groceries', accountId: 'bank', limit: 20000, currency: 'USD' }];
  state.balanceAdjustments = [{ id: 'adjust-negative', accountId: 'bank', deltaCents: -200, date: '2026-12-02', memo: 'Reconciliación' }, { id: 'adjust-positive', accountId: 'debt', deltaCents: 25, date: '2026-12-02', memo: '' }];
  state.moneyTransfers = [{ id: 'local-transfer', fromAccountId: 'bank', toAccountId: 'debt', fromCents: 1000, toCents: 1000, date: '2026-12-02', memo: '' }, { id: 'fx-transfer', fromAccountId: 'bank', toAccountId: 'euro', fromCents: 1000, toCents: 950, date: '2026-12-03', memo: 'Cambio explícito' }];
  state.customExercises = [{ id: 'my-row', name: 'Mi remo', muscle: 'Espalda', pattern: 'row', metadata: { originalName: 'Remo personal' } }];
  state.routines = [{ id: 'routine', title: 'Rutina', date: '', time: '', exercises: [{ exerciseId: 'my-row', name: 'Nombre histórico del remo', sets: 3 }, { exerciseId: 'bench-press', name: 'Press de banca', sets: 3 }] }];
  state.sessions = [{ id: 'session', routineId: 'routine', title: 'Rutina histórica', date: '2026-12-02', exercises: [{ exerciseId: 'my-row', name: 'Remo histórico', sets: [{ kg: 25.5, reps: 8 }] }, { exerciseId: 'bench-press', name: 'Press de banca', sets: [{ kg: 20, reps: 10 }] }] }];
  const meal = { title: 'Arroz', foods: [{ name: 'Arroz cocido', portion: '100 g', foodId: 'rice-cooked', grams: 100, estimatedNutrients: { calories: 130, protein: 2.7, carbs: 28, fat: 0.3 }, provenance: { retained: true } }], nutrientMode: 'estimate', nutrientComplete: true, nutrientCoverage: 1, nutrients: { calories: 130, protein: 2.7, carbs: 28, fat: 0.3 }, manualNutrients: { calories: 150 } };
  state.meals = [{ ...copy(meal), id: 'meal', date: '2026-12-03', time: '13:00', consumed: true }];
  state.mealTemplates = [{ ...copy(meal), id: 'recipe' }];
  state.nutritionProfile = { mode: 'estimate', age: 30, weightKg: 70, heightCm: 170, sex: 'female', activity: 1.6, deficitPercent: 10, manualCalories: 1800, pregnant: false, breastfeeding: false, personalMemo: 'Conservar' };
  state.habits = [{ id: 'water', title: 'Agua', target: 2, unit: 'L', step: 0.25, history: ['2026-12-01'], logs: { '2026-12-01': { value: 8, target: 8, unit: 'vasos', note: 'Objetivo histórico' }, '2026-12-02': { value: 0.75, target: 2, unit: 'L' } } }];
  state.medication = [{ id: 'med', schedules: [{ start: '2026-12-01', name: 'Crema anterior', dose: 'Uso indicado', medicationType: 'cream', times: ['08:00'] }, { start: '2026-12-03', name: 'Gotas actuales', dose: 'Uso indicado', medicationType: 'drops', times: ['10:00'] }] }];
  state.medicationLog = { 'med|2026-12-01|08:00': 'taken', 'med|2026-12-03|10:00': 'pending' };
  state.settings.widget = { showMedication: true, showActivity: false };
  state.customMetadata = { text: 'ñ🙂\n```\n<!-- moven-backup:2 -->', nullable: null, values: [1, 'x', false] };
  state.futureCollection = [{ id: 'extension-1', payload: { preserved: 'yes' } }];
  return state;
}

test('v2 JSON and Markdown roundtrip every new field, historical snapshots and signed balances exactly', () => {
  const state = fixture(), before = copy(state);
  assert.equal(BACKUP_SCHEMA_VERSION, 2);
  for (const output of [exportJSON(state, { exportedAt: at }), exportMarkdown(state, { exportedAt: at }), exportMarkdown(state, { exportedAt: at, language: 'en' })]) {
    const restored = parseBackup(output);
    assert.equal(restored.schemaVersion, 2); assert.deepEqual(restored.state, state);
    assert.deepEqual(balancesByCurrency(restored.state), balancesByCurrency(state));
    assert.equal(accountBalance(restored.state, 'debt'), -4000);
    assert.deepEqual(prepareImport(output, base(), 'replace').state, state);
  }
  assert.deepEqual(createBackup(state, { exportedAt: at }).state, state);
  assert.deepEqual(state, before);
});

test('migrating a long legacy category still allows a complete backup and restoration', () => {
  const state = base();
  const categoryName = 'é'.repeat(60);
  state.movements = [{ id: 'legacy-long-category', type: 'expense', currency: 'USD', cents: 250, category: categoryName, date: '2026-12-03', memo: '' }];
  state.budgets = [{ id: 'legacy-long-budget', category: categoryName, currency: 'USD', month: '2026-12', limit: 500 }];
  ensureFinanceState(state);
  assert.ok(state.movements[0].categoryId.length <= 256);
  assert.equal(state.movements[0].categoryId, state.budgets[0].categoryId);
  assert.deepEqual(parseBackup(exportJSON(state, { exportedAt: at })).state, state);
  assert.deepEqual(parseBackup(exportMarkdown(state, { exportedAt: at })).state, state);
});

test('meal and recipe nutrition coverage snapshots preserve zero and partial values and reject invalid types or ranges', () => {
  const state = fixture();
  state.meals[0].nutrientComplete = false; state.meals[0].nutrientCoverage = 0;
  state.mealTemplates[0].nutrientComplete = false; state.mealTemplates[0].nutrientCoverage = 0.5;
  for (const output of [exportJSON(state), exportMarkdown(state)]) assert.deepEqual(parseBackup(output).state, state);
  for (const key of ['meals', 'mealTemplates']) for (const [field, value] of [['nutrientComplete', 'false'], ['nutrientComplete', 1], ['nutrientCoverage', '0.5'], ['nutrientCoverage', -0.01], ['nutrientCoverage', 1.01]]) {
    const invalid = fixture(); invalid[key][0][field] = value;
    rejects(() => parseBackup(envelope(invalid)), 'value');
  }
});

test('legacy v1 JSON and Markdown remain valid without any new collection or identifier', () => {
  const state = base();
  state.movements.push({ id: 'old-movement', type: 'income', cents: 1234, category: 'Sueldo', date: '2026-12-01', memo: '' });
  state.routines.push({ id: 'old-routine', title: 'Antes', date: '', time: '', exercises: ['Sentadilla'] });
  state.sessions.push({ id: 'old-session', routineId: 'old-routine', title: 'Antes', date: '2026-12-01', exercises: [{ name: 'Sentadilla', sets: [{ kg: 0, reps: 10 }] }] });
  const source = envelope(state, 1);
  for (const input of [source, '# Respaldo antiguo\n\n<!-- moven-backup:1 -->\n```moven-backup-json\n' + source + '\n```\n']) {
    const parsed = parseBackup(input);
    assert.equal(parsed.schemaVersion, 1); assert.equal(parsed.state.movements[0].currency, 'USD');
    for (const key of ['accounts', 'moneyCategories', 'moneyTransfers', 'balanceAdjustments', 'customExercises', 'nutritionProfile']) assert.equal(Object.hasOwn(parsed.state, key), false);
    assert.deepEqual(prepareImport(input, base(), 'merge').state.sessions, state.sessions);
  }
});

test('new collections are optional when absent and strictly typed, uniquely identified when present', () => {
  const changes = [
    ['structure', state => { state.accounts = null; }], ['structure', state => { state.customExercises = {}; }],
    ['id', state => { state.accounts.push(copy(state.accounts[0])); }], ['id', state => { state.moneyCategories[0].subcategories.push(copy(state.moneyCategories[0].subcategories[0])); }],
    ['value', state => { state.accounts[0].openingBalanceCents = -1.1; }], ['value', state => { state.accounts[0].openingBalanceCents = Number.MIN_SAFE_INTEGER - 1; }],
    ['value', state => { state.accounts[0].archived = 'false'; }], ['value', state => { state.moneyCategories[0].type = 'other'; }],
    ['structure', state => { state.moneyCategories[0].subcategories = null; }], ['value', state => { state.balanceAdjustments[0].deltaCents = 1.5; }],
    ['id', state => { state.customExercises[0].id = 'bench-press'; }], ['value', state => { state.customExercises[0].pattern = 'unknown-pattern'; }],
  ];
  for (const [code, change] of changes) { const state = fixture(); change(state); rejects(() => parseBackup(envelope(state)), code); }
});

test('finance references require an existing account, matching currency/type and the correct subcategory parent', () => {
  const changes = [
    ['reference', state => { state.movements[0].accountId = 'missing'; }], ['reference', state => { delete state.accounts; }],
    ['reference', state => { state.movements[0].currency = 'EUR'; }], ['reference', state => { state.budgets[0].accountId = 'euro'; }],
    ['reference', state => { state.movements[0].categoryId = 'food'; }], ['reference', state => { state.budgets[0].categoryId = 'salary'; }],
    ['reference', state => { delete state.movements[1].categoryId; }], ['reference', state => { state.movements[1].subcategoryId = 'not-in-parent'; }],
    ['id', state => { state.movements[0].accountId = ''; }], ['reference', state => { state.balanceAdjustments[0].accountId = 'missing'; }],
    ['reference', state => { state.moneyTransfers[0].toAccountId = 'missing'; }],
  ];
  for (const [code, change] of changes) { const state = fixture(); change(state); rejects(() => parseBackup(envelope(state)), code); }
});

test('transfers require positive amounts and equal amounts within one currency without altering other currency amounts', () => {
  const state = fixture();
  assert.equal(parseBackup(envelope(state)).state.moneyTransfers[1].toCents, 950);
  for (const [field, value, code] of [['fromCents', 0, 'value'], ['toCents', -1, 'value'], ['fromCents', 1.5, 'value'], ['toCents', 999, 'reference'], ['toAccountId', 'bank', 'reference']]) {
    const bad = fixture(); bad.moneyTransfers[0][field] = value;
    rejects(() => parseBackup(envelope(bad)), code);
  }
});

test('exercise references accept builtin and custom ids while legacy names are retained', () => {
  const state = fixture();
  assert.deepEqual(parseBackup(envelope(state)).state.sessions[0].exercises, state.sessions[0].exercises);
  for (const record of ['routines', 'sessions']) {
    const bad = fixture(); bad[record][0].exercises[0].exerciseId = 'missing';
    rejects(() => parseBackup(envelope(bad)), 'reference');
  }
  const legacy = fixture();
  delete legacy.routines[0].exercises[0].exerciseId; delete legacy.sessions[0].exercises[0].exerciseId;
  assert.deepEqual(parseBackup(envelope(legacy)).state, legacy);
});

test('new nutrition, habit snapshot, medication type and widget fields reject malformed values', () => {
  const changes = [
    ['structure', state => { state.nutritionProfile = []; }], ['value', state => { state.nutritionProfile.activity = '1.6'; }],
    ['value', state => { state.nutritionProfile.pregnant = 'false'; }], ['value', state => { state.nutritionProfile.manualCalories = 0; }],
    ['value', state => { state.meals[0].foods[0].grams = 0; }], ['value', state => { state.meals[0].foods[0].estimatedNutrients.calories = -5; }],
    ['value', state => { state.mealTemplates[0].nutrientMode = 'automatic'; }], ['value', state => { state.mealTemplates[0].manualNutrients.calories = '150'; }],
    ['value', state => { state.habits[0].target = 0; }], ['value', state => { state.habits[0].step = -1; }],
    ['date', state => { state.habits[0].logs['2026-02-30'] = { value: 1, target: 2, unit: 'L' }; }],
    ['value', state => { state.habits[0].logs['2026-12-01'].target = 0; }], ['value', state => { state.habits[0].logs['2026-12-01'].value = -1; }],
    ['value', state => { state.medication[0].schedules[0].medicationType = 'unknown'; }],
    ['value', state => { state.settings.widget.showMedication = 'yes'; }], ['value', state => { state.settings.widget.showActivity = 1; }],
  ];
  for (const [code, change] of changes) { const state = fixture(); change(state); rejects(() => parseBackup(envelope(state)), code); }
});

test('merge combines every new array by id, preserves current versions and adds independent extra collection records', () => {
  const current = fixture(), incoming = fixture(), before = copy(current);
  incoming.accounts[0].name = 'Nombre importado'; incoming.accounts.push(account('new-account'));
  incoming.moneyCategories.push(category('new-category'));
  incoming.balanceAdjustments.push({ id: 'new-adjustment', accountId: 'new-account', deltaCents: -500, date: '2026-12-03', memo: '' });
  incoming.moneyTransfers.push({ id: 'new-transfer', fromAccountId: 'bank', toAccountId: 'new-account', fromCents: 250, toCents: 250, date: '2026-12-03', memo: '' });
  incoming.customExercises.push({ id: 'new-exercise', name: 'Nuevo', muscle: 'Core', pattern: 'core' });
  incoming.futureCollection.push({ id: 'extension-2', payload: { added: true } });
  incoming.nutritionProfile.manualCalories = 2000;
  const merged = prepareImport(envelope(incoming), current, 'merge');
  for (const key of ['accounts', 'moneyCategories', 'balanceAdjustments', 'moneyTransfers', 'customExercises', 'futureCollection']) {
    assert.equal(merged.state[key].length, current[key].length + 1); assert.equal(merged.preview.collections[key].added, 1);
  }
  assert.equal(merged.state.accounts[0].name, current.accounts[0].name);
  assert.equal(merged.preview.collections.accounts.conflicts, 1);
  assert.deepEqual(merged.state.nutritionProfile, current.nutritionProfile);
  assert.equal(merged.preview.nutritionProfileChanged, true); assert.equal(merged.preview.nutritionProfileResolution, 'keep-current');
  assert.deepEqual(current, before);
  const repeated = prepareImport(envelope(incoming), merged.state, 'merge');
  assert.equal(repeated.preview.totals.added, 0); assert.deepEqual(repeated.state, merged.state);
  assert.deepEqual(prepareImport(envelope(incoming), current, 'replace').state, incoming);
});

test('merge accepts missing optional arrays and takes an imported nutrition profile only when current lacks one', () => {
  const current = base(), incoming = fixture();
  const merged = prepareImport(envelope(incoming), current, 'merge');
  assert.deepEqual(merged.state.accounts, incoming.accounts); assert.deepEqual(merged.state.customExercises, incoming.customExercises);
  assert.deepEqual(merged.state.nutritionProfile, incoming.nutritionProfile); assert.equal(merged.preview.nutritionProfileResolution, 'use-imported');
  const retained = prepareImport(envelope(base()), incoming, 'merge');
  assert.deepEqual(retained.state.accounts, incoming.accounts); assert.deepEqual(retained.state.nutritionProfile, incoming.nutritionProfile);
});

test('merge rejects references incompatible with retained currencies and category types without mutating either state', () => {
  const current = fixture(), incoming = fixture();
  incoming.accounts[0].currency = 'EUR';
  incoming.movements = [{ id: 'new-foreign-income', type: 'income', cents: 500, currency: 'EUR', accountId: 'bank', categoryId: 'salary', category: 'Sueldo', date: '2026-12-03', memo: '' }];
  incoming.budgets = []; incoming.moneyTransfers = [];
  const before = copy(current), incomingBefore = copy(incoming);
  rejects(() => prepareImport(envelope(incoming), current, 'merge'), 'reference');
  assert.deepEqual(current, before); assert.deepEqual(incoming, incomingBefore);
  assert.deepEqual(prepareImport(envelope(incoming), current, 'replace').state, incoming);
  const categoryConflict = fixture();
  categoryConflict.moneyCategories[0].type = 'income'; categoryConflict.movements = [{ ...categoryConflict.movements[0], id: 'new-category-ref', categoryId: 'food' }]; categoryConflict.budgets = [];
  rejects(() => prepareImport(envelope(categoryConflict), current, 'merge'), 'reference');
});

test('preview explains current nutrition profile priority and exposes counts for each new collection', async () => {
  const routes = new Map(), actions = new Map(), nodes = new Map();
  const current = fixture(), incoming = fixture(); incoming.nutritionProfile.manualCalories = 2100;
  const source = exportJSON(incoming, { exportedAt: at });
  nodes.set('dt-import-file', { files: [{ name: 'backup-v2.json', size: source.length, text: async () => source }] }); nodes.set('dt-import-mode', { value: 'merge' });
  globalThis.document = { getElementById: name => nodes.get(name) };
  let html = '';
  const app = { state: current, settings: current.settings, t: (_, en) => en, esc: value => String(value ?? '').replaceAll('<', '&lt;'), icon: () => '', register: (name, fn) => routes.set(name, fn), action: (name, fn) => actions.set(name, fn), page: ({ body }) => body, render() { html = routes.get('data-transfer')(); } };
  registerDataTransfer(app);
  await actions.get('import-preview')();
  assert.match(html, /your current profile will be kept/);
  for (const label of ['Accounts', 'Money categories', 'Balance adjustments', 'Transfers', 'Custom exercises']) assert.ok(html.includes(`<th scope="row">${label}</th>`));
  assert.deepEqual(app.state, current);
});
