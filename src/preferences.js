export const HOME_SECTIONS = ['attention', 'money', 'progress', 'gym', 'nutrition', 'agenda', 'fit', 'completed'];
export const CURRENCIES = ['USD', 'EUR', 'COP', 'MXN', 'PEN', 'ARS', 'GBP'];
export const PALETTES = ['teal', 'ocean', 'violet', 'sunset'];
export const MODULE_VIEW_MODULES = ['money', 'gym', 'nutrition', 'habits', 'medication', 'reminders', 'calendar', 'notes', 'fit'];

export function normalizeModuleViews(value) {
  const source=value&&typeof value==='object'&&!Array.isArray(value)?value:{};
  return Object.fromEntries(MODULE_VIEW_MODULES.map(module=>{
    const entry=source[module]&&typeof source[module]==='object'&&!Array.isArray(source[module])?source[module]:{};
    return [module,{density:entry.density==='compact'?'compact':'comfortable',showSummary:typeof entry.showSummary==='boolean'?entry.showSummary:true}];
  }));
}

export function defaultSettings() {
  return {
    theme: 'system', palette: 'teal', tourCompleted: false, language: 'es', currency: 'USD', weekStartsOn: 1, monthStartsOn: 1,
    calendarView: 'month', calendarSort: 'time', homeOrder: [...HOME_SECTIONS], hiddenHomeSections: [], moduleViews: normalizeModuleViews(),
    notifications: { enabled: false, reminders: true, medication: true, calendar: true, credit: true, capture: false, captureTime: '20:00', captureMode: 'daily', captureEveryHours: 2, captureStart: '08:00', captureEnd: '22:00', exactEnabled: false },
    widget: { showBalance: true, showHabits: true, showReminder: true, showMedication: true, showActivity: true },
  };
}

export function normalizeSettings(value) {
  const base = defaultSettings();
  const source = value && typeof value === 'object' && !Array.isArray(value) ? value : {};
  const choice = (key, choices) => choices.includes(source[key]) ? source[key] : base[key];
  const order = Array.isArray(source.homeOrder) ? [...new Set(source.homeOrder.filter(id => HOME_SECTIONS.includes(id)))] : [];
  if (order.length && !order.includes('progress')) order.splice(Math.max(0, order.indexOf('money') + 1), 0, 'progress');
  const notifications = source.notifications && typeof source.notifications === 'object' && !Array.isArray(source.notifications) ? source.notifications : {};
  const widget = source.widget && typeof source.widget === 'object' ? source.widget : {};
  const bool = (object, key, fallback) => typeof object[key] === 'boolean' ? object[key] : fallback;
  const validTime = value => typeof value === 'string' && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value);
  let captureStart = validTime(notifications.captureStart) ? notifications.captureStart : base.notifications.captureStart;
  let captureEnd = validTime(notifications.captureEnd) ? notifications.captureEnd : base.notifications.captureEnd;
  if (captureEnd <= captureStart) { captureStart = base.notifications.captureStart; captureEnd = base.notifications.captureEnd; }
  return {
    ...base, theme: choice('theme', ['system', 'light', 'dark']), palette: choice('palette', PALETTES),
    tourCompleted: typeof source.tourCompleted === 'boolean' ? source.tourCompleted : false,
    language: choice('language', ['es', 'en']),
    currency: choice('currency', CURRENCIES), weekStartsOn: choice('weekStartsOn', [0, 1, 6]),
    monthStartsOn: Number.isInteger(source.monthStartsOn) && source.monthStartsOn >= 1 && source.monthStartsOn <= 31 ? source.monthStartsOn : 1,
    calendarView: choice('calendarView', ['month', 'week', 'agenda']), calendarSort: choice('calendarSort', ['time', 'type', 'title']),
    homeOrder: [...order, ...HOME_SECTIONS.filter(id => !order.includes(id))],
    hiddenHomeSections: Array.isArray(source.hiddenHomeSections) ? [...new Set(source.hiddenHomeSections.filter(id => HOME_SECTIONS.includes(id)))] : [],
    moduleViews: normalizeModuleViews(source.moduleViews),
    notifications: {
      enabled: bool(notifications, 'enabled', false), reminders: bool(notifications, 'reminders', true),
      medication: bool(notifications, 'medication', true), calendar: bool(notifications, 'calendar', true), credit: bool(notifications, 'credit', true), capture: bool(notifications, 'capture', false),
      captureTime: validTime(notifications.captureTime) ? notifications.captureTime : base.notifications.captureTime,
      captureMode: ['daily', 'interval'].includes(notifications.captureMode) ? notifications.captureMode : 'daily',
      captureEveryHours: Number.isInteger(notifications.captureEveryHours) && notifications.captureEveryHours >= 1 && notifications.captureEveryHours <= 12 ? notifications.captureEveryHours : 2,
      captureStart, captureEnd, exactEnabled: bool(notifications, 'exactEnabled', false),
    },
    widget: { showBalance: bool(widget, 'showBalance', true), showHabits: bool(widget, 'showHabits', true), showReminder: bool(widget, 'showReminder', true), showMedication: bool(widget, 'showMedication', true), showActivity: bool(widget, 'showActivity', true) },
  };
}

export function resolveTheme(settings, prefersDark = false) {
  return settings.theme === 'system' ? (prefersDark ? 'dark' : 'light') : settings.theme;
}

export function moveHomeSection(settings, id, direction) {
  const next = normalizeSettings(settings);
  const index = next.homeOrder.indexOf(id);
  const destination = index + Math.sign(direction);
  if (index < 0 || destination < 0 || destination >= next.homeOrder.length) return next;
  [next.homeOrder[index], next.homeOrder[destination]] = [next.homeOrder[destination], next.homeOrder[index]];
  return next;
}
