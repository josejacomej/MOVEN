const pad = value => String(value).padStart(2, '0');
const stamp = date => `${String(date.getFullYear()).padStart(4, '0')}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;

export function validReminderDate(day) {
  if (typeof day !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return false;
  const date = new Date(`${day}T12:00:00Z`);
  return Number.isFinite(date.valueOf()) && date.toISOString().slice(0, 10) === day;
}

function localMinute(date, time) {
  if (!validReminderDate(date) || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time ?? '')) return null;
  const value = new Date(`${date}T${time}:00`);
  // A daylight-saving gap must not silently move the requested wall-clock time.
  return Number.isFinite(value.valueOf()) && stamp(value) === `${date}T${time}` ? value : null;
}

export function minimumReminderMoment(now) {
  const minute = typeof now === 'string' ? now.slice(0, 16) : '';
  const current = localMinute(minute.slice(0, 10), minute.slice(11));
  if (!current) return null;
  current.setMinutes(current.getMinutes() + 1);
  const iso = stamp(current);
  return { date: iso.slice(0, 10), time: iso.slice(11), iso };
}

/** Existing historical dates are retained only when the schedule is unchanged. */
export function validateReminderSchedule({ date, time, now, original = null }) {
  if (!validReminderDate(date)) return { valid: false, reason: 'date' };
  if (!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time ?? '')) return { valid: false, reason: 'time' };
  if (!localMinute(date, time)) return { valid: false, reason: 'time' };
  const minimum = minimumReminderMoment(now);
  if (!minimum) return { valid: false, reason: 'clock' };
  const unchanged = !!original && date === original.date && time === original.time;
  if (!unchanged && `${date}T${time}` < minimum.iso) return { valid: false, reason: 'past' };
  return { valid: true, historical: unchanged && `${date}T${time}` < minimum.iso };
}

export function reminderFormBounds({ date, time, now, original = null }) {
  const minimum = minimumReminderMoment(now);
  if (!minimum) return { dateMin: '', timeMin: '' };
  const unchangedHistorical = original && date === original.date && time === original.time && `${date}T${time}` < minimum.iso;
  return {
    dateMin: unchangedHistorical ? original.date : minimum.date,
    timeMin: !unchangedHistorical && date === minimum.date ? minimum.time : '',
  };
}
