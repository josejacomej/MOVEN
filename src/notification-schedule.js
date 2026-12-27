import { normalizeMedicationType, medicationPresentation } from './medication-types.js';
import { medicationOccurrencesForDay } from './medication-schedule.js';
import { calendarEventAlerts, eventAlertSignature } from './calendar-alerts.js';
import { creditPayments } from './credit-payments.js';

// Local wall-clock dates deliberately avoid UTC day boundaries.
export const NOTIFICATION_OWNER = 'moven-v1';
export const NOTIFICATION_HORIZON_DAYS = 90;
export const NOTIFICATION_ID_MIN = 1000000000;
const MAX_NOTIFICATIONS = 450;
export const TEST_NOTIFICATION_ID = 1999999999;
export const IOS_NOTIFICATION_LIMIT = 63;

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
  // Keep the last 100 ids free for diagnostic notifications.
  const range = 999999900;
  let id = NOTIFICATION_ID_MIN + value % range;
  while (used.has(id)) id = NOTIFICATION_ID_MIN + (id + 1 - NOTIFICATION_ID_MIN) % range;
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

export function captureNotificationTimes(preferences = {}) {
  if (preferences.captureMode !== 'interval') return /^([01]\d|2[0-3]):[0-5]\d$/.test(preferences.captureTime ?? '') ? [preferences.captureTime] : [];
  const every = Number(preferences.captureEveryHours);
  const valid = value => /^([01]\d|2[0-3]):[0-5]\d$/.test(value ?? '');
  if (!Number.isInteger(every) || every < 1 || every > 12 || !valid(preferences.captureStart) || !valid(preferences.captureEnd)) return [];
  const minutes = time => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
  const start = minutes(preferences.captureStart), end = minutes(preferences.captureEnd);
  if (end <= start) return [];
  const times = [];
  for (let minute = start; minute <= end; minute += every * 60) times.push(`${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`);
  return times;
}

export function buildNotificationPlan(state, settings, now = new Date(), options = {}) {
  const notifications = [];
  const platform = options.platform === 'ios' ? 'ios' : 'android';
  const horizonDays = Number.isInteger(options.horizonDays) ? Math.max(0, Math.min(NOTIFICATION_HORIZON_DAYS, options.horizonDays)) : NOTIFICATION_HORIZON_DAYS;
  const end = new Date(now.getFullYear(), now.getMonth(), now.getDate() + horizonDays, 12);
  const until = dayISO(end);
  const preferences = settings?.notifications ?? {};
  // Permission is an explicit input; saved preference never implies OS permission.
  if (!preferences.enabled || options.permission !== 'granted' || !Number.isFinite(now.valueOf())) return { notifications, until, truncated: false };
  const en = settings.language === 'en';
  const candidates = [];
  const exact = platform === 'android' && preferences.exactEnabled === true && options.exactPermission === 'granted';
  const add = (kind, key, day, time, title, body, route, extra = {}, smallIcon = 'ic_stat_moven', instant = null) => {
    const at = instant instanceof Date ? instant : localScheduleDate(day, time);
    if (!at || !Number.isFinite(at.valueOf()) || at <= now) return;
    candidates.push({ title, body, schedule: platform === 'android' ? { at, allowWhileIdle: true } : { at },
      ...(platform === 'android' ? { channelId: `moven-${kind}`, isExactNotification: exact, isExactMandatory: false, smallIcon } : { threadIdentifier: `moven-${kind}` }),
      extra: { owner: NOTIFICATION_OWNER, kind, key, route, date: day, time, ...extra } });
  };
  if (preferences.reminders !== false) {
    for (const record of state.reminders ?? []) {
      if (inactive(record)) continue;
      add('reminders', record.id, record.date, record.time, record.title || (en ? 'Reminder' : 'Recordatorio'),
        en ? 'Open MOVEN to review your reminder.' : 'Abre MOVEN para revisar tu recordatorio.', 'reminders', { recordId: record.id });
    }
  }
  if (preferences.calendar !== false) for (const record of state.calendarEvents ?? []) {
    if (inactive(record)) continue;
    for (const alert of calendarEventAlerts(record)) {
      if (alert.date >= until) continue;
      const prefix = alert.date === record.date ? (en ? 'Today' : 'Hoy') : alert.offsetMinutes === 1440 ? (en ? 'Tomorrow' : 'Mañana') : (en ? 'Upcoming event' : 'Próximo evento');
      add('calendar', `${record.id}|${alert.offsetMinutes}`, alert.date, alert.time,
        `${prefix}: ${record.title || (en ? 'Event' : 'Evento')}`,
        `${record.date}${record.time ? ` · ${record.time}` : en ? ' · All day' : ' · Todo el día'}`,
        'calendar', {recordId:record.id,eventDate:record.date,offsetMinutes:alert.offsetMinutes,eventSignature:eventAlertSignature(record)}, 'ic_stat_moven', alert.at);
    }
  }
  const lastDue = new Date(end); lastDue.setDate(lastDue.getDate() + 1);
  if (preferences.credit !== false) for (const payment of creditPayments(state, { from: dayISO(now), to: dayISO(lastDue) })) {
      const dueDate = payment.date;
      for (const leadDays of [1, 0]) {
        const date = new Date(`${dueDate}T12:00:00`);
        date.setDate(date.getDate() - leadDays);
        const day = dayISO(date);
        if (day >= until) continue;
        const prefix = leadDays ? (en ? 'Tomorrow' : 'Mañana') : (en ? 'Today' : 'Hoy');
        add('credit', `${payment.accountId}|${dueDate}|${leadDays}`, day, '09:00',
          `${en ? 'Card payment' : 'Pilas: pago de tarjeta'} · ${payment.name}`,
          en ? `${prefix} is your payment date (${dueDate}). Review the amount due with your bank and record the payment in MOVEN.`
            : `${prefix} es tu fecha de pago (${dueDate}). Revisa el monto con tu banco y registra el pago en MOVEN.`,
          'money', { recordId: payment.accountId, dueDate, leadDays, creditSignature: payment.signature });
      }
  }
  // Yesterday's logical bedtime may be estimated after midnight today.
  for (let offset = horizonDays > 0 ? -1 : 0; offset < horizonDays; offset++) {
    const day = dayISO(new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset, 12));
    if (preferences.medication !== false) for (const record of state.medication ?? []) {
      const schedule = activeMedicationSchedule(record, day);
      if (!schedule) continue;
      const medicationType = normalizeMedicationType(schedule.medicationType);
      const presentation = medicationPresentation(medicationType, en ? 'en' : 'es');
      const occurrence = presentation.occurrence.toLowerCase();
      for (const { time, context, at } of medicationOccurrencesForDay(schedule, day, en ? 'en' : 'es')) {
        const key = [record.id, day, time].join('|');
        const status = state.medicationLog?.[key];
        if (status && status !== 'pending') continue;
        add('medication', key, day, time, schedule.name || (en ? 'Medication' : 'Medicación'),
          [presentation.label, context, schedule.dose, en ? `Review and record this ${occurrence} in MOVEN.` : `Revisa y registra ${medicationType === 'other' ? 'este' : 'esta'} ${occurrence} en MOVEN.`].filter(Boolean).join(' · '),
          'medication', { recordId: record.id, medicationType }, `ic_medication_${medicationType}`, at);
      }
    }
    if (offset >= 0 && preferences.capture) for (const time of captureNotificationTimes(preferences)) add('capture', `capture|${day}|${time}`, day, time, en ? 'Record your day' : 'Pilas, registra tu día',
      en ? 'Take a moment to save a transaction, habit or note.' : '¿Tienes algo por anotar, ñaño? Guarda un movimiento, hábito o nota cuando puedas.', 'capture');
  }
  candidates.sort((a, b) => a.schedule.at - b.schedule.at || a.extra.key.localeCompare(b.extra.key));
  const used = new Set();
  const platformLimit = platform === 'ios' ? IOS_NOTIFICATION_LIMIT : MAX_NOTIFICATIONS;
  const maximum = Number.isInteger(options.maximum) ? Math.max(0, Math.min(platformLimit, options.maximum)) : platformLimit;
  for (const notification of candidates.slice(0, maximum)) {
    // Content and epoch are part of the identity so edits and time-zone changes replace old alarms.
    notification.id = idFor(JSON.stringify([notification.extra.kind, notification.extra.key, notification.schedule.at.valueOf(), notification.title, notification.body, notification.isExactNotification ?? null]), used);
    notifications.push(notification);
  }
  const truncated = candidates.length > maximum;
  return { notifications, until: truncated ? notifications.at(-1)?.extra.date ?? dayISO(now) : until, horizonUntil: until, scheduledThrough: notifications.at(-1)?.schedule.at.toISOString() ?? '', truncated, maximum, platform };
}

export function shouldDismissDelivered(notification, state, settings) {
  if (!ownsNotification(notification)) return false;
  const { kind, recordId, key } = notification.extra ?? {};
  const preferences = settings?.notifications ?? {};
  if (!preferences.enabled || preferences[kind] === false) return true;
  if (kind === 'reminders') return inactive((state.reminders ?? []).find(record => record.id === recordId));
  if (kind === 'calendar') {
    const record=(state.calendarEvents??[]).find(record=>record.id===recordId);
    return inactive(record) || !calendarEventAlerts(record).some(alert=>alert.offsetMinutes===notification.extra.offsetMinutes) || eventAlertSignature(record)!==notification.extra.eventSignature;
  }
  if (kind === 'credit') {
    const dueDate = notification.extra.dueDate;
    return !creditPayments(state, { from: dueDate, to: dueDate }).some(payment => payment.accountId === recordId && payment.signature === notification.extra.creditSignature);
  }
  if (kind === 'medication') {
    const record=(state.medication ?? []).find(record => record.id === recordId);
    if(inactive(record)||!!(state.medicationLog?.[key]&&state.medicationLog[key]!=='pending'))return true;
    const [,day,time]=String(key??'').split('|');
    if(!day||!time)return false;
    const schedule=activeMedicationSchedule(record,day);
    if(!schedule||!medicationOccurrencesForDay(schedule,day).some(entry=>entry.time===time))return true;
    return notification.title!==schedule.name || (notification.extra.medicationType&&notification.extra.medicationType!==normalizeMedicationType(schedule.medicationType));
  }
  return false;
}

export function deepLinkDestination(value) {
  try {
    const url = new URL(value);
    if (url.protocol !== 'moven:' || url.hostname !== 'app') return null;
    const route = url.pathname.replace(/^\/+|\/+$/g, '');
    return ['today', 'money', 'habits', 'capture', 'medication', 'gym', 'nutrition', 'reminders', 'calendar'].includes(route) ? route : null;
  } catch { return null; }
}
