export const HOME_SECTIONS = ['attention', 'money', 'progress', 'gym', 'nutrition', 'agenda', 'fit', 'completed'];
export const CURRENCIES = ['USD', 'EUR', 'COP', 'MXN', 'PEN', 'ARS', 'GBP'];

export function defaultSettings() {
  return {
    theme: 'system', language: 'es', currency: 'USD', weekStartsOn: 1, monthStartsOn: 1,
    calendarView: 'month', calendarSort: 'time', homeOrder: [...HOME_SECTIONS], hiddenHomeSections: [],
    notifications: { enabled: false, reminders: true, medication: true, capture: false, captureTime: '20:00' },
    widget: { showBalance: true, showHabits: true, showReminder: true, showMedication: true, showActivity: true },
  };
}

export function normalizeSettings(value) {
  const base = defaultSettings();
  const source = value && typeof value === 'object' && !Array.isArray(value) ? value : {};
  const choice = (key, choices) => choices.includes(source[key]) ? source[key] : base[key];
  const order = Array.isArray(source.homeOrder) ? [...new Set(source.homeOrder.filter(id => HOME_SECTIONS.includes(id)))] : [];
  if (order.length && !order.includes('progress')) order.splice(Math.max(0, order.indexOf('money') + 1), 0, 'progress');
  const notifications = source.notifications && typeof source.notifications === 'object' ? source.notifications : {};
  const widget = source.widget && typeof source.widget === 'object' ? source.widget : {};
  const bool = (object, key, fallback) => typeof object[key] === 'boolean' ? object[key] : fallback;
  return {
    ...base, theme: choice('theme', ['system', 'light', 'dark']), language: choice('language', ['es', 'en']),
    currency: choice('currency', CURRENCIES), weekStartsOn: choice('weekStartsOn', [0, 1, 6]),
    monthStartsOn: Number.isInteger(source.monthStartsOn) && source.monthStartsOn >= 1 && source.monthStartsOn <= 31 ? source.monthStartsOn : 1,
    calendarView: choice('calendarView', ['month', 'week', 'agenda']), calendarSort: choice('calendarSort', ['time', 'type', 'title']),
    homeOrder: [...order, ...HOME_SECTIONS.filter(id => !order.includes(id))],
    hiddenHomeSections: Array.isArray(source.hiddenHomeSections) ? [...new Set(source.hiddenHomeSections.filter(id => HOME_SECTIONS.includes(id)))] : [],
    notifications: {
      enabled: bool(notifications, 'enabled', false), reminders: bool(notifications, 'reminders', true),
      medication: bool(notifications, 'medication', true), capture: bool(notifications, 'capture', false),
      captureTime: /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(notifications.captureTime) ? notifications.captureTime : '20:00',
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
