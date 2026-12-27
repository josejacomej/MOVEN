import { SUPPORTED_CURRENCIES } from './finance-settings.js';
import { EXERCISE_CATALOG } from './exercise-catalog.js';
import { EXERCISE_PATTERNS } from './exercise-visuals.js';
import { medicationTypes } from './medication-types.js';
import { validateMedicationTiming, medicationOccurrencesForDay, medicationIntervalHours } from './medication-schedule.js';
import { missingCreditDetails } from './finance-ledger.js';
import { MODULE_VIEW_MODULES } from './preferences.js';

export const BACKUP_SCHEMA_VERSION = 2;
export const MAX_IMPORT_BYTES = 10 * 1024 * 1024;
const MAX_RECORDS = 20000;
const MAX_TOTAL_RECORDS = 100000;
const LEGACY_COLLECTIONS = ['movements', 'budgets', 'notes', 'routines', 'sessions', 'meals', 'mealTemplates', 'reminders', 'habits', 'medication', 'calendarEvents'];
const NEW_COLLECTIONS = ['accounts', 'moneyCategories', 'balanceAdjustments', 'moneyTransfers', 'customExercises'];
const COLLECTIONS = [...LEGACY_COLLECTIONS, ...NEW_COLLECTIONS];
const LABELS = {
  movements: ['Movimientos', 'Transactions'], budgets: ['Presupuestos', 'Budgets'], notes: ['Notas', 'Notes'],
  routines: ['Rutinas', 'Routines'], sessions: ['Entrenamientos', 'Workouts'], meals: ['Comidas', 'Meals'],
  mealTemplates: ['Recetas', 'Recipes'], reminders: ['Recordatorios', 'Reminders'], habits: ['Hábitos', 'Habits'],
  medication: ['Medicación', 'Medication'], calendarEvents: ['Eventos', 'Events'], medicationLog: ['Historial de tomas', 'Dose history'],
  accounts: ['Cuentas', 'Accounts'], moneyCategories: ['Categorías de dinero', 'Money categories'], balanceAdjustments: ['Ajustes de saldo', 'Balance adjustments'],
  moneyTransfers: ['Transferencias', 'Transfers'], customExercises: ['Ejercicios personales', 'Custom exercises'], nutritionProfile: ['Perfil de nutrición', 'Nutrition profile'],
};
const ERRORS = {
  size: ['El archivo supera el límite de 10 MB.', 'The file exceeds the 10 MB limit.'],
  json: ['No se pudo leer el JSON del respaldo.', 'The backup JSON could not be read.'],
  format: ['Selecciona un respaldo JSON o Markdown exportado por MOVEN.', 'Select a JSON or Markdown backup exported by MOVEN.'],
  version: ['Esta versión de respaldo no es compatible.', 'This backup version is not supported.'],
  structure: ['El respaldo tiene una estructura incompleta o no válida.', 'The backup has an incomplete or invalid structure.'],
  value: ['El respaldo contiene un valor no válido.', 'The backup contains an invalid value.'],
  id: ['Hay un identificador vacío, no válido o duplicado.', 'An identifier is empty, invalid, or duplicated.'],
  date: ['Hay una fecha u hora no válida.', 'A date or time is invalid.'],
  reference: ['Hay una referencia sin su registro u horario. Prueba Reemplazar si el registro actual es distinto.', 'A reference has no matching record or schedule. Try Replace if the current record differs.'],
  count: ['El respaldo contiene demasiados registros.', 'The backup contains too many records.'],
  mode: ['Selecciona Combinar o Reemplazar.', 'Select Merge or Replace.'],
};

export class BackupError extends Error {
  constructor(code, path = '') {
    super(`${ERRORS[code]?.[0] ?? ERRORS.value[0]}${path ? ` (${path})` : ''}`);
    this.name = 'BackupError';
    this.code = code;
    this.path = path;
  }
}
const fail = (code, path) => { throw new BackupError(code, path); };
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value) && (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null);
const clone = value => JSON.parse(JSON.stringify(value));
const size = text => new TextEncoder().encode(text).byteLength;
const equal = (a, b) => canonical(a) === canonical(b);
function canonical(value) {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (object(value)) return `{${Object.keys(value).sort().map(key => `${JSON.stringify(key)}:${canonical(value[key])}`).join(',')}}`;
  return JSON.stringify(value);
}

// Validate JSON values before cloning so functions, non-finite numbers, class
// instances and cycles can never be silently discarded during an export.
function jsonValue(value, path = 'state', depth = 0, seen = new Set(), budget = { nodes: 0 }) {
  if (++budget.nodes > 400000 || depth > 40) fail('count', path);
  if (value === null || typeof value === 'boolean') return;
  if (typeof value === 'number') { if (!Number.isFinite(value)) fail('value', path); return; }
  if (typeof value === 'string') { if (value.length > MAX_IMPORT_BYTES) fail('size', path); return; }
  if ((!object(value) && !Array.isArray(value)) || seen.has(value)) fail('structure', path);
  if (Object.getOwnPropertySymbols(value).length) fail('structure', path);
  seen.add(value);
  const entries = Object.entries(Object.getOwnPropertyDescriptors(value));
  if (entries.length > MAX_TOTAL_RECORDS) fail('count', path);
  for (const [key, descriptor] of entries) {
    if (Array.isArray(value) && key === 'length') continue;
    if (!('value' in descriptor) || !descriptor.enumerable) fail('structure', `${path}.${key}`);
    jsonValue(descriptor.value, `${path}.${key}`, depth + 1, seen, budget);
  }
  // Sparse arrays stringify to null and would lose their original meaning.
  if (Array.isArray(value) && (Object.keys(value).length !== value.length || Object.keys(value).some((key, i) => key !== String(i)))) fail('structure', path);
  seen.delete(value);
}
function text(value, path, required = false) {
  if (typeof value !== 'string' || (required && !value.trim())) fail('value', path);
}
function number(value, path, integer = false, minimum = 0, maximum = Number.MAX_SAFE_INTEGER) {
  if (typeof value !== 'number' || !Number.isFinite(value) || (integer && !Number.isSafeInteger(value)) || value < minimum || value > maximum) fail('value', path);
}
function boolean(value, path) { if (typeof value !== 'boolean') fail('value', path); }
function array(value, path, minimum = 0) {
  if (!Array.isArray(value) || value.length < minimum) fail('structure', path);
  if (value.length > MAX_RECORDS) fail('count', path);
}
function id(value, path) {
  if (typeof value !== 'string' || !value.trim() || value.length > 256 || /[\u0000-\u001f\u007f|]/.test(value)) fail('id', path);
}
function day(value, path, optional = false) {
  if (optional && value === '') return;
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(Date.parse(`${value}T00:00:00Z`)) || new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) !== value) fail('date', path);
}
function time(value, path, optional = false) {
  if (optional && value === '') return;
  if (typeof value !== 'string' || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value)) fail('date', path);
}
function timestamp(value, path) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/.test(value) || !Number.isFinite(Date.parse(value))) fail('date', path);
  day(value.slice(0, 10), path);
  time(value.slice(11, 16), path);
  if (Number(value.slice(17, 19)) > 59) fail('date', path);
}
function choice(value, options, path) { if (!options.includes(value)) fail('value', path); }
function nutrients(value, path) {
  if (!object(value)) fail('structure', path);
  for (const [key, amount] of Object.entries(value)) number(amount, `${path}.${key}`);
}
function foods(record, path) {
  text(record.title, `${path}.title`, true);
  array(record.foods, `${path}.foods`, 1);
  record.foods.forEach((food, i) => {
    if (!object(food)) fail('structure', `${path}.foods.${i}`);
    text(food.name, `${path}.foods.${i}.name`, true);
    text(food.portion, `${path}.foods.${i}.portion`, true);
    if (Object.hasOwn(food, 'foodId')) {
      id(food.foodId, `${path}.foods.${i}.foodId`);
      number(food.grams, `${path}.foods.${i}.grams`, false, Number.MIN_VALUE);
    } else if (Object.hasOwn(food, 'grams')) number(food.grams, `${path}.foods.${i}.grams`, false, Number.MIN_VALUE);
    if (Object.hasOwn(food, 'estimatedNutrients')) nutrients(food.estimatedNutrients, `${path}.foods.${i}.estimatedNutrients`);
  });
  nutrients(record.nutrients, `${path}.nutrients`);
  if (Object.hasOwn(record, 'nutrientMode')) choice(record.nutrientMode, ['manual', 'estimate'], `${path}.nutrientMode`);
  if (Object.hasOwn(record, 'manualNutrients')) nutrients(record.manualNutrients, `${path}.manualNutrients`);
  if (Object.hasOwn(record, 'nutrientComplete')) boolean(record.nutrientComplete, `${path}.nutrientComplete`);
  if (Object.hasOwn(record, 'nutrientCoverage')) number(record.nutrientCoverage, `${path}.nutrientCoverage`, false, 0, 1);
}

function validateNutritionProfile(profile) {
  if (!object(profile)) fail('structure', 'nutritionProfile');
  if (Object.hasOwn(profile, 'mode')) choice(profile.mode, ['manual', 'estimate'], 'nutritionProfile.mode');
  if (Object.hasOwn(profile, 'sex')) choice(profile.sex, ['', 'male', 'female'], 'nutritionProfile.sex');
  for (const key of ['pregnant', 'breastfeeding']) if (Object.hasOwn(profile, key)) boolean(profile[key], `nutritionProfile.${key}`);
  for (const key of ['weightKg', 'heightCm', 'manualCalories']) if (Object.hasOwn(profile, key)) number(profile[key], `nutritionProfile.${key}`, false, Number.MIN_VALUE);
  if (Object.hasOwn(profile, 'age')) number(profile.age, 'nutritionProfile.age', false, 0, 150);
  if (Object.hasOwn(profile, 'activity')) choice(profile.activity, [1.4, 1.6, 1.8, 2], 'nutritionProfile.activity');
  if (Object.hasOwn(profile, 'deficitPercent')) number(profile.deficitPercent, 'nutritionProfile.deficitPercent', false, 0, 20);
}

// A future extension can carry an additional collection without its new ids
// disappearing when both copies contain it. Other JSON metadata stays intact.
function extraCollections(...states) {
  return [...new Set(states.flatMap(state => Object.entries(state).filter(([key, value]) => !COLLECTIONS.includes(key) && Array.isArray(value) && value.length && value.every(item => object(item) && Object.hasOwn(item, 'id'))).map(([key]) => key)))];
}
function validateSettings(settings) {
  if (!object(settings)) fail('structure', 'settings');
  const options = {
    theme: ['system', 'light', 'dark'], palette: ['teal', 'ocean', 'violet', 'sunset'], language: ['es', 'en'], currency: SUPPORTED_CURRENCIES,
    weekStartsOn: [0, 1, 6], calendarView: ['month', 'week', 'agenda'], calendarSort: ['time', 'type', 'title'],
  };
  for (const [key, values] of Object.entries(options)) if (Object.hasOwn(settings, key)) choice(settings[key], values, `settings.${key}`);
  if (Object.hasOwn(settings, 'moduleViews')) {
    if (!object(settings.moduleViews)) fail('structure', 'settings.moduleViews');
    for (const [module, view] of Object.entries(settings.moduleViews)) {
      if (!MODULE_VIEW_MODULES.includes(module) || !object(view)) fail('value', `settings.moduleViews.${module}`);
      if (Object.hasOwn(view, 'density')) choice(view.density, ['comfortable', 'compact'], `settings.moduleViews.${module}.density`);
      if (Object.hasOwn(view, 'showSummary')) boolean(view.showSummary, `settings.moduleViews.${module}.showSummary`);
    }
  }
  if (Object.hasOwn(settings, 'tourCompleted')) boolean(settings.tourCompleted, 'settings.tourCompleted');
  if (Object.hasOwn(settings, 'monthStartsOn')) number(settings.monthStartsOn, 'settings.monthStartsOn', true, 1, 31);
  for (const key of ['homeOrder', 'hiddenHomeSections']) if (Object.hasOwn(settings, key)) {
    array(settings[key], `settings.${key}`);
    settings[key].forEach((entry, i) => text(entry, `settings.${key}.${i}`, true));
    if (new Set(settings[key]).size !== settings[key].length) fail('value', `settings.${key}`);
  }
  for (const key of ['notifications', 'widget']) if (Object.hasOwn(settings, key)) {
    if (!object(settings[key])) fail('structure', `settings.${key}`);
    const booleans = key === 'widget' ? ['showBalance', 'showHabits', 'showReminder', 'showMedication', 'showActivity'] : ['enabled', 'reminders', 'medication', 'calendar', 'credit', 'capture', 'exactEnabled'];
    for (const field of booleans) if (Object.hasOwn(settings[key], field)) boolean(settings[key][field], `settings.${key}.${field}`);
    if (key === 'notifications') {
      const notification = settings[key];
      for (const field of ['captureTime', 'captureStart', 'captureEnd']) if (Object.hasOwn(notification, field)) time(notification[field], `settings.notifications.${field}`);
      if (Object.hasOwn(notification, 'captureMode')) choice(notification.captureMode, ['daily', 'interval'], 'settings.notifications.captureMode');
      if (Object.hasOwn(notification, 'captureEveryHours')) number(notification.captureEveryHours, 'settings.notifications.captureEveryHours', true, 1, 12);
      if (notification.captureMode === 'interval' && (notification.captureEnd ?? '22:00') <= (notification.captureStart ?? '08:00')) fail('value', 'settings.notifications.captureEnd');
    }
  }
}

export function validateBackupState(input) {
  if (!object(input)) fail('structure', 'state');
  jsonValue(input);
  const state = clone(input);
  let total = 0;
  for (const key of [...COLLECTIONS, ...extraCollections(state)]) {
    if (!Object.hasOwn(state, key) && NEW_COLLECTIONS.includes(key)) continue;
    array(state[key], key);
    total += state[key].length;
    const ids = new Set();
    state[key].forEach((record, index) => {
      const path = `${key}.${index}`;
      if (!object(record)) fail('structure', path);
      id(record.id, `${path}.id`);
      if (ids.has(record.id)) fail('id', `${path}.id`);
      ids.add(record.id);
    });
  }
  if (total > MAX_TOTAL_RECORDS) fail('count', 'state');
  if (!object(state.medicationLog)) fail('structure', 'medicationLog');
  if (Object.keys(state.medicationLog).length > MAX_TOTAL_RECORDS) fail('count', 'medicationLog');
  if (state.settings !== undefined) validateSettings(state.settings);
  if (Object.hasOwn(state, 'nutritionProfile')) validateNutritionProfile(state.nutritionProfile);

  const accounts = new Map((state.accounts ?? []).map(record => [record.id, record]));
  const categories = new Map((state.moneyCategories ?? []).map(record => [record.id, record]));
  const signedInteger = (value, path) => number(value, path, true, Number.MIN_SAFE_INTEGER);
  for (const [i, r] of (state.accounts ?? []).entries()) {
    const p = `accounts.${i}`;
    text(r.name, `${p}.name`, true); choice(r.currency, SUPPORTED_CURRENCIES, `${p}.currency`);
    signedInteger(r.openingBalanceCents, `${p}.openingBalanceCents`);
    choice(r.type, ['cash', 'bank', 'savings', 'credit', 'other'], `${p}.type`); boolean(r.archived, `${p}.archived`);
    if (Object.hasOwn(r, 'creditLimitCents') && r.creditLimitCents !== null) number(r.creditLimitCents, `${p}.creditLimitCents`, true);
    for (const field of ['statementDay', 'paymentDay']) if (Object.hasOwn(r, field) && r[field] !== null) number(r[field], `${p}.${field}`, true, 1, 31);
  }
  const subcategoryIds = new Set();
  for (const [i, r] of (state.moneyCategories ?? []).entries()) {
    const p = `moneyCategories.${i}`;
    text(r.name, `${p}.name`, true); choice(r.type, ['income', 'expense'], `${p}.type`); boolean(r.archived, `${p}.archived`); array(r.subcategories, `${p}.subcategories`);
    for (const [n, subcategory] of r.subcategories.entries()) {
      const q = `${p}.subcategories.${n}`;
      if (!object(subcategory)) fail('structure', q);
      id(subcategory.id, `${q}.id`);
      if (subcategoryIds.has(subcategory.id)) fail('id', `${q}.id`);
      subcategoryIds.add(subcategory.id);
      text(subcategory.name, `${q}.name`, true); boolean(subcategory.archived, `${q}.archived`);
    }
  }
  function financeReferences(record, path, type) {
    if (Object.hasOwn(record, 'accountId')) {
      id(record.accountId, `${path}.accountId`);
      const account = accounts.get(record.accountId);
      if (!account || account.currency !== (record.currency ?? 'USD')) fail('reference', `${path}.accountId`);
    }
    let category;
    if (Object.hasOwn(record, 'categoryId')) {
      id(record.categoryId, `${path}.categoryId`); category = categories.get(record.categoryId);
      if (!category || category.type !== type) fail('reference', `${path}.categoryId`);
    }
    if (Object.hasOwn(record, 'subcategoryId')) {
      id(record.subcategoryId, `${path}.subcategoryId`);
      if (!category?.subcategories.some(item => item.id === record.subcategoryId)) fail('reference', `${path}.subcategoryId`);
    }
    if (Object.hasOwn(record, 'subcategory')) text(record.subcategory, `${path}.subcategory`, true);
  }
  for (const [i, r] of (state.balanceAdjustments ?? []).entries()) {
    const p = `balanceAdjustments.${i}`;
    id(r.accountId, `${p}.accountId`); if (!accounts.has(r.accountId)) fail('reference', `${p}.accountId`);
    signedInteger(r.deltaCents, `${p}.deltaCents`); day(r.date, `${p}.date`); text(r.memo, `${p}.memo`);
  }
  for (const [i, r] of (state.moneyTransfers ?? []).entries()) {
    const p = `moneyTransfers.${i}`;
    id(r.fromAccountId, `${p}.fromAccountId`); id(r.toAccountId, `${p}.toAccountId`);
    const from = accounts.get(r.fromAccountId), to = accounts.get(r.toAccountId);
    if (!from || !to || from.id === to.id) fail('reference', p);
    number(r.fromCents, `${p}.fromCents`, true, 1); number(r.toCents, `${p}.toCents`, true, 1);
    if (from.currency === to.currency && r.fromCents !== r.toCents) fail('reference', `${p}.toCents`);
    day(r.date, `${p}.date`); text(r.memo, `${p}.memo`);
  }
  const exerciseIds = new Set(EXERCISE_CATALOG.map(record => record.id));
  for (const [i, r] of (state.customExercises ?? []).entries()) {
    const p = `customExercises.${i}`;
    if (exerciseIds.has(r.id)) fail('id', `${p}.id`);
    exerciseIds.add(r.id); text(r.name, `${p}.name`, true); text(r.muscle, `${p}.muscle`, true); choice(r.pattern, EXERCISE_PATTERNS, `${p}.pattern`);
    for (const field of ['equipment', 'equipmentEn']) if (Object.hasOwn(r, field)) {
      text(r[field], `${p}.${field}`);
      if (r[field].length > 60) fail('value', `${p}.${field}`);
    }
  }
  function exerciseReference(exercise, path) {
    if (!Object.hasOwn(exercise, 'exerciseId')) return;
    id(exercise.exerciseId, `${path}.exerciseId`);
    if (!exerciseIds.has(exercise.exerciseId)) fail('reference', `${path}.exerciseId`);
  }
  for (const [i, r] of state.movements.entries()) {
    const p = `movements.${i}`;
    choice(r.type, ['income', 'expense'], `${p}.type`); number(r.cents, `${p}.cents`, true, 1);
    text(r.category, `${p}.category`, true); text(r.memo, `${p}.memo`); day(r.date, `${p}.date`);
    if (r.currency === undefined) r.currency = 'USD';
    choice(r.currency, SUPPORTED_CURRENCIES, `${p}.currency`);
    financeReferences(r, p, r.type);
  }
  for (const [i, r] of state.budgets.entries()) {
    const p = `budgets.${i}`;
    text(r.category, `${p}.category`, true); number(r.limit, `${p}.limit`, true, 1);
    if (typeof r.month !== 'string' || !/^\d{4}-\d{2}$/.test(r.month)) fail('date', `${p}.month`);
    day(`${r.month}-01`, `${p}.month`);
    if (r.currency === undefined) r.currency = 'USD';
    choice(r.currency, SUPPORTED_CURRENCIES, `${p}.currency`);
    financeReferences(r, p, 'expense');
  }
  for (const [i, r] of state.notes.entries()) {
    const p = `notes.${i}`;
    text(r.title, `${p}.title`, true); text(r.content, `${p}.content`); timestamp(r.updatedAt, `${p}.updatedAt`);
    array(r.tags, `${p}.tags`); r.tags.forEach((tag, n) => text(tag, `${p}.tags.${n}`));
  }
  for (const [i, r] of state.routines.entries()) {
    const p = `routines.${i}`;
    text(r.title, `${p}.title`, true); day(r.date, `${p}.date`, true); time(r.time, `${p}.time`, true);
    if (!!r.date !== !!r.time) fail('date', p);
    array(r.exercises, `${p}.exercises`, 1);
    r.exercises.forEach((exercise, n) => {
      if (typeof exercise === 'string') return text(exercise, `${p}.exercises.${n}`, true);
      if (!object(exercise)) fail('structure', `${p}.exercises.${n}`);
      text(exercise.name, `${p}.exercises.${n}.name`, true); number(exercise.sets, `${p}.exercises.${n}.sets`, true, 1, 1000);
      exerciseReference(exercise, `${p}.exercises.${n}`);
    });
  }
  for (const [i, r] of state.sessions.entries()) {
    const p = `sessions.${i}`;
    text(r.title, `${p}.title`, true); day(r.date, `${p}.date`); id(r.routineId, `${p}.routineId`);
    if (!state.routines.some(routine => routine.id === r.routineId)) fail('reference', `${p}.routineId`);
    array(r.exercises, `${p}.exercises`, 1);
    r.exercises.forEach((exercise, n) => {
      if (!object(exercise)) fail('structure', `${p}.exercises.${n}`);
      text(exercise.name, `${p}.exercises.${n}.name`, true); array(exercise.sets, `${p}.exercises.${n}.sets`, 1);
      exerciseReference(exercise, `${p}.exercises.${n}`);
      exercise.sets.forEach((set, m) => {
        if (!object(set)) fail('structure', `${p}.exercises.${n}.sets.${m}`);
        number(set.kg, `${p}.exercises.${n}.sets.${m}.kg`); number(set.reps, `${p}.exercises.${n}.sets.${m}.reps`, true, 1, 100000);
      });
    });
  }
  for (const [i, r] of state.meals.entries()) {
    const p = `meals.${i}`; foods(r, p); day(r.date, `${p}.date`); time(r.time, `${p}.time`); boolean(r.consumed, `${p}.consumed`);
  }
  state.mealTemplates.forEach((r, i) => foods(r, `mealTemplates.${i}`));
  for (const [i, r] of state.reminders.entries()) {
    const p = `reminders.${i}`; text(r.title, `${p}.title`, true); day(r.date, `${p}.date`); time(r.time, `${p}.time`); boolean(r.completed, `${p}.completed`);
  }
  for (const [i, r] of state.habits.entries()) {
    const p = `habits.${i}`; text(r.title, `${p}.title`, true); array(r.history, `${p}.history`);
    r.history.forEach((entry, n) => day(entry, `${p}.history.${n}`));
    if (new Set(r.history).size !== r.history.length) fail('value', `${p}.history`);
    for (const key of ['target', 'step']) if (Object.hasOwn(r, key)) number(r[key], `${p}.${key}`, false, Number.MIN_VALUE);
    if (Object.hasOwn(r, 'unit')) text(r.unit, `${p}.unit`, true);
    if (Object.hasOwn(r, 'logs')) {
      if (!object(r.logs)) fail('structure', `${p}.logs`);
      if (Object.keys(r.logs).length > MAX_RECORDS) fail('count', `${p}.logs`);
      for (const [date, entry] of Object.entries(r.logs)) {
        const q = `${p}.logs.${date}`; day(date, q);
        if (!object(entry)) fail('structure', q);
        number(entry.value, `${q}.value`); number(entry.target, `${q}.target`, false, Number.MIN_VALUE); text(entry.unit, `${q}.unit`, true);
      }
    }
  }
  for (const [i, r] of state.medication.entries()) {
    const p = `medication.${i}`; array(r.schedules, `${p}.schedules`, 1);
    let lastStart = '';
    r.schedules.forEach((schedule, n) => {
      const q = `${p}.schedules.${n}`;
      if (!object(schedule)) fail('structure', q);
      text(schedule.name, `${q}.name`, true); text(schedule.dose, `${q}.dose`); day(schedule.start, `${q}.start`);
      if (Object.hasOwn(schedule, 'medicationType')) choice(schedule.medicationType, medicationTypes.map(item => item.type), `${q}.medicationType`);
      if (schedule.start <= lastStart) fail('date', `${q}.start`);
      lastStart = schedule.start;
      array(schedule.times, `${q}.times`, 1); schedule.times.forEach((entry, m) => time(entry, `${q}.times.${m}`));
      if (new Set(schedule.times).size !== schedule.times.length) fail('date', `${q}.times`);
      if (!validateMedicationTiming(schedule)) fail('value', `${q}.timing`);
    });
    if (Object.hasOwn(r,'doseSnapshots')) {
      if(!object(r.doseSnapshots))fail('structure',`${p}.doseSnapshots`);
      if(Object.keys(r.doseSnapshots).length>MAX_TOTAL_RECORDS)fail('count',`${p}.doseSnapshots`);
      for(const[key,snapshot]of Object.entries(r.doseSnapshots)){
        const [date,doseTime,...extra]=key.split('|'),q=`${p}.doseSnapshots.${key}`;
        if(extra.length)fail('reference',q);
        day(date,q);time(doseTime,q);
        if(!object(snapshot))fail('structure',q);
        text(snapshot.name,`${q}.name`,true);text(snapshot.dose,`${q}.dose`);
        choice(snapshot.medicationType,medicationTypes.map(item=>item.type),`${q}.medicationType`);
        if(Object.hasOwn(snapshot,'actualAt'))timestamp(snapshot.actualAt,`${q}.actualAt`);
        if(Object.hasOwn(snapshot,'estimatedAt'))timestamp(snapshot.estimatedAt,`${q}.estimatedAt`);
        if(Object.hasOwn(snapshot,'approximate'))boolean(snapshot.approximate,`${q}.approximate`);
        if(Object.hasOwn(snapshot,'context'))text(snapshot.context,`${q}.context`);
        if(Object.hasOwn(snapshot,'slot'))choice(snapshot.slot,['wake','sleep'],`${q}.slot`);
        if(!['taken','omitted'].includes(state.medicationLog[`${r.id}|${key}`]))fail('reference',q);
      }
    }
  }
  for (const [key, status] of Object.entries(state.medicationLog)) {
    const [medicationId, date, doseTime, ...extra] = key.split('|');
    if (extra.length) fail('reference', `medicationLog.${key}`);
    id(medicationId, 'medicationLog'); day(date, 'medicationLog'); time(doseTime, 'medicationLog');
    choice(status, ['taken', 'omitted', 'pending'], `medicationLog.${key}`);
    const medication = state.medication.find(record => record.id === medicationId);
    const schedule = medication?.schedules.findLast(entry => entry.start <= date);
    // Interval log keys are snapshots of local wall time when confirmed. Travel
    // must not invalidate those historical records in a different time zone.
    const intervalHistory = !!medicationIntervalHours(schedule) && (!schedule.end || date <= schedule.end);
    const snapshot=medication?.doseSnapshots?.[`${date}|${doseTime}`];
    const recordedSnapshot=snapshot&&['taken','omitted'].includes(status);
    if (!recordedSnapshot && (!schedule || (!intervalHistory && !medicationOccurrencesForDay(schedule, date).some(entry => entry.time === doseTime)))) fail('reference', `medicationLog.${key}`);
  }
  for (const [i, r] of state.calendarEvents.entries()) {
    const p = `calendarEvents.${i}`; text(r.title, `${p}.title`, true); text(r.notes, `${p}.notes`);
    day(r.date, `${p}.date`); time(r.time, `${p}.time`, true); boolean(r.important, `${p}.important`);
    // Absent alerts keep older v3/v4 events silent until the user configures them.
    if(Object.hasOwn(r,'alerts')){
      if(!object(r.alerts))fail('structure',`${p}.alerts`);
      boolean(r.alerts.enabled,`${p}.alerts.enabled`);time(r.alerts.time,`${p}.alerts.time`);
      array(r.alerts.offsets,`${p}.alerts.offsets`);
      if(r.alerts.offsets.length>10||new Set(r.alerts.offsets).size!==r.alerts.offsets.length)fail('value',`${p}.alerts.offsets`);
      r.alerts.offsets.forEach((offset,n)=>number(offset,`${p}.alerts.offsets.${n}`,true,0,525600));
      if(r.alerts.enabled&&!r.alerts.offsets.length)fail('value',`${p}.alerts.offsets`);
    }
  }
  return state;
}

export function createBackup(state, { exportedAt = new Date().toISOString() } = {}) {
  timestamp(exportedAt, 'exportedAt');
  // Validate but retain the exact state in the backup. Legacy USD is added only
  // when reading it, so exporting does not alter the original representation.
  validateBackupState(state);
  const backup = { format: 'moven-backup', schemaVersion: BACKUP_SCHEMA_VERSION, exportedAt, state: clone(state) };
  if (size(JSON.stringify(backup)) > MAX_IMPORT_BYTES) fail('size');
  return backup;
}
export function exportJSON(state, options) {
  const result = JSON.stringify(createBackup(state, options), null, 2);
  if (size(result) > MAX_IMPORT_BYTES) fail('size');
  return result;
}
const mdText = value => String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/([\\`*_[\]{}|])/g, '\\$1').replace(/\r?\n/g, '<br>');
function readable(value, depth = 0) {
  if (value === null || typeof value !== 'object') return mdText(value === null ? 'null' : value);
  const entries = Array.isArray(value) ? value.map((entry, i) => [i + 1, entry]) : Object.entries(value);
  if (!entries.length) return Array.isArray(value) ? '[]' : '{}';
  return '\n' + entries.map(([key, entry]) => `${'  '.repeat(depth)}- **${mdText(key)}:** ${readable(entry, depth + 1)}`).join('\n');
}
export function exportMarkdown(state, { language = 'es', ...options } = {}) {
  const backup = createBackup(state, options);
  const english = language === 'en';
  const json = JSON.stringify(backup, null, 2);
  let longest = 2;
  for (const match of json.matchAll(/`+/g)) longest = Math.max(longest, match[0].length);
  const fence = '`'.repeat(longest + 1);
  const overview = Object.entries(backup.state).map(([key, value]) => {
    const label = LABELS[key]?.[english ? 1 : 0] ?? (key === 'settings' ? (english ? 'Settings' : 'Ajustes') : key);
    return `## ${mdText(label)}\n${readable(value)}\n`;
  }).join('\n');
  const result = `# MOVEN · ${english ? 'Complete backup' : 'Respaldo completo'}\n\n${english ? 'Exported' : 'Exportado'}: ${backup.exportedAt}\n\n${english ? 'This document includes every record, identifier, history entry, and setting. Keep the full JSON block to import it into MOVEN.' : 'Este documento incluye todos los registros, identificadores, historiales y ajustes. Conserva el bloque JSON completo para importarlo en MOVEN.'}\n\n${overview}\n## ${english ? 'Data for restoring in MOVEN' : 'Datos para restaurar en MOVEN'}\n\n<!-- moven-backup:${BACKUP_SCHEMA_VERSION} -->\n${fence}moven-backup-json\n${json}\n${fence}\n`;
  if (size(result) > MAX_IMPORT_BYTES) fail('size');
  return result;
}

export function parseBackup(source) {
  if (typeof source !== 'string') fail('format');
  if (size(source) > MAX_IMPORT_BYTES) fail('size');
  let json = source.replace(/^\uFEFF/, '').trim();
  if (!json.startsWith('{')) {
    const block = json.match(/(?:^|\r?\n)<!-- moven-backup:[12] -->\r?\n(`{3,})moven-backup-json\r?\n([\s\S]*?)\r?\n\1\s*$/);
    if (!block) fail('format');
    json = block[2];
  }
  let backup;
  try { backup = JSON.parse(json); } catch { fail('json'); }
  if (!object(backup) || backup.format !== 'moven-backup') fail('format');
  if (![1, BACKUP_SCHEMA_VERSION].includes(backup.schemaVersion)) fail('version');
  // Unknown envelope fields may express a newer format; do not silently ignore them.
  if (Object.keys(backup).some(key => !['format', 'schemaVersion', 'exportedAt', 'state'].includes(key))) fail('structure', 'backup');
  timestamp(backup.exportedAt, 'exportedAt');
  return { ...backup, state: validateBackupState(backup.state) };
}

export function prepareImport(source, current, mode = 'merge') {
  if (!['merge', 'replace'].includes(mode)) fail('mode');
  const backup = parseBackup(source);
  const existing = validateBackupState(current);
  const incoming = backup.state;
  const collections = {};
  const conflicts = [];
  const next = mode === 'replace' ? clone(incoming) : { ...clone(incoming), ...clone(existing) };
  const totals = { incoming: 0, current: 0, added: 0, identical: 0, conflicts: 0, removed: 0, resulting: 0 };
  const collectionKeys = [...COLLECTIONS, ...extraCollections(existing, incoming)].filter(key => Object.hasOwn(existing, key) || Object.hasOwn(incoming, key));
  for (const key of [...collectionKeys, 'medicationLog']) {
    // Optional collections stay absent in old backups; merge adds them only if
    // either side actually contains the collection.
    const oldRecords = existing[key] ?? (key === 'medicationLog' ? {} : []);
    const newRecords = incoming[key] ?? (key === 'medicationLog' ? {} : []);
    if (key !== 'medicationLog') {
      for (const records of [oldRecords, newRecords]) {
        array(records, key);
        for (const record of records) { if (!object(record)) fail('structure', key); id(record.id, `${key}.id`); }
      }
    }
    const asMap = value => key === 'medicationLog' ? new Map(Object.entries(value)) : new Map(value.map(record => [record.id, record]));
    const oldMap = asMap(oldRecords);
    const newMap = asMap(newRecords);
    let added = 0, identical = 0, changed = 0;
    for (const [recordId, record] of newMap) {
      if (!oldMap.has(recordId)) added++;
      else if (equal(oldMap.get(recordId), record)) identical++;
      else {
        changed++;
        conflicts.push({ collection: key, id: recordId, title: record?.title ?? record?.name ?? record?.schedules?.at(-1)?.name ?? recordId, resolution: mode === 'merge' ? 'keep-current' : 'use-imported' });
      }
    }
    const removed = mode === 'replace' ? [...oldMap.keys()].filter(key => !newMap.has(key)).length : 0;
    if (mode === 'merge') {
      if (key === 'medicationLog') next[key] = { ...newRecords, ...oldRecords };
      else next[key] = [...clone(oldRecords), ...clone(newRecords.filter(record => !oldMap.has(record.id)))];
    }
    const resulting = mode === 'merge' ? oldMap.size + added : newMap.size;
    const count = { incoming: newMap.size, current: oldMap.size, added, identical, conflicts: changed, removed, resulting };
    collections[key] = count;
    for (const field of Object.keys(totals)) totals[field] += count[field];
  }
  // The merged result is checked again: a retained schedule must never receive
  // imported history referring to a different schedule with the same ID.
  const state = validateBackupState(next);
  return {
    mode, state, exportedAt: backup.exportedAt, schemaVersion: backup.schemaVersion,
    preview: {
      collections, totals, conflicts, settingsChanged: !equal(existing.settings ?? {}, incoming.settings ?? {}), settingsResolution: mode === 'merge' ? 'keep-current' : 'use-imported',
      nutritionProfileChanged: !equal(existing.nutritionProfile ?? {}, incoming.nutritionProfile ?? {}),
      nutritionProfileResolution: mode === 'merge' && Object.hasOwn(existing, 'nutritionProfile') ? 'keep-current' : 'use-imported',
    },
  };
}

export function registerDataTransfer(app) {
  const t = (es, en) => app.t?.(es, en) ?? es;
  const { esc, icon } = app;
  let source = '', filename = '', pending = null, error = '', busy = false, hasUndo = false, undoState = null;
  const label = key => t(...(LABELS[key] ?? [key, key]));
  const problem = caught => caught instanceof BackupError
    ? `${t(...(ERRORS[caught.code] ?? ERRORS.value))}${caught.path ? ` (${caught.path})` : ''}`
    : t('No se pudo completar la operación. Tus datos actuales se conservan.', 'The operation could not be completed. Your current data is preserved.');
  const button = (action, title, primary = false, disabled = false) => `<button type="button" class="btn ${primary ? 'btn-primary' : 'btn-secondary'}" data-action="${action}"${disabled ? ' disabled' : ''}>${esc(title)}</button>`;
  const repaint = () => app.render();
  app.refreshImportBackup = async () => { hasUndo = !!(await app.hasImportBackup?.()); };
  app.hasImportBackup?.().then(value => { hasUndo = !!value; repaint(); }).catch(() => {});

  function previewHTML() {
    if (!pending) return '';
    const { totals, collections, conflicts } = pending.preview;
    const rows = Object.entries(collections).map(([key, count]) => `<tr><th scope="row">${esc(label(key))}</th><td>${count.current}</td><td>${count.incoming}</td><td>${count.added}</td><td>${count.conflicts}</td><td>${count.resulting}</td></tr>`).join('');
    const incompleteCards = (pending.state.accounts ?? []).filter(missingCreditDetails);
    return `<section class="card dt-preview" aria-labelledby="dt-preview-title"><h2 id="dt-preview-title">${esc(t('Vista previa', 'Preview'))}</h2>
      <p>${esc(filename)} · ${esc(t('Exportado', 'Exported'))}: <time>${esc(pending.exportedAt)}</time></p>
      ${incompleteCards.length ? `<p class="dt-import-rule">${esc(t('Se conservarán los saldos e historiales. Estas tarjetas tienen datos por completar (límite, corte o pago): ', 'Balances and history will be preserved. These cards need additional details (limit, statement or payment day): '))}${esc(incompleteCards.map(card => card.name).join(', '))}. ${esc(t('Podrás completarlos en Dinero → Cuentas, sin volver a registrar la deuda.', 'Complete them in Money → Accounts without recording the debt again.'))}</p>` : ''}
      <p class="dt-import-rule">${esc(pending.mode === 'merge' ? t('Combinar conserva tus registros y ajustes actuales. Agrega únicamente los ID nuevos. Si un ID ya existe, se conserva su versión actual.', 'Merge keeps your current records and settings. Only new IDs are added. If an ID exists, the current version is kept.') : t('Reemplazar recupera todos los registros y ajustes del respaldo. Los registros actuales que no estén en el archivo se retirarán.', 'Replace restores all records and settings from the backup. Current records absent from the file will be removed.'))}</p>
      <div class="dt-stats"><span><strong>${totals.added}</strong>${esc(t('nuevos', 'new'))}</span><span><strong>${totals.identical}</strong>${esc(t('idénticos', 'identical'))}</span><span><strong>${totals.conflicts}</strong>${esc(t('conflictos por ID', 'ID conflicts'))}</span><span><strong>${totals.removed}</strong>${esc(t('retirados', 'removed'))}</span></div>
      <div class="dt-table-scroll" tabindex="0" role="region" aria-label="${esc(t('Conteos de importación', 'Import counts'))}"><table class="dt-table"><thead><tr><th>${esc(t('Módulo', 'Module'))}</th><th>${esc(t('Actuales', 'Current'))}</th><th>${esc(t('Archivo', 'File'))}</th><th>${esc(t('Nuevos', 'New'))}</th><th>${esc(t('Conflictos', 'Conflicts'))}</th><th>${esc(t('Resultado', 'Result'))}</th></tr></thead><tbody>${rows}</tbody></table></div>
      ${pending.preview.settingsChanged ? `<p>${esc(pending.mode === 'merge' ? t('Los ajustes del archivo son diferentes; se conservarán los actuales.', 'The file has different settings; your current settings will be kept.') : t('Se restaurarán los ajustes del archivo.', 'The file settings will be restored.'))}</p>` : ''}
      ${pending.preview.nutritionProfileChanged ? `<p>${esc(pending.preview.nutritionProfileResolution === 'keep-current' ? t('El perfil de nutrición del archivo es diferente; se conservará tu perfil actual.', 'The file has a different nutrition profile; your current profile will be kept.') : t('Se restaurará el perfil de nutrición del archivo.', 'The nutrition profile from the file will be restored.'))}</p>` : ''}
      ${conflicts.length ? `<details><summary>${esc(t('Ver conflictos por ID', 'View ID conflicts'))} (${conflicts.length})</summary><ul class="dt-conflicts">${conflicts.slice(0, 100).map(conflict => `<li><strong>${esc(label(conflict.collection))}</strong>: ${esc(conflict.title)} <code>${esc(conflict.id)}</code> · ${esc(conflict.resolution === 'keep-current' ? t('conservar actual', 'keep current') : t('usar importado', 'use imported'))}</li>`).join('')}</ul>${conflicts.length > 100 ? `<p>${esc(t('Se muestran los primeros 100; el total está incluido arriba.', 'Showing the first 100; all are counted above.'))}</p>` : ''}</details>` : ''}
      ${pending.mode === 'replace' ? `<label class="dt-replace-ack"><input type="checkbox" id="dt-replace-confirm"> <span>${esc(t('Entiendo que se reemplazará el contenido actual por este respaldo.', 'I understand that this backup will replace the current content.'))}</span></label>` : ''}
      <div class="dt-buttons">${button('import-apply', t('Confirmar importación', 'Confirm import'), true, busy)}${button('import-cancel', t('Cancelar', 'Cancel'), false, busy)}</div></section>`;
  }
  app.register('data-transfer', () => app.page({
    title: t('Respaldo y datos', 'Backup and data'), back: true,
    subtitle: t('Guarda una copia completa o recupera tus registros.', 'Save a complete copy or restore your records.'),
    body: `<div class="dt-layout"><section class="card dt-panel"><h2>${esc(t('Añadir registros sin reemplazar datos','Add records without replacing data'))}</h2><p>${esc(t('CSV o Markdown por módulo, con revisión de coincidencias. Los respaldos completos se restauran aparte.','CSV or Markdown per module with duplicate review. Full backups are restored separately.'))}</p><button type="button" class="btn btn-secondary" data-action="catch-up">${esc(t('Ponerme al día e importar','Catch up and import'))}</button></section><section class="card dt-panel"><span class="leading mint">${icon('copy', 23)}</span><h2>${esc(t('Exportar respaldo completo', 'Export a complete backup'))}</h2><p>${esc(t('Incluye todos los módulos, ajustes, ID, fechas e historiales. El Markdown se puede leer y también volver a importar.', 'Includes every module, setting, ID, date, and history entry. Markdown is readable and can also be imported.'))}</p><div class="dt-buttons">${button('export-json', t('Exportar JSON', 'Export JSON'), true, busy)}${button('export-md', t('Exportar Markdown', 'Export Markdown'), false, busy)}</div></section>
      <section class="card dt-panel"><span class="leading mint">${icon('history', 23)}</span><h2>${esc(t('Importar un respaldo', 'Import a backup'))}</h2><p id="dt-file-help">${esc(t('Selecciona un archivo JSON o Markdown exportado por MOVEN, hasta 10 MB. Revisar el archivo no cambia tus datos.', 'Select a JSON or Markdown file exported by MOVEN, up to 10 MB. Reviewing the file does not change your data.'))}</p>
        <label class="field"><span>${esc(t('Archivo de respaldo', 'Backup file'))}</span><input id="dt-import-file" type="file" accept=".json,.md,.markdown,application/json,text/plain,text/markdown" aria-describedby="dt-file-help"${busy ? ' disabled' : ''}></label>
        ${filename ? `<p class="dt-filename">${esc(t('Seleccionado', 'Selected'))}: ${esc(filename)}</p>` : ''}
        <label class="field"><span>${esc(t('Cómo recuperar', 'Restore mode'))}</span><select id="dt-import-mode"${busy ? ' disabled' : ''}><option value="merge"${pending?.mode !== 'replace' ? ' selected' : ''}>${esc(t('Combinar: conservar actuales por ID', 'Merge: keep current records by ID'))}</option><option value="replace"${pending?.mode === 'replace' ? ' selected' : ''}>${esc(t('Reemplazar: restaurar todo el respaldo', 'Replace: restore the full backup'))}</option></select></label>
        <div class="dt-buttons">${button('import-preview', t('Revisar archivo', 'Review file'), true, busy)}${source ? button('import-cancel', t('Cancelar', 'Cancel'), false, busy) : ''}</div>
        ${error ? `<p class="dt-error" role="alert">${esc(error)}</p>` : ''}
      </section>${previewHTML()}
      <section class="card dt-panel dt-undo"><h2>${esc(t('Deshacer última importación', 'Undo the last import'))}</h2><p>${esc(t('Antes de importar, MOVEN guarda una copia de tus datos actuales. Deshacer recupera esa copia completa, incluidos los ajustes.', 'Before importing, MOVEN saves a copy of your current data. Undo restores that complete copy, including settings.'))}</p>${button('import-undo', t('Recuperar copia anterior', 'Restore previous copy'), false, busy || !hasUndo)}</section></div>`,
  }));

  async function exportFile(extension) {
    if (busy) return;
    busy = true; error = ''; repaint();
    try {
      const content = extension === 'json' ? exportJSON(app.state) : exportMarkdown(app.state, { language: app.settings?.language ?? app.state.settings?.language ?? 'es' });
      const result = await app.writeExport({ name: `MOVEN-respaldo-${new Date().toISOString().replace(/[:.]/g, '-')}.${extension}`, text: content, mime: extension === 'json' ? 'application/json' : 'text/markdown' });
      if (result !== false) app.toast(t('Respaldo exportado', 'Backup exported'));
    } catch (caught) { error = problem(caught); }
    finally { busy = false; repaint(); }
  }
  app.action('export-json', () => exportFile('json'));
  app.action('export-md', () => exportFile('md'));
  app.action('import-preview', async () => {
    if (busy) return;
    const input = document.getElementById('dt-import-file');
    const file = input?.files?.[0];
    const mode = document.getElementById('dt-import-mode')?.value ?? 'merge';
    error = '';
    if (!file && !source) { error = t('Selecciona un archivo de respaldo.', 'Select a backup file.'); return repaint(); }
    busy = true;
    try {
      if (file) {
        if (file.size > MAX_IMPORT_BYTES) fail('size');
        // File.text() uses the browser/Android WebView file chooser; no desktop
        // filesystem path or native-only plugin is required for importing.
        source = await file.text(); filename = file.name;
      }
      pending = prepareImport(source, app.state, mode);
    } catch (caught) { pending = null; error = problem(caught); }
    finally { busy = false; repaint(); }
  });
  app.action('import-cancel', () => { if (!busy) { source = ''; filename = ''; pending = null; error = ''; repaint(); } });
  app.action('import-apply', async () => {
    if (busy || !pending) return;
    if (pending.mode === 'replace' && !document.getElementById('dt-replace-confirm')?.checked) {
      error = t('Marca la confirmación para reemplazar tus datos.', 'Check the confirmation to replace your data.'); return repaint();
    }
    busy = true; error = '';
    try {
      // Refresh the preview if records changed since the file was reviewed.
      const refreshed = prepareImport(source, app.state, pending.mode);
      if (!equal(refreshed.state, pending.state) || !equal(refreshed.preview, pending.preview)) {
        pending = refreshed; error = t('Tus datos cambiaron. Revisa la vista previa actualizada y confirma de nuevo.', 'Your data changed. Review the updated preview and confirm again.'); return;
      }
      const before = clone(app.state);
      const backedUp = await app.backupBeforeImport(before);
      if (backedUp === false) throw new Error('backup-failed');
      const applied = await app.commitState(refreshed.state, t('Respaldo importado', 'Backup imported'));
      if (!applied) throw new Error('commit-failed');
      undoState = before; hasUndo = true; source = ''; filename = ''; pending = null;
    } catch (caught) { error = problem(caught); }
    finally { busy = false; repaint(); }
  });
  app.action('import-undo', async () => {
    if (busy || !hasUndo) return;
    busy = true; error = '';
    try {
      const restored = app.restoreImportBackup
        ? await app.restoreImportBackup()
        : undoState && await app.commitState(undoState, t('Importación deshecha', 'Import undone'));
      if (!restored) throw new Error('undo-failed');
      undoState = null; hasUndo = false; source = ''; filename = ''; pending = null;
    } catch (caught) { error = problem(caught); }
    finally { busy = false; repaint(); }
  });
}
