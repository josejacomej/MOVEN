import { normalizeMedicationType, medicationPresentation } from './medication-types.js';

// Local wall-clock dates deliberately avoid UTC day boundaries.
export const NOTIFICATION_OWNER = 'moven-v1';
export const NOTIFICATION_HORIZON_DAYS = 90;
export const NOTIFICATION_ID_MIN = 1000000000;
const MAX_NOTIFICATIONS = 450;

export const dayISO = date => [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-');

export function localScheduleDate(day, time) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day ?? '') || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time ?? '')) return null;
  const date = new Date(`${day}T${time}:00`);
  // Also reject impossible calendar dates and DST gaps instead of silently moving an alarm.
  if (!Number.isFinite(date.valueOf()) || dayISO(date) !== day || `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}` !== time) return null;
  return date;
}

function idFor(key, used) {
  let value = 2166136261;
  for (const char of key) value = Math.imul(value ^ char.charCodeAt(0), 16777619) >>> 0;
  let id = NOTIFICATION_ID_MIN + value % 1000000000;
  while (used.has(id)) id = NOTIFICATION_ID_MIN + (id + 1 - NOTIFICATION_ID_MIN) % 1000000000;
  used.add(id);
  return id;
}

export function ownsNotification(notification) {
  return notification?.extra?.owner === NOTIFICATION_OWNER || (Number.isInteger(notification?.id) && notification.id >= NOTIFICATION_ID_MIN && notification.id < 2000000000);
}

function inactive(record) {
  return !record || record.completed || record.cancelled || record.canceled || record.archived || record.deleted;
}

export function activeMedicationSchedule(record, day) {
  if (inactive(record)) return null;
  return (record.schedules ?? []).filter(schedule => typeof schedule.start === 'string' && schedule.start <= day && (!schedule.end || schedule.end >= day))
    .sort((a, b) => a.start.localeCompare(b.start)).at(-1) ?? null;
}

export function buildNotificationPlan(state, settings, now = new Date(), options = {}) {
  const notifications = [];
  const end = new Date(now.getFullYear(), now.getMonth(), now.getDate() + (options.horizonDays ?? NOTIFICATION_HORIZON_DAYS), 12);
  const until = dayISO(end);
  const preferences = settings?.notifications ?? {};
  // Permission is an explicit input; saved preference never implies OS permission.
  if (!preferences.enabled || options.permission !== 'granted' || !Number.isFinite(now.valueOf())) return { notifications, until, truncated: false };
  const en = settings.language === 'en';
  const candidates = [];
  const add = (kind, key, day, time, title, body, route, extra = {}, smallIcon = 'ic_stat_moven') => {
    const at = localScheduleDate(day, time);
    if (!at || at <= now) return;
    candidates.push({ title, body, channelId: `moven-${kind}`, schedule: { at, allowWhileIdle: true },
      // Capacitor 9 defaults to asking for exact-alarm access. MOVEN never asks for that privilege.
      isExactNotification: false, isExactMandatory: false, smallIcon,
      extra: { owner: NOTIFICATION_OWNER, kind, key, route, date: day, time, ...extra } });
  };
  if (preferences.reminders !== false) {
    for (const record of state.reminders ?? []) {
      if (inactive(record)) continue;
      add('reminders', record.id, record.date, record.time, record.title || (en ? 'Reminder' : 'Recordatorio'),
        en ? 'Open MOVEN to review your reminder.' : 'Abre MOVEN para revisar tu recordatorio.', 'reminders', { recordId: record.id });
    }
  }
  for (let offset = 0; offset < (options.horizonDays ?? NOTIFICATION_HORIZON_DAYS); offset++) {
    const day = dayISO(new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset, 12));
    if (preferences.medication !== false) for (const record of state.medication ?? []) {
      const schedule = activeMedicationSchedule(record, day);
      if (!schedule) continue;
      const medicationType = normalizeMedicationType(schedule.medicationType);
      const presentation = medicationPresentation(medicationType, en ? 'en' : 'es');
      const occurrence = presentation.occurrence.toLowerCase();
      for (const time of new Set(schedule.times ?? [])) {
        const key = [record.id, day, time].join('|');
        const status = state.medicationLog?.[key];
        if (status && status !== 'pending') continue;
        add('medication', key, day, time, schedule.name || (en ? 'Medication' : 'Medicación'),
          [presentation.label, schedule.dose, en ? `Review and record this ${occurrence} in MOVEN.` : `Revisa y registra ${medicationType === 'other' ? 'este' : 'esta'} ${occurrence} en MOVEN.`].filter(Boolean).join(' · '),
          'medication', { recordId: record.id, medicationType }, `ic_medication_${medicationType}`);
      }
    }
    if (preferences.capture) add('capture', `capture|${day}`, day, preferences.captureTime, en ? 'Record your day' : 'Registra tu día',
      en ? 'Take a moment to save a movement, habit or note.' : 'Tómate un momento para guardar un movimiento, hábito o nota.', 'capture');
  }
  candidates.sort((a, b) => a.schedule.at - b.schedule.at || a.extra.key.localeCompare(b.extra.key));
  const used = new Set();
  const maximum = options.maximum ?? MAX_NOTIFICATIONS;
  for (const notification of candidates.slice(0, maximum)) {
    // Content and epoch are part of the identity so edits and time-zone changes replace old alarms.
    notification.id = idFor(JSON.stringify([notification.extra.kind, notification.extra.key, notification.schedule.at.valueOf(), notification.title, notification.body]), used);
    notifications.push(notification);
  }
  return { notifications, until, truncated: candidates.length > maximum };
}

export function shouldDismissDelivered(notification, state, settings) {
  if (!ownsNotification(notification)) return false;
  const { kind, recordId, key } = notification.extra ?? {};
  const preferences = settings?.notifications ?? {};
  if (!preferences.enabled || preferences[kind] === false) return true;
  if (kind === 'reminders') return inactive((state.reminders ?? []).find(record => record.id === recordId));
  if (kind === 'medication') return inactive((state.medication ?? []).find(record => record.id === recordId)) || !!(state.medicationLog?.[key] && state.medicationLog[key] !== 'pending');
  return false;
}

export function deepLinkDestination(value) {
  try {
    const url = new URL(value);
    if (url.protocol !== 'moven:' || url.hostname !== 'app') return null;
    const route = url.pathname.replace(/^\/+|\/+$/g, '');
    return ['today', 'money', 'habits', 'capture'].includes(route) ? route : null;
  } catch { return null; }
}
