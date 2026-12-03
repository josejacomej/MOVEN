import test from 'node:test';
import assert from 'node:assert/strict';
import { emptyState } from '../src/runtime.js';
import { seedMoneyNotes } from '../src/money-notes.js';
import { seedGymNutrition } from '../src/gym-nutrition.js';
import { seedDayModules } from '../src/day-modules.js';
import { seedPlanning } from '../src/planning.js';
import { BackupError, createBackup, exportJSON, exportMarkdown, parseBackup, prepareImport, registerDataTransfer, MAX_IMPORT_BYTES } from '../src/data-transfer.js';

const today = '2026-12-03';
const exportedAt = '2026-12-03T12:34:56.789Z';
const shift = (day, amount) => new Date(Date.parse(`${day}T12:00:00Z`) + amount * 86400000).toISOString().slice(0, 10);
const copy = value => JSON.parse(JSON.stringify(value));
function fixture() {
  const state = {
    ...emptyState(), ...seedMoneyNotes({ today, shift }), ...seedGymNutrition(today),
    ...seedDayModules(today), ...seedPlanning(today),
    settings: {
      theme: 'dark', language: 'en', currency: 'EUR', weekStartsOn: 1, monthStartsOn: 18,
      calendarView: 'agenda', calendarSort: 'title', homeOrder: ['money', 'attention', 'gym', 'nutrition', 'agenda', 'fit', 'completed'], hiddenHomeSections: ['fit'],
      notifications: { enabled: true, reminders: true, medication: true, capture: true, captureTime: '21:00' },
      widget: { showBalance: false, showHabits: true, showReminder: true }, extra: { untouched: 'custom metadata' },
    },
    customMetadata: { history: [{ at: exportedAt, value: '保留\nñ🙂' }], flag: false, nullable: null },
  };
  for (const item of [...state.movements, ...state.budgets]) item.currency = 'USD';
  state.notes[0].content = '<script>globalThis.executed = true</script>\n<img src=x onerror=alert(1)>\n```\n<!-- moven-backup:1 -->\n``````\nClosing literal </textarea>';
  state.notes[0].tags.push('HTML literal');
  state.routines.push({ id: 'unscheduled', title: 'Libre', date: '', time: '', exercises: [{ name: 'Sentadilla', sets: 3 }] });
  state.medication[0].schedules.push({ start: today, name: 'Nueva pauta', dose: 'Otra dosis', times: ['10:30', '22:30'] });
  state.medicationLog[`${state.medication[0].id}|${today}|10:30`] = 'taken';
  return state;
}
const envelope = state => JSON.stringify({ format: 'moven-backup', schemaVersion: 1, exportedAt, state });
const rejects = (run, code) => assert.throws(run, error => error instanceof BackupError && error.code === code);

test('JSON y Markdown recuperan todos los módulos, settings, IDs, fechas e historial sin tocar el original', () => {
  const state = fixture(), before = copy(state);
  const outputs = [exportJSON(state, { exportedAt }), exportMarkdown(state, { exportedAt, language: 'es' }), exportMarkdown(state, { exportedAt, language: 'en' })];
  for (const output of outputs) {
    const backup = parseBackup(output);
    assert.equal(backup.exportedAt, exportedAt);
    assert.deepEqual(backup.state, state);
    const prepared = prepareImport(output, { ...emptyState(), settings: { language: 'es' } }, 'replace');
    assert.deepEqual(prepared.state, state);
    assert.equal(prepared.preview.totals.conflicts, 0);
    assert.equal(prepared.preview.collections.medicationLog.resulting, Object.keys(state.medicationLog).length);
  }
  assert.deepEqual(state, before);
  assert.equal(globalThis.executed, undefined);
  assert.match(outputs[1], /&lt;script&gt;/);
  assert.match(outputs[1], /## Historial de tomas/);
  assert.match(outputs[2], /## Settings/);
});

test('respaldo conserva USD implícito legado sin reinterpretar importes al cambiar moneda preferida', () => {
  const state = fixture();
  for (const record of [...state.movements, ...state.budgets]) delete record.currency;
  const original = copy(state);
  const exported = exportJSON(state, { exportedAt });
  assert.equal(JSON.parse(exported).state.movements[0].currency, undefined);
  const imported = parseBackup(exported).state;
  assert.equal(imported.settings.currency, 'EUR');
  for (const record of [...imported.movements, ...imported.budgets]) assert.equal(record.currency, 'USD');
  assert.equal(imported.movements[0].cents, state.movements[0].cents);
  assert.deepEqual(state, original);
});

test('combinar nunca duplica IDs y conserva versiones actuales con conflictos explícitos', () => {
  const current = fixture(), incoming = copy(current);
  incoming.notes[0].content = 'Versión distinta en respaldo';
  incoming.notes.push({ id: 'new-note', title: 'Nueva', content: 'Contenido', tags: [], updatedAt: exportedAt });
  incoming.settings.theme = 'light';
  const logKey = Object.keys(incoming.medicationLog)[0];
  incoming.medicationLog[logKey] = 'omitted';
  incoming.medicationLog[`${current.medication[0].id}|2026-12-01|09:00`] = 'taken';
  // The seed already contains this day/time, so choose a genuinely new valid dose.
  incoming.medicationLog[`${current.medication[0].id}|2026-11-30|09:00`] = 'taken';
  const before = copy(current);
  const merged = prepareImport(envelope(incoming), current, 'merge');
  assert.equal(merged.state.notes.length, current.notes.length + 1);
  assert.equal(merged.state.notes[0].content, current.notes[0].content);
  assert.equal(merged.state.settings.theme, 'dark');
  assert.equal(merged.state.medicationLog[logKey], current.medicationLog[logKey]);
  assert.equal(merged.preview.collections.notes.conflicts, 1);
  assert.equal(merged.preview.collections.notes.added, 1);
  assert.equal(merged.preview.conflicts.find(entry => entry.collection === 'notes').resolution, 'keep-current');
  assert.deepEqual(current, before);
  const repeated = prepareImport(envelope(incoming), merged.state, 'merge');
  assert.equal(repeated.preview.totals.added, 0);
  assert.deepEqual(repeated.state, merged.state);
});

test('reemplazar restaura ajustes y datos completos, e informa registros retirados y sobrescritos', () => {
  const current = fixture(), incoming = copy(current);
  incoming.notes.splice(1, 1);
  incoming.notes[0].content = 'Restaurado';
  incoming.settings.currency = 'GBP';
  const prepared = prepareImport(envelope(incoming), current, 'replace');
  assert.deepEqual(prepared.state, incoming);
  assert.equal(prepared.preview.collections.notes.removed, 1);
  assert.equal(prepared.preview.collections.notes.conflicts, 1);
  assert.equal(prepared.preview.settingsResolution, 'use-imported');
  assert.equal(prepared.preview.conflicts.find(entry => entry.collection === 'notes').resolution, 'use-imported');
});

test('rechaza archivos ajenos, JSON ambiguo, versiones futuras y módulos incompletos', () => {
  rejects(() => parseBackup('{"notes":[]}'), 'format');
  rejects(() => parseBackup('# documento cualquiera\n```json\n{}\n```'), 'format');
  rejects(() => parseBackup(exportJSON(fixture()) + '\n{}'), 'json');
  rejects(() => parseBackup(exportMarkdown(fixture()) + '\nTexto inesperado al final'), 'format');
  const backup = createBackup(fixture(), { exportedAt });
  backup.schemaVersion = 99;
  rejects(() => parseBackup(JSON.stringify(backup)), 'version');
  backup.schemaVersion = 1;
  backup.newEnvelopeFeature = true;
  rejects(() => parseBackup(JSON.stringify(backup)), 'structure');
  const incomplete = fixture(); delete incomplete.sessions;
  rejects(() => parseBackup(envelope(incomplete)), 'structure');
  const partial = fixture(); partial.notes.push({ id: 'empty-note' });
  rejects(() => parseBackup(envelope(partial)), 'value');
  rejects(() => prepareImport(exportJSON(fixture()), fixture(), 'unknown'), 'mode');
});

test('valida fechas reales, horas, tipos, IDs, referencias y horarios sin mutar datos actuales', () => {
  const cases = [
    ['date', s => { s.movements[0].date = '2026-02-30'; }],
    ['date', s => { s.notes[0].updatedAt = '2026-02-30T12:00:00Z'; }],
    ['date', s => { s.reminders[0].time = '24:00'; }],
    ['value', s => { s.movements[0].cents = '100'; }],
    ['value', s => { s.settings.notifications.enabled = 'true'; }],
    ['value', s => { s.settings.monthStartsOn = 32; }],
    ['structure', s => { s.settings = []; }],
    ['id', s => { s.notes.push(copy(s.notes[0])); }],
    ['id', s => { s.routines[0].id = ''; }],
    ['reference', s => { s.sessions[0].routineId = 'missing'; }],
    ['reference', s => { s.medicationLog['missing|2026-12-01|09:00'] = 'taken'; }],
    ['reference', s => { s.medicationLog[`${s.medication[0].id}|2026-12-01|04:00`] = 'taken'; }],
  ];
  const current = fixture(), before = copy(current);
  for (const [code, change] of cases) {
    const incoming = fixture(); change(incoming);
    rejects(() => prepareImport(envelope(incoming), current, 'replace'), code);
    assert.deepEqual(current, before);
  }
});

test('rechaza un merge que introduciría historial de otra pauta con el mismo ID', () => {
  const current = fixture(), incoming = copy(current), medicationId = incoming.medication[0].id;
  incoming.medication[0].schedules.at(-1).times = ['11:00'];
  delete incoming.medicationLog[`${medicationId}|${today}|10:30`];
  incoming.medicationLog[`${medicationId}|${today}|11:00`] = 'taken';
  rejects(() => prepareImport(envelope(incoming), current, 'merge'), 'reference');
  assert.deepEqual(prepareImport(envelope(incoming), current, 'replace').state, incoming);
});

test('límite de 10 MB y cantidades impiden procesamiento ilimitado', () => {
  rejects(() => parseBackup(' '.repeat(MAX_IMPORT_BYTES + 1)), 'size');
  const incoming = fixture();
  incoming.habits = Array.from({ length: 20001 }, (_, i) => ({ id: `h-${i}`, title: 'Hábito', history: [] }));
  rejects(() => parseBackup(envelope(incoming)), 'count');
});

test('exportar rechaza funciones, ciclos y accesores en vez de perderlos silenciosamente', () => {
  const state = fixture(); state.settings.bad = () => {};
  rejects(() => exportJSON(state), 'structure');
  delete state.settings.bad; state.customMetadata.cycle = state;
  rejects(() => exportJSON(state), 'structure');
  delete state.customMetadata.cycle;
  Object.defineProperty(state.settings, 'accessor', { enumerable: true, get() { throw new Error('Should not execute'); } });
  rejects(() => exportJSON(state), 'structure');
});

function uiHarness({ failBackup = false, failCommit = false } = {}) {
  const routes = new Map(), actions = new Map(), nodes = new Map(), messages = [], writes = [];
  const state = fixture();
  let backup = null, html = '';
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  globalThis.document = { getElementById: id => nodes.get(id) };
  const app = {
    state, settings: state.settings, t: (_, en) => en, esc, icon: () => '', page: ({ title, body }) => title + body,
    register: (name, fn) => routes.set(name, fn), action: (name, fn) => actions.set(name, fn),
    render() { html = routes.get('data-transfer')?.() ?? ''; }, toast: message => messages.push(message),
    async backupBeforeImport(before) { if (failBackup) return false; backup = copy(before); return true; },
    async commitState(next) { if (failCommit) return false; this.state = copy(next); this.settings = this.state.settings; this.render(); return true; },
    async restoreImportBackup() { if (!backup) return false; return this.commitState(backup); },
    async writeExport(payload) { writes.push(payload); return true; },
  };
  registerDataTransfer(app); app.render();
  return {
    app, nodes, messages, writes, get html() { return html; }, action: name => actions.get(name)(),
    file(state, mode = 'merge') {
      nodes.set('dt-import-file', { files: [{ name: 'test.json', size: 400, text: async () => envelope(state) }] });
      nodes.set('dt-import-mode', { value: mode });
    },
  };
}

test('UI revisa sin mutar, escapa texto, confirma reemplazo y permite deshacer la copia completa', async () => {
  const h = uiHarness(), before = copy(h.app.state), incoming = fixture();
  incoming.notes[0].title = '<img src=x onerror=alert(1)>';
  incoming.settings.theme = 'light';
  h.file(incoming, 'replace');
  await h.action('import-preview');
  assert.deepEqual(h.app.state, before);
  assert.match(h.html, /&lt;img/);
  assert.doesNotMatch(h.html, /<img src=x/);
  await h.action('import-apply');
  assert.deepEqual(h.app.state, before);
  h.nodes.set('dt-replace-confirm', { checked: true });
  await h.action('import-apply');
  assert.deepEqual(h.app.state, incoming);
  await h.action('import-undo');
  assert.deepEqual(h.app.state, before);
  await h.action('export-json'); await h.action('export-md');
  assert.equal(h.writes.length, 2);
  for (const write of h.writes) assert.deepEqual(parseBackup(write.text).state, before);
});

test('UI no aplica si la copia preventiva o la persistencia fallan; cancelar y rechazar conservan datos', async () => {
  for (const failure of [{ failBackup: true }, { failCommit: true }]) {
    const h = uiHarness(failure), before = copy(h.app.state), incoming = fixture();
    incoming.notes.push({ id: 'new', title: 'Nueva', content: 'Hola', tags: [], updatedAt: exportedAt });
    h.file(incoming);
    await h.action('import-preview'); await h.action('import-apply');
    assert.deepEqual(h.app.state, before);
    assert.match(h.html, /role="alert"/);
    await h.action('import-cancel');
    assert.deepEqual(h.app.state, before);
    assert.doesNotMatch(h.html, /id="dt-preview-title"/);
  }
});

test('UI vuelve a pedir revisión si los datos cambian desde la vista previa', async () => {
  const h = uiHarness(), incoming = fixture();
  incoming.notes.push({ id: 'new', title: 'Nueva', content: '', tags: [], updatedAt: exportedAt });
  h.file(incoming);
  await h.action('import-preview');
  h.app.state.notes[0].content = 'Editado después de revisar';
  const before = copy(h.app.state);
  await h.action('import-apply');
  assert.deepEqual(h.app.state, before);
  assert.match(h.html, /Review the updated preview/);
  await h.action('import-apply');
  assert.equal(h.app.state.notes.length, before.notes.length + 1);
  assert.equal(h.app.state.notes[0].content, before.notes[0].content);
});
