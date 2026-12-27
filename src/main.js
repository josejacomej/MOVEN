import { registerMoneyNotes, seedMoneyNotes } from './money-notes.js';
import { registerGymNutrition, seedGymNutrition } from './gym-nutrition.js';
import { registerDayModules, seedDayModules, reminderStatus } from './day-modules.js';
import { registerPlanning, seedPlanning } from './planning.js';
import { Capacitor } from '@capacitor/core';
import { Preferences } from '@capacitor/preferences';
import { App as NativeApp } from '@capacitor/app';
import { localClock, emptyState, createPersistence, backDestination, validateState, DATA_VERSION } from './runtime.js';
import { defaultSettings, normalizeSettings, resolveTheme } from './preferences.js';
import { registerSettings } from './settings.js';
import { registerDataTransfer } from './data-transfer.js';
import { registerNativeFeatures } from './native-features.js';
import { periodLabel } from './finance-settings.js';
import { translateUI } from './translations.js';
import { renderHome, renderFitPage, registerHomeActions } from './home.js';
import { registerProgress } from './progress.js';
import './settings.css';
import './data-transfer.css';
import './theme.css';
import './finance-v03.css';
import './gym-nutrition-v03.css';
import './habits-med-v03.css';
import './progress.css';
import { finishSplash } from './startup.js';
import { createDataReset } from './data-reset.js';
import { registerRecordActions } from './record-actions.js';
import './record-actions.css';
import { registerTour } from './tour.js';
import './palettes.css';
import './tour.css';
import './home-v04.css';
import { registerCatchUp, CATCH_UP_MODULES } from './catch-up.js';
import { registerRecordImportUI } from './record-import-ui.js';
import './catch-up.css';
import { registerModulePreferences } from './module-preferences.js';
import './module-preferences.css';
import './module-polish.css';

const icons = {
  home: '<path d="m3 10 9-7 9 7v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M9 21v-7h6v7"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="1.4"/><rect x="14" y="3" width="7" height="7" rx="1.4"/><rect x="3" y="14" width="7" height="7" rx="1.4"/><rect x="14" y="14" width="7" height="7" rx="1.4"/>',
  notebook: '<rect x="5" y="3" width="15" height="18" rx="2"/><path d="M3 7h4M3 12h4M3 17h4M10 8h6M10 12h5"/>',
  wallet: '<path d="M20 8H6a2 2 0 0 1 0-4h11a2 2 0 0 1 2 2v2M4 6v12a2 2 0 0 0 2 2h13a2 2 0 0 0 2-2v-2m0-4V9a1 1 0 0 0-1-1"/><path d="M22 12h-5a2 2 0 0 0 0 4h5zM17 14h.01"/>',
  dumbbell: '<path d="m6.5 17.5 11-11M4 13l7 7M13 4l7 7M2 16l6 6M16 2l6 6"/>',
  utensils: '<path d="M4 3v5a3 3 0 0 0 6 0V3M7 3v18m13-18c-3 1-5 4-5 8v2h5m0-10v18"/>',
  bell: '<path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9m-8 12a2 2 0 0 0 4 0"/>',
  habit: '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="m8 12 2.5 2.5L16 9M9 6h6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  x: '<path d="m6 6 12 12M18 6 6 18"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
  'arrow-left': '<path d="m12 19-7-7 7-7m-7 7h14"/>',
  'arrow-right': '<path d="m12 5 7 7-7 7m7-7H5"/>',
  'arrow-up-right': '<path d="M6 18 18 6M8 6h10v10"/>',
  'arrow-down-left': '<path d="M18 6 6 18m10 0H6V8"/>',
  'chevron-right': '<path d="m9 18 6-6-6-6"/>',
  'chevron-left': '<path d="m15 18-6-6 6-6"/>',
  'chevron-down': '<path d="m6 9 6 6 6-6"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  history: '<path d="M3 11a9 9 0 1 1 2 7M3 5v6h6m3-4v5l3 2"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/>',
  pill: '<path d="M9.5 3.5a5.3 5.3 0 0 1 7.5 7.5l-6 6a5.3 5.3 0 0 1-7.5-7.5z" transform="translate(1.5 1.5)"/><path d="m8.5 8.5 7 7"/>',
  pulse: '<path d="M2 12h4l3-7 4 14 3-7h6"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 4H6a2 2 0 0 0-2 2v10"/>',
  'arrow-up': '<path d="m6 10 6-6 6 6M12 4v16"/>',
  'arrow-down': '<path d="m6 14 6 6 6-6M12 4v16"/>',
  receipt: '<path d="M5 3v18l3-2 4 2 4-2 3 2V3l-3 2-4-2-4 2zm3 6h8m-8 4h8m-8 4h4"/>',
  search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4 4"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3m3 0-1 13H7L6 7m4 4v5m4-5v5"/>',
  tag: '<path d="M20 13 13 20a2 2 0 0 1-3 0l-7-7V4h9l8 7a2 2 0 0 1 0 2zM7.5 8h.01"/>',
  edit: '<path d="m14 5 5 5M4 20l4-.8L20 7a2 2 0 0 0-3-3L5 16z"/>',
  food: '<path d="M6 7h12l2 13H4L6 7Zm3 0a3 3 0 0 1 6 0"/>',
  water: '<path d="M12 3c2 4 6 7 6 12a6 6 0 0 1-12 0c0-5 4-8 6-12Z"/><path d="M9 15a3 3 0 0 0 3 3"/>',
  sparkle: '<path d="M12 2l2.5 7.5L22 12l-7.5 2.5L12 22l-2.5-7.5L2 12l7.5-2.5L12 2Z"/>',
  layers: '<path d="m12 3 9 5-9 5-9-5zm-9 9 9 5 9-5m-18 4 9 5 9-5"/>',
  target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
  'circle-check': '<circle cx="12" cy="12" r="9"/><path d="m8 12 2.5 2.5L16 9"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="m12 2 1.7 3.2 3.6-.2.2 3.6L21 10l-1.6 3.2 1.6 3.2-3.5 1.4-.2 3.6-3.6-.2L12 24l-1.7-3.2-3.6.2-.2-3.6L3 16l1.6-3.2L3 9.6l3.5-1.4.2-3.6 3.6.2z" transform="translate(1 0) scale(.9)"/>',
};
const iconAliases = {
  close: 'x', menu: 'grid', note: 'notebook', notes: 'notebook', 'file-text': 'notebook', 'notebook-pen': 'notebook',
  'check-circle': 'circle-check', 'list-checks': 'habit', 'check-square': 'habit', clipboard: 'habit',
  money: 'wallet', 'bell-ring': 'bell', 'circle-alert': 'clock', 'calendar-days': 'calendar', flame: 'target',
  'utensils-crossed': 'utensils', 'shopping-bag': 'food',
  'pen-line': 'edit', 'trash-2': 'trash', dot: 'target', repeat: 'history', minus: 'x',
};

const demoMode = new URLSearchParams(window.location.search).get('demo') === '1';
const storeKey = demoMode ? 'moven-demo-v1' : 'moven-personal-v1';
const storage = createPersistence(Preferences, storeKey);
const importBackupKey = `${storeKey}-before-import`;
const deviceTheme = window.matchMedia('(prefers-color-scheme: dark)');
const localDate = iso => new Date(iso + 'T12:00:00');
const dayISO = day => [day.getFullYear(), String(day.getMonth() + 1).padStart(2, '0'), String(day.getDate()).padStart(2, '0')].join('-');
const escape = (value = '') => String(value ?? '').replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[char]));
const icon = (name, size = 24) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[iconAliases[name] ?? name] ?? icons.sparkle}</svg>`;
const mark = `<span class="brand-mark" aria-hidden="true"><svg viewBox="0 0 40 40" width="36" height="36"><rect width="40" height="40" rx="12" fill="#074c48"/><path fill="#8df4bc" d="M9 26l7-13 4 7 5-7h6l-8 14h-5l-3-6-3 5z"/><circle cx="29" cy="25" r="2.5" fill="#fff"/></svg></span>`;

const view = document.querySelector('#view');
const topbar = document.querySelector('#topbar');
const dock = document.querySelector('#dock');
const capture = document.querySelector('#capture');
const status = document.querySelector('#toasts');
const saveWarning = document.querySelector('#save-warning');
const routes = new Map();
const actions = new Map();
const forms = new Map();
const stack = [{ name: 'today', params: {}, tab: 'today' }];
const tabs = new Set(['today', 'modules', 'notes']);
let toastTimer;
let paintId = 0;
let saveRevision = 0;

function t(es, en) { return translateUI(app.settings.language, es, en); }
function applySettings() {
  const theme = resolveTheme(app.settings, deviceTheme.matches);
  document.documentElement.dataset.theme = theme;
  document.documentElement.dataset.palette = app.settings.palette;
  document.documentElement.lang = app.settings.language;
  document.title = 'MOVEN';
  const surface = getComputedStyle(document.documentElement).getPropertyValue('--surface').trim();
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', surface);
  app.applyNativeAppearance?.(theme);
}

function nav(name, params = {}) {
  const destination = app.recordNavigation?.(name, params) ?? { name, params };
  return `data-route="${escape(destination.name)}" data-params="${escape(JSON.stringify(destination.params))}"`;
}
function go(name, params = {}, options = {}) {
  if (!routes.has(name)) return;
  refreshClock(false);
  const here = stack.at(-1);
  const next = { name, params, tab: tabs.has(name) ? name : name.startsWith('note-') || (name === 'record-detail' && params.collection === 'notes') ? 'notes' : 'modules' };
  if (options.tab || name === 'today' || name === 'modules') stack.splice(0, stack.length, next);
  else if (options.replace) {
    const previous = stack.at(-2);
    if (previous?.name === name && JSON.stringify(previous.params) === JSON.stringify(params)) stack.pop();
    else stack.splice(Math.max(1, stack.length - 1), stack.length > 1 ? 1 : 0, next);
  } else if (here.name !== name || JSON.stringify(here.params) !== JSON.stringify(params)) {
    stack.push(next);
  }
  if (capture.open) capture.close();
  render(true);
}
function back() {
  const dialog = document.querySelector('dialog[open]');
  if (app.recordImportBusy || app.dataResetInProgress || dialog?.dataset.busy === 'true') return;
  const destination = backDestination({ dialogOpen: !!dialog, depth: stack.length, native: Capacitor.isNativePlatform() });
  if (destination === 'dialog') return dialog.close();
  if (destination === 'previous') {
    stack.pop();
    render(true);
  } else if (destination === 'minimize') {
    NativeApp.minimizeApp().catch(() => toast(t('No se pudo minimizar MOVEN.', 'Could not minimize MOVEN.')));
  } else {
    go('modules', {}, { tab: true });
  }
}
function toast(message) {
  if (!message) return;
  message = t(message);
  window.clearTimeout(toastTimer);
  status.innerHTML = `<span class="toast">${icon('circle-check', 19)}<span>${escape(message)}</span></span>`;
  toastTimer = window.setTimeout(() => { status.replaceChildren(); }, 3200);
}
function showSaveWarning(message, retry = true) {
  saveWarning.hidden = false;
  saveWarning.innerHTML = `<span>${escape(message)}</span><button type="button" class="btn btn-secondary" data-action="${retry ? 'retry-save' : 'reload-data'}">${retry ? t('Reintentar', 'Retry') : t('Recargar', 'Reload')}</button>`;
}
async function save(message) {
  if (app.dataResetInProgress) return false;
  const revision = ++saveRevision;
  try {
    app.state.settings = normalizeSettings(app.state.settings);
    app.refreshNutritionSnapshots?.();
    await storage.save(app.state);
    applySettings();
    const nativeStatus = await app.syncNativeFeatures?.().catch(() => ({error:true}));
    if (revision === saveRevision) {
      saveWarning.hidden = true;
      toast(nativeStatus?.error ? t('Registro guardado. Revisa el estado de los avisos en Configuración.', 'Record saved. Check notification status in Settings.') : message);
    }
    return true;
  } catch {
    showSaveWarning(storage.canSave
      ? t('Tus últimos cambios no se han guardado. Mantén MOVEN abierta y vuelve a intentarlo.', 'Your latest changes were not saved. Keep MOVEN open and try again.')
      : t('No se pudieron cargar tus registros. Recarga para recuperarlos antes de guardar cambios.', 'Your records could not be loaded. Reload to recover them before saving.'), storage.canSave);
    return false;
  }
}
async function commitState(next, message) {
  if (app.dataResetInProgress) return false;
  try {
    const snapshot = structuredClone(next);
    app.refreshNutritionSnapshots?.(snapshot);
    const state = validateState(snapshot);
    await storage.save(state);
    app.state = state;
    applySettings();
    saveWarning.hidden = true;
    render();
    const nativeStatus = await app.syncNativeFeatures?.().catch(() => ({error:true}));
    toast(nativeStatus?.error ? t('Cambio guardado. Revisa el estado de los avisos en Configuración.', 'Change saved. Check notification status in Settings.') : message);
    return true;
  } catch {
    toast(t('No se pudo guardar el cambio. Tus registros actuales se conservan.', 'The change could not be saved. Your current records have been kept.'));
    return false;
  }
}
function date(iso, variant = 'short') {
  if (!iso) return '';
  const value = localDate(iso.slice(0, 10));
  if (Number.isNaN(value.valueOf())) return '';
  const options = {
    long: { day: 'numeric', month: 'long', year: 'numeric' },
    full: { weekday: 'long', day: 'numeric', month: 'long' },
    month: { month: 'long', year: 'numeric' },
    weekday: { weekday: 'short' },
    day: { day: 'numeric' },
    short: { day: 'numeric', month: 'short' },
  };
  return new Intl.DateTimeFormat(app.locale, options[variant] ?? options.short).format(value);
}
function shift(iso, count) {
  const day = localDate(iso);
  day.setDate(day.getDate() + count);
  return dayISO(day);
}
function page({ title, subtitle, eyebrow, actions: pageActions, body, back: showBack }) {
  const presentation=app.modulePresentation?.(stack.at(-1).name,stack.at(-1).params)??{actions:'',summary:'',classes:''};
  pageActions=(pageActions??'')+presentation.actions;
  if (Object.hasOwn(CATCH_UP_MODULES, stack.at(-1).name)) pageActions = (pageActions ?? '') + `<button type="button" class="catch-access" data-action="catch-up" data-module="${stack.at(-1).name}">${icon('history',17)} ${t('Ponerme al día','Catch up')}</button>`;
  const isRoot = tabs.has(stack.at(-1).name) && stack.length === 1;
  if (!isRoot || showBack) {
    topbar.innerHTML = `<button type="button" class="icon-btn back-button" data-action="back" aria-label="${t('Volver', 'Back')}">${icon('arrow-left', 22)}</button><span class="bar-title">MOVEN</span><button class="icon-btn settings-topbar" type="button" ${nav('settings')} aria-label="${t('Configuración', 'Settings')}">${icon('settings', 21)}</button>`;
  }
  return `<div class="page ${presentation.classes}"><header class="page-heading">
    <div>${eyebrow ? `<p class="eyebrow">${escape(eyebrow)}</p>` : ''}<h1>${escape(title)}</h1>
      ${subtitle ? `<p class="page-subtitle">${escape(subtitle)}</p>` : ''}</div>${pageActions ? `<div class="page-actions">${pageActions}</div>` : ''}
    </header>${presentation.summary}${app.recordToolbar?.(stack.at(-1)) ?? ''}${body}${app.recordFooter?.(stack.at(-1)) ?? ''}</div>`;
}
function heading(title, detail = '', action = '') {
  return `<header class="section-heading"><div><h2>${escape(title)}</h2>${detail ? `<p>${escape(detail)}</p>` : ''}</div>${action}</header>`;
}
function empty(name, title, subtitle, action = '') {
  return `<div class="card empty"><span class="leading mint">${icon(name, 22)}</span><h3>${escape(title)}</h3>${subtitle ? `<p>${escape(subtitle)}</p>` : ''}${action}</div>`;
}
const app = {
  register: (name, fn) => routes.set(name, fn),
  action: (name, fn) => actions.set(name, fn),
  form: (name, fn) => forms.set(name, fn),
  show: render, render, go, back, nav, page, heading, empty, save, toast, date, shift, icon, t, commitState, normalizeSettings,
  get settings() { return app.state.settings ?? defaultSettings(); },
  get locale() { return app.settings.language === 'en' ? 'en-US' : 'es-EC'; },
  isNative: Capacitor.isNativePlatform(), demoMode,
  periodLabel: day => periodLabel(day, app.settings, app.locale),
  esc: escape, currency: (cents, currency = app.settings.currency) => new Intl.NumberFormat(app.locale, { style: 'currency', currency }).format((cents || 0) / 100),
  id: () => globalThis.crypto?.randomUUID?.() ?? `item-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
  ...localClock(), state: {},
};

const seed = demoMode ? { ...seedMoneyNotes(app), ...seedGymNutrition(app.today), ...seedDayModules(app.today), ...seedPlanning(app.today), settings: defaultSettings() } : emptyState();
try { app.state = await storage.load(seed); }
catch {
  app.state = emptyState();
  showSaveWarning('No se pudieron cargar tus registros. Recarga para recuperarlos antes de guardar cambios.', false);
}
registerMoneyNotes(app);
registerGymNutrition(app);
registerDayModules(app);
registerPlanning(app);
registerProgress(app);
registerHomeActions(app);
registerSettings(app);
registerTour(app);
applySettings();

app.backupBeforeImport = async state => {
  await Preferences.set({ key: importBackupKey, value: JSON.stringify({ version: DATA_VERSION, state }) });
  return true;
};
app.hasImportBackup = async () => !!(await Preferences.get({ key: importBackupKey })).value;
app.restoreImportBackup = async () => {
  const { value } = await Preferences.get({ key: importBackupKey });
  if (!value) return false;
  const envelope = JSON.parse(value);
  if (envelope.version !== DATA_VERSION) return false;
  return commitState(validateState(envelope.state), t('Copia anterior restaurada', 'Previous backup restored'));
};
registerDataTransfer(app);
registerCatchUp(app);
registerRecordImportUI(app);
registerRecordActions(app);
registerModulePreferences(app);

const dataReset = createDataReset({
  storage, preferences: Preferences, backupKey: importBackupKey,
  makeState: () => validateState(emptyState()),
  clearNotifications: () => app.clearNativeNotifications?.() ?? Promise.resolve(true),
  clearExportCache: () => app.clearExportCache?.() ?? Promise.resolve(),
  setBusy: value => { app.dataResetInProgress = value; },
  resync: () => app.syncNativeFeatures?.(),
});
app.resetAllData = async () => {
  saveRevision += 1;
  const result = await dataReset.execute();
  if (result.ok) {
    app.state = result.state;
    app.progressTab = undefined;
    if (capture.open) capture.close();
    stack.splice(0, stack.length, { name: 'today', params: {}, tab: 'today' });
    applySettings();
    saveWarning.hidden = true;
  } else if (!result.backupRestored) {
    app.toast(t('Tus registros se conservan, pero no se pudo recuperar la copia para deshacer la importación.', 'Your records were kept, but the import undo backup could not be restored.'));
  }
  await dataReset.finish();
  if (result.ok) window.setTimeout(() => window.location.reload(), 0);
  return result.ok;
};
deviceTheme.addEventListener('change', applySettings);

const moduleMeta = [
  { route: 'money', label: 'Dinero', copy: 'Balance y presupuestos', icon: 'wallet', color: 'mint' },
  { route: 'gym', label: 'Gym', copy: 'Rutinas y sesiones', icon: 'dumbbell', color: 'amber' },
  { route: 'nutrition', label: 'Nutrición', copy: 'Diario y recetas', icon: 'utensils', color: 'orange' },
  { route: 'habits', label: 'Hábitos', copy: 'Seguimiento diario', icon: 'habit', color: 'blue' },
  { route: 'notes', label: 'Notas', copy: 'Ideas y apuntes', icon: 'notebook', color: 'lavender' },
  { route: 'reminders', label: 'Recordatorios', copy: 'Pendientes y alertas', icon: 'bell', color: 'rose' },
  { route: 'medication', label: 'Medicación', copy: 'Horarios e historial', icon: 'pill', color: 'aqua' },
  { route: 'calendar', label: 'Calendario', copy: 'Fechas y eventos', icon: 'calendar', color: 'indigo' },
  { route: 'fit', label: 'Vida Fit', copy: 'Sugerencias según tu actividad', icon: 'pulse', color: 'lime' },
  { route: 'settings', label: 'Configuración', copy: 'Apariencia, datos y avisos', icon: 'settings', color: 'mint' },
];
const captureMeta = [
  ['movement-new', 'Registrar movimiento', 'wallet', 'mint'],
  ['session-new', 'Iniciar sesión de gym', 'dumbbell', 'amber'],
  ['meal-quick', 'Registrar comida', 'utensils', 'orange'],
  ['reminder-new', 'Crear recordatorio', 'bell', 'rose'],
  ['event-new', 'Agregar evento', 'calendar', 'indigo'],
  ['medication-new', 'Agregar medicación', 'pill', 'aqua'],
  ['note-new', 'Escribir nota', 'notebook', 'lavender'],
];

function today() { return renderHome(app); }
function fit() { return renderFitPage(app); }
function modules() {
  return page({
    title: t('Módulos', 'Modules'),
    subtitle: t('Encuentra tus registros y planifica tu día.', 'Find your records and plan your day.'),
    body: `<div class="module-grid">${moduleMeta.map(item => `<button type="button" class="card module-card" ${nav(item.route)}>
      <span class="leading ${item.color}">${icon(item.icon, 21)}</span>
      <span class="module-label"><strong>${t(item.label)}</strong><small>${t(item.copy)}</small></span>${icon('chevron-right', 15)}
    </button>`).join('')}</div>`,
  });
}
function tabBar(active) {
  const names = [['today', 'Hoy', 'home'], ['modules', 'Módulos', 'grid'], ['notes', 'Notas', 'notebook']];
  return `<nav class="tab-bar" aria-label="${t('Navegación principal')}">${names.map(([name, label, glyph]) => `
    <button type="button" class="tab ${name === active ? 'active' : ''}" ${nav(name)} data-tab ${name === active ? 'aria-current="page"' : ''}>
      <span class="tab-indicator">${icon(glyph, 20)}</span><span>${t(label)}</span>
    </button>`).join('')}</nav>
    <button type="button" class="fab" data-action="capture" aria-haspopup="dialog" aria-label="${t('Añadir')}">${icon('plus', 28)}</button>`;
}
function render(reset = false) {
  const here = stack.at(-1);
  paintId += 1;
  topbar.innerHTML = `${mark}<span class="bar-title">MOVEN${demoMode ? ' · Demo' : ''}</span><button class="icon-btn settings-topbar" type="button" ${nav('settings')} aria-label="${t('Configuración')}">${icon('settings',21)}</button><button class="topbar-date" type="button" ${nav('calendar')} aria-label="${t('Abrir calendario')}">${icon('calendar', 16)} <time datetime="${app.today}">${date(app.today)}</time></button>`;
  document.querySelector('.skip-link').textContent = t('Saltar al contenido');
  view.innerHTML = routes.get(here.name)(here.params, here);
  dock.innerHTML = tabBar(here.tab);
  if (reset) {
    window.scrollTo(0, 0);
    view.focus({ preventScroll: true });
  }
}

app.register('today', today);
app.register('modules', modules);
app.register('fit', fit);
app.action('back', back);
app.action('retry-save', () => save('Cambios guardados'));
app.action('reload-data', () => window.location.reload());
app.openCapture = () => {
  capture.innerHTML = `<div class="sheet-grip"></div><div class="sheet-heading">
    <h2 id="capture-title">${t('Añadir')}</h2><button type="button" class="icon-btn" data-action="close-capture" aria-label="${t('Cerrar')}">${icon('x', 22)}</button></div>
    <div class="sheet-options">${captureMeta.map(([route, title, glyph, tint]) => `<button type="button" class="sheet-option" ${nav(route)}><span class="leading ${tint}">${icon(glyph, 20)}</span><span>${t(title)}</span>${icon('chevron-right', 17)}</button>`).join('')}</div>`;
  capture.showModal();
};
app.action('capture', app.openCapture);
app.action('close-capture', () => capture.close());
capture.addEventListener('click', event => {
  if (event.target === capture) {
    const rect = capture.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) capture.close();
  }
});
document.addEventListener('click', event => {
  const button = event.target.closest('[data-action], [data-route]');
  if (!button || button.disabled) return;
  if (app.recordImportBusy || app.dataResetInProgress) { event.preventDefault(); return; }
  if (button.dataset.route) {
    event.preventDefault();
    go(button.dataset.route, JSON.parse(button.dataset.params ?? '{}'), { tab: button.hasAttribute('data-tab') });
    return;
  }
  const action = actions.get(button.dataset.action);
  if (!action) return;
  event.preventDefault();
  refreshClock(false);
  const beforePaint = paintId;
  const buttonLabel = button.getAttribute('aria-label');
  action(button.dataset, button, event);
  if (paintId !== beforePaint && document.activeElement === document.body && buttonLabel) {
    const target = [...document.querySelectorAll('button[aria-label]')]
      .find(candidate => candidate.getAttribute('aria-label') === buttonLabel);
    (target ?? view).focus({ preventScroll: true });
  }
});
document.addEventListener('submit', event => {
  const form = event.target;
  const handler = forms.get(form.dataset.form);
  if (!handler) return;
  event.preventDefault();
  if (app.recordImportBusy || app.dataResetInProgress) return;
  refreshClock(false);
  handler(new FormData(form, event.submitter), form, event);
});

function refreshClock(repaint = true) {
  const clock = localClock();
  const changed = clock.now !== app.now;
  Object.assign(app, clock);
  if (changed && repaint && !view.querySelector('form') && !document.querySelector('dialog[open]') &&
      !document.activeElement?.matches('input, textarea, select')) render();
}

window.setInterval(() => refreshClock(), 30_000);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') refreshClock();
});
if (Capacitor.isNativePlatform()) {
  NativeApp.addListener('backButton', back);
  NativeApp.addListener('appStateChange', ({ isActive }) => { if (isActive) refreshClock(); });
}
registerNativeFeatures(app);
applySettings();
render();
void finishSplash().then(() => {
  if (storage.canSave && stack.at(-1).name === 'today' && !document.querySelector('dialog[open]')) app.maybeStartTour();
});
// Persist idempotent migrations before the native widget reads Preferences.
if (storage.canSave) {
  void storage.save(app.state).then(() => app.syncNativeFeatures()).catch(() => {
    showSaveWarning(t('No se pudieron guardar las actualizaciones de tus registros. Vuelve a intentarlo.', 'Could not save updates to your records. Please try again.'));
  });
}
