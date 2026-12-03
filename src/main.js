import { registerMoneyNotes, seedMoneyNotes } from './money-notes.js';
import { registerGymNutrition, seedGymNutrition } from './gym-nutrition.js';
import { registerDayModules, seedDayModules, reminderStatus } from './day-modules.js';
import { registerPlanning, seedPlanning } from './planning.js';
import { Capacitor } from '@capacitor/core';
import { Preferences } from '@capacitor/preferences';
import { App as NativeApp } from '@capacitor/app';
import { localClock, emptyState, createPersistence, backDestination } from './runtime.js';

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
};
const iconAliases = {
  close: 'x', menu: 'grid', note: 'notebook', notes: 'notebook', 'file-text': 'notebook', 'notebook-pen': 'notebook',
  'check-circle': 'circle-check', 'list-checks': 'habit', 'check-square': 'habit', clipboard: 'habit',
  money: 'wallet', 'bell-ring': 'bell', 'circle-alert': 'clock', 'calendar-days': 'calendar', flame: 'target',
  'utensils-crossed': 'utensils', 'shopping-bag': 'food',
  'pen-line': 'edit', 'trash-2': 'trash', dot: 'target', repeat: 'history', minus: 'x',
};

const demoMode = new URLSearchParams(window.location.search).get('demo') === '1';
const storage = createPersistence(Preferences, demoMode ? 'moven-demo-v1' : 'moven-personal-v1');
const localDate = iso => new Date(iso + 'T12:00:00');
const dayISO = day => [day.getFullYear(), String(day.getMonth() + 1).padStart(2, '0'), String(day.getDate()).padStart(2, '0')].join('-');
const dayLabel = new Intl.DateTimeFormat('es-EC', { weekday: 'long', day: 'numeric', month: 'long' });
const cashLabel = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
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

function nav(name, params = {}) {
  return `data-route="${escape(name)}" data-params="${escape(JSON.stringify(params))}"`;
}
function go(name, params = {}, options = {}) {
  if (!routes.has(name)) return;
  refreshClock(false);
  const here = stack.at(-1);
  const next = { name, params, tab: tabs.has(name) ? name : name.startsWith('note-') ? 'notes' : 'modules' };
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
  const destination = backDestination({ dialogOpen: !!dialog, depth: stack.length, native: Capacitor.isNativePlatform() });
  if (destination === 'dialog') return dialog.close();
  if (destination === 'previous') {
    stack.pop();
    render(true);
  } else if (destination === 'minimize') {
    NativeApp.minimizeApp().catch(() => toast('No se pudo minimizar MOVEN.'));
  } else {
    go('modules', {}, { tab: true });
  }
}
function toast(message) {
  if (!message) return;
  window.clearTimeout(toastTimer);
  status.innerHTML = `<span class="toast">${icon('circle-check', 19)}<span>${escape(message)}</span></span>`;
  toastTimer = window.setTimeout(() => { status.replaceChildren(); }, 3200);
}
function showSaveWarning(message, retry = true) {
  saveWarning.hidden = false;
  saveWarning.innerHTML = `<span>${escape(message)}</span><button type="button" class="btn btn-secondary" data-action="${retry ? 'retry-save' : 'reload-data'}">${retry ? 'Reintentar' : 'Recargar'}</button>`;
}
async function save(message) {
  try {
    await storage.save(app.state);
    saveWarning.hidden = true;
    toast(message);
  } catch {
    showSaveWarning(storage.canSave
      ? 'Tus últimos cambios no se han guardado. Mantén MOVEN abierta y vuelve a intentarlo.'
      : 'No se pudieron cargar tus registros. Recarga para recuperarlos antes de guardar cambios.', storage.canSave);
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
  return new Intl.DateTimeFormat('es-EC', options[variant] ?? options.short).format(value);
}
function shift(iso, count) {
  const day = localDate(iso);
  day.setDate(day.getDate() + count);
  return dayISO(day);
}
function page({ title, subtitle, eyebrow, actions: pageActions, body, back: showBack }) {
  const isRoot = tabs.has(stack.at(-1).name) && stack.length === 1;
  if (!isRoot || showBack) {
    topbar.innerHTML = `<button type="button" class="icon-btn back-button" data-action="back" aria-label="Volver">${icon('arrow-left', 22)}</button><span class="bar-title">MOVEN</span>`;
  }
  return `<div class="page"><header class="page-heading">
    <div>${eyebrow ? `<p class="eyebrow">${escape(eyebrow)}</p>` : ''}<h1>${escape(title)}</h1>
      ${subtitle ? `<p class="page-subtitle">${escape(subtitle)}</p>` : ''}</div>${pageActions ? `<div class="page-actions">${pageActions}</div>` : ''}
    </header>${body}</div>`;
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
  show: render, render, go, back, nav, page, heading, empty, save, toast, date, shift, icon,
  esc: escape, currency: cents => cashLabel.format((cents || 0) / 100),
  id: () => globalThis.crypto?.randomUUID?.() ?? `item-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
  ...localClock(), state: {},
};

const seed = demoMode ? { ...seedMoneyNotes(app), ...seedGymNutrition(app.today), ...seedDayModules(app.today), ...seedPlanning(app.today) } : emptyState();
try { app.state = await storage.load(seed); }
catch {
  app.state = emptyState();
  showSaveWarning('No se pudieron cargar tus registros. Recarga para recuperarlos antes de guardar cambios.', false);
}
registerMoneyNotes(app);
registerGymNutrition(app);
registerDayModules(app);
registerPlanning(app);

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

function attentionRow({ title, detail, tint, glyph, route, params, action, id, actionLabel, alert }) {
  return `<div class="attention-row">
    <button type="button" class="attention-open" ${nav(route, params)}>
      <span class="leading ${tint}">${icon(glyph, 20)}</span>
      <span class="row-copy"><span class="row-title">${escape(title)}</span><span class="row-meta${alert ? ' urgent' : ''}">${escape(detail)}</span></span>
    </button>
    <button type="button" class="task-check" data-action="${action}" data-id="${escape(id)}" aria-label="${escape(actionLabel)}">${icon('check', 16)}</button>
  </div>`;
}
function summaryCard({ category, item, glyph, tint, route, params }) {
  return `<button type="button" class="card glance-card" ${nav(route, params)}>
    <span class="glance-top"><span class="leading ${tint}">${icon(glyph, 19)}</span>${icon('arrow-up-right', 17)}</span>
    <span class="glance-category">${escape(category)}</span>
    <span class="glance-title">${escape(item.title)}</span>
    <span class="glance-detail">${escape(item.detail)}</span>
  </button>`;
}
function medicationAttention(dose) {
  const timing = dose.time <= app.now.slice(11, 16) ? 'Toma pendiente' : 'Próxima toma';
  return `<div class="attention-row medication-attention">
    <button type="button" class="attention-open" ${nav('medication')}>
      <span class="leading aqua">${icon('pill', 19)}</span>
      <span class="row-copy"><span class="row-title">${escape(dose.name)}</span><span class="row-meta">${escape([timing, dose.time, dose.dose].filter(Boolean).join(' · '))}</span></span>
    </button>
    <button type="button" class="btn btn-secondary dose-confirm" data-action="medication-status" data-id="${escape(dose.id)}" data-time="${escape(dose.time)}" data-day="${escape(dose.date)}" data-status="taken" aria-label="${escape(`Confirmar toma: ${dose.name} a las ${dose.time}`)}">Confirmar toma</button>
  </div>`;
}
function fitRecommendation(mode) {
  const recommendation = app.gymRecommendation();
  if (!recommendation) return '';
  const weight = new Intl.NumberFormat('es-EC', { maximumFractionDigits: 2 }).format(recommendation.kg);
  return `<article class="card fit-card">
    <div class="fit-card-top">
      <span class="leading lime">${icon('pulse', 21)}</span>
      <div class="row-copy"><strong>${escape(recommendation.title)}</strong><span class="row-meta">Hoy · ${escape(recommendation.time)}</span></div>
    </div>
    <p>En tu última sesión registraste <strong>${escape(weight)} kg</strong> en ${escape(recommendation.exercise)}.</p>
    <button type="button" class="btn ${mode === 'page' ? 'btn-primary' : 'btn-secondary'}" ${nav('session-new', { id: recommendation.id })}>${icon('dumbbell', 17)} Abrir sesión</button>
  </article>`;
}
function fit() {
  return page({
    title: 'Vida Fit',
    subtitle: 'Sugerencias basadas en tus rutinas y sesiones registradas.',
    body: fitRecommendation('page') || empty('pulse', 'Aún no hay sugerencias para hoy', 'Cuando tengas una rutina programada y un peso anterior registrado, podrás consultarlo aquí.', `<button type="button" class="btn btn-secondary" ${nav('gym')}>Ver rutinas</button>`),
  });
}
function agendaToday(events) {
  if (!events.length) return '';
  return `<section class="today-section" aria-label="Agenda de hoy">
    ${heading('Agenda de hoy', '', `<button type="button" class="section-link" ${nav('calendar')}>Ver calendario ${icon('chevron-right', 14)}</button>`)}
    <div class="list-card">${events.map(event => `<button type="button" class="list-row" ${nav(event.route, event.params)}>
      <span class="leading indigo">${icon('calendar', 20)}</span><span class="row-copy"><span class="row-title">${escape(event.title)}</span><span class="row-meta">${escape([event.time || 'Todo el día', event.detail].filter(Boolean).join(' · '))}</span></span>${icon('chevron-right', 16)}
    </button>`).join('')}</div>
  </section>`;
}
function today() {
  const habits = app.state.habits.filter(habit => !habit.history.includes(app.today));
  const upcoming = app.state.reminders.filter(reminder => reminderStatus(reminder, app.now) !== 'completed')
    .sort((a, b) => `${a.date}T${a.time}`.localeCompare(`${b.date}T${b.time}`));
  const doses = app.pendingMedicationDoses();
  const events = app.calendarEntries(app.today).filter(entry => entry.kind === 'event');
  const attention = upcoming.length + habits.length + doses.length;
  const totals = app.moneyTotals();
  const routine = app.nextRoutine();
  const meal = app.nextMeal();
  const reminderCards = upcoming.map(item => {
    const overdue = reminderStatus(item, app.now) === 'overdue';
    const timing = item.date === app.today ? `Hoy, ${item.time}` : `${date(item.date)}, ${item.time}`;
    return attentionRow({
      title: item.title, detail: overdue ? `Vencido · ${timing}` : `Recordatorio · ${timing}`,
      tint: 'rose', glyph: 'bell', route: 'reminder-edit', params: { id: item.id },
      action: 'complete-reminder', id: item.id, actionLabel: `Completar recordatorio: ${item.title}`, alert: overdue,
    });
  });
  const habitCards = habits.map(item => attentionRow({
    title: item.title, detail: 'Hábito diario', tint: 'blue', glyph: 'habit', route: 'habits',
    action: 'toggle-habit', id: item.id, actionLabel: `Marcar hábito: ${item.title}`,
  }));
  const doneHabits = app.state.habits.filter(habit => habit.history.includes(app.today));
  const fitCard = fitRecommendation('today');
  return `<div class="page today-page">
    <header class="today-heading">
      <p class="eyebrow today-date">${escape(dayLabel.format(localDate(app.today)))}</p>
      <div class="today-title"><h1>Hoy</h1><span class="attention-pill"><span></span>${attention ? `${attention} ${attention === 1 ? 'pendiente' : 'pendientes'}` : 'Al día'}</span></div>
    </header>
    <section class="today-section" aria-label="Por atender">
      ${heading('Por atender', '', `<button type="button" class="section-link" ${nav('habits')}>Ver hábitos ${icon('chevron-right', 14)}</button>`)}
      ${attention ? `<div class="card attention-list">${doses.map(medicationAttention).join('')}${reminderCards[0] ?? ''}${habitCards.join('')}${reminderCards.slice(1).join('')}</div>` : app.state.habits.length || app.state.reminders.length || app.state.medication.length ? empty('circle-check', 'Estás al día', 'Tus pendientes de hoy están completos.') : empty('sparkle', 'Empieza a organizar tu día', 'Agrega tu primer registro con el botón + o explora los módulos.', `<button class="btn btn-secondary" type="button" ${nav('modules')}>Explorar módulos</button>`)}
    </section>
    <section class="today-section overview" aria-label="Tu panorama">
      ${heading('Tu panorama')}
      <button type="button" class="balance-card" ${nav('money')} aria-label="Ver Dinero. Balance del mes: ${escape(app.currency(totals.balance))}">
        <span class="balance-top"><span class="balance-label">${icon('wallet', 17)} Dinero</span><span class="balance-open">${icon('arrow-up-right', 19)}</span></span>
        <span class="balance-value">${app.currency(totals.balance)}</span><span class="balance-caption">Balance del mes <span>·</span> USD</span>
      </button>
      <div class="glance-grid">
        ${summaryCard({ category: 'Próxima rutina', item: routine ?? { title: 'Gym', detail: 'Ver rutinas' }, glyph: 'dumbbell', tint: 'amber', route: routine ? 'session-new' : 'gym', params: routine ? { id: routine.id } : {} })}
        ${summaryCard({ category: 'Siguiente comida', item: meal ?? { title: 'Nutrición', detail: 'Ver diario' }, glyph: 'utensils', tint: 'orange', route: meal ? 'meal-edit' : 'nutrition', params: meal ? { id: meal.id } : {} })}
      </div>
    </section>
    ${agendaToday(events)}
    ${fitCard ? `<section class="today-section" aria-label="Vida Fit">${heading('Vida Fit')}${fitCard}</section>` : ''}
    ${doneHabits.length ? `<section class="today-section completed-habits">${heading('Hábitos completados')}
      <div class="card attention-list">${doneHabits.map(item => `<div class="attention-row">
        <button type="button" class="attention-open" ${nav('habits')}><span class="leading mint">${icon('habit', 20)}</span><span class="row-copy"><span class="row-title">${escape(item.title)}</span><span class="row-meta">Completado hoy</span></span></button>
        <button type="button" class="task-check checked" data-action="toggle-habit" data-id="${escape(item.id)}" aria-label="${escape(`Desmarcar hábito: ${item.title}`)}">${icon('check', 16)}</button>
      </div>`).join('')}</div>
    </section>` : ''}
  </div>`;
}
function modules() {
  return page({
    title: 'Módulos',
    subtitle: 'Encuentra tus registros y planifica tu día.',
    body: `<div class="module-grid">${moduleMeta.map(item => `<button type="button" class="card module-card" ${nav(item.route)}>
      <span class="leading ${item.color}">${icon(item.icon, 21)}</span>
      <span class="module-label"><strong>${item.label}</strong><small>${item.copy}</small></span>${icon('chevron-right', 15)}
    </button>`).join('')}</div>`,
  });
}
function tabBar(active) {
  const names = [['today', 'Hoy', 'home'], ['modules', 'Módulos', 'grid'], ['notes', 'Notas', 'notebook']];
  return `<nav class="tab-bar" aria-label="Navegación principal">${names.map(([name, label, glyph]) => `
    <button type="button" class="tab ${name === active ? 'active' : ''}" ${nav(name)} data-tab ${name === active ? 'aria-current="page"' : ''}>
      <span class="tab-indicator">${icon(glyph, 20)}</span><span>${label}</span>
    </button>`).join('')}</nav>
    <button type="button" class="fab" data-action="capture" aria-haspopup="dialog" aria-label="Añadir">${icon('plus', 28)}</button>`;
}
function render(reset = false) {
  const here = stack.at(-1);
  paintId += 1;
  topbar.innerHTML = `${mark}<span class="bar-title">MOVEN${demoMode ? ' · Demo' : ''}</span><button class="topbar-date" type="button" ${nav('calendar')} aria-label="Abrir calendario">${icon('calendar', 16)} <time datetime="${app.today}">${date(app.today)}</time></button>`;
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
app.action('capture', () => {
  capture.innerHTML = `<div class="sheet-grip"></div><div class="sheet-heading">
    <h2 id="capture-title">Añadir</h2><button type="button" class="icon-btn" data-action="close-capture" aria-label="Cerrar">${icon('x', 22)}</button></div>
    <div class="sheet-options">${captureMeta.map(([route, title, glyph, tint]) => `<button type="button" class="sheet-option" ${nav(route)}><span class="leading ${tint}">${icon(glyph, 20)}</span><span>${title}</span>${icon('chevron-right', 17)}</button>`).join('')}</div>`;
  capture.showModal();
});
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
render();
