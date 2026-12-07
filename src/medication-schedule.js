// A schedule describes the user's own instructions; MOVEN never chooses a dose.
export const MEDICATION_INTERVAL_HOURS = [4, 6, 8, 10, 12];
export const MEDICATION_FREQUENCIES = ['custom', 'daily', ...MEDICATION_INTERVAL_HOURS.map(hours => `every${hours}h`), 'wake-sleep', 'after-meals'];
export const MEDICATION_MEALS = ['breakfast', 'lunch', 'dinner'];
const isTime = time => typeof time === 'string' && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time);
const minutes = time => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));
const clock = value => `${String(Math.floor(value / 60)).padStart(2, '0')}:${String(value % 60).padStart(2, '0')}`;
const uniqueTimes = times => Array.isArray(times) && times.length > 0 && times.length <= 1440 && times.every(isTime) && new Set(times).size === times.length;
const plain = value => !!value && typeof value === 'object' && !Array.isArray(value);
const isInstant = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value) && Number.isFinite(Date.parse(value)) && new Date(value).toISOString() === value;

export function medicationIntervalHours(scheduleOrFrequency) {
  const frequency = typeof scheduleOrFrequency === 'string' ? scheduleOrFrequency : scheduleOrFrequency?.frequency;
  const match = typeof frequency === 'string' ? /^every(4|6|8|10|12)h$/.exec(frequency) : null;
  return match ? Number(match[1]) : 0;
}

export function createMedicationTiming(frequency = 'custom', timing = {}, times = []) {
  if (!MEDICATION_FREQUENCIES.includes(frequency) || !plain(timing)) return null;
  let resolved;
  let config;
  if (frequency === 'custom') {
    if (!uniqueTimes(times)) return null;
    resolved = times;
    config = {};
  } else if (frequency === 'daily') {
    if (!isTime(timing.time)) return null;
    resolved = [timing.time];
    config = { time: timing.time };
  } else if (medicationIntervalHours(frequency)) {
    if (!isTime(timing.anchorTime) || (timing.anchorAt !== undefined && !isInstant(timing.anchorAt))) return null;
    const hours = medicationIntervalHours(frequency);
    // This is a portable clock preview for older readers. Actual occurrences
    // continue from the anchor; a 10-hour cadence does not reset every day.
    resolved = Array.from({ length: Math.ceil(24 / hours) }, (_, index) => clock((minutes(timing.anchorTime) + index * hours * 60) % 1440));
    config = { anchorTime: timing.anchorTime, ...(timing.anchorAt !== undefined ? { anchorAt: timing.anchorAt } : {}) };
  } else if (frequency === 'wake-sleep') {
    if (!isTime(timing.wakeTime) || !isTime(timing.sleepTime)) return null;
    resolved = [timing.wakeTime, timing.sleepTime];
    config = { wakeTime: timing.wakeTime, sleepTime: timing.sleepTime };
  } else {
    if (!Array.isArray(timing.meals) || !timing.meals.length || timing.meals.length > 3) return null;
    const meals = [];
    for (const entry of timing.meals) {
      if (!plain(entry) || !MEDICATION_MEALS.includes(entry.meal) || !isTime(entry.time) || !Number.isInteger(entry.delayMinutes) || entry.delayMinutes < 0 || entry.delayMinutes > 180 || minutes(entry.time) + entry.delayMinutes >= 1440 || meals.some(meal => meal.meal === entry.meal)) return null;
      meals.push({ meal: entry.meal, time: entry.time, delayMinutes: entry.delayMinutes });
    }
    resolved = meals.map(meal => clock(minutes(meal.time) + meal.delayMinutes));
    config = { meals: meals.toSorted((a, b) => MEDICATION_MEALS.indexOf(a.meal) - MEDICATION_MEALS.indexOf(b.meal)) };
  }
  if (!uniqueTimes(resolved)) return null;
  return { frequency, timing: config, times: resolved.toSorted() };
}

export function validateMedicationTiming(schedule) {
  if (!plain(schedule) || !uniqueTimes(schedule.times)) return false;
  // Version 3 recorded explicit daily times and no frequency metadata.
  if (schedule.frequency === undefined) return schedule.timing === undefined;
  const result = createMedicationTiming(schedule.frequency, schedule.timing ?? {}, schedule.times);
  if (result?.timing.anchorAt) {
    const localReference = Date.parse(`${schedule.start}T${result.timing.anchorTime}:00.000Z`);
    // A real phone timezone can shift the first dose across a date boundary,
    // but the stored instant must still belong to the declared starting dose.
    if (!Number.isFinite(localReference) || Math.abs(Date.parse(result.timing.anchorAt) - localReference) > 24 * 60 * 60 * 1000) return false;
  }
  return !!result && JSON.stringify(result.times) === JSON.stringify(schedule.times.toSorted());
}

export function anchorMedicationTiming(start, result, previous) {
  if (!result || !medicationIntervalHours(result)) return result;
  // An unchanged future schedule keeps its original UTC anchor even after travel.
  const preserved = previous?.frequency === result.frequency && previous.start === start && previous.timing?.anchorTime === result.timing.anchorTime && isInstant(previous.timing?.anchorAt) ? previous.timing.anchorAt : null;
  const local = new Date(`${start}T${result.timing.anchorTime}:00`);
  if (!preserved && (!Number.isFinite(local.valueOf()) || `${String(local.getHours()).padStart(2, '0')}:${String(local.getMinutes()).padStart(2, '0')}` !== result.timing.anchorTime)) return null;
  return createMedicationTiming(result.frequency, { ...result.timing, anchorAt: preserved ?? local.toISOString() });
}

export function normalizeMedicationSchedule(schedule) {
  if (schedule.frequency === undefined && uniqueTimes(schedule.times)) {
    schedule.frequency = 'custom';
    schedule.timing ??= {};
  }
  return schedule;
}

export function medicationFrequencyLabel(schedule, language = 'es') {
  const en = language.startsWith('en');
  const hours = medicationIntervalHours(schedule);
  if (hours) return en ? `Every ${hours} hours` : `Cada ${hours} horas`;
  return ({ custom: en ? 'Custom times' : 'Horas personalizadas', daily: en ? 'Once a day' : 'Una vez al día', 'wake-sleep': en ? 'On waking and at bedtime' : 'Al despertar y al dormir', 'after-meals': en ? 'After meals' : 'Después de las comidas' })[schedule.frequency ?? 'custom'] ?? '';
}

function localDay(day) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day ?? '')) return null;
  const date = new Date(`${day}T00:00:00`);
  return Number.isFinite(date.valueOf()) && date.getFullYear() === Number(day.slice(0, 4)) && date.getMonth() + 1 === Number(day.slice(5, 7)) && date.getDate() === Number(day.slice(8)) ? date : null;
}

export function medicationOccurrencesForDay(schedule, day, language = 'es') {
  if (!schedule || day < schedule.start || (schedule.end && day > schedule.end) || !localDay(day)) return [];
  const en = language.startsWith('en');
  const hours = medicationIntervalHours(schedule);
  if (hours) {
    if (!isTime(schedule.timing?.anchorTime)) return [];
    const anchored = schedule.timing.anchorAt !== undefined;
    if (anchored && !isInstant(schedule.timing.anchorAt)) return [];
    const anchor = new Date(anchored ? schedule.timing.anchorAt : `${schedule.start}T${schedule.timing.anchorTime}:00`);
    const beginning = localDay(day);
    const end = new Date(beginning.getFullYear(), beginning.getMonth(), beginning.getDate() + 1);
    if (!Number.isFinite(anchor.valueOf()) || (!anchored && `${String(anchor.getHours()).padStart(2, '0')}:${String(anchor.getMinutes()).padStart(2, '0')}` !== schedule.timing.anchorTime)) return [];
    const interval = hours * 60 * 60 * 1000;
    const first = Math.max(0, Math.ceil((beginning - anchor) / interval));
    const entries = [];
    for (let instant = anchor.valueOf() + first * interval; instant < end; instant += interval) {
      const date = new Date(instant);
      // Keep the absolute instant: a repeated local time during fall-back has
      // two possible epochs, and reconstructing HH:mm would choose the first.
      entries.push({ time: `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`, context: medicationFrequencyLabel(schedule, language), at: date });
    }
    return entries;
  }
  const labels = new Map();
  if (schedule.frequency === 'wake-sleep') {
    labels.set(schedule.timing?.wakeTime, en ? 'On waking' : 'Al despertar');
    labels.set(schedule.timing?.sleepTime, en ? 'At bedtime' : 'Al dormir');
  } else if (schedule.frequency === 'after-meals') {
    const names = en ? { breakfast: 'After breakfast', lunch: 'After lunch', dinner: 'After dinner' } : { breakfast: 'Después del desayuno', lunch: 'Después del almuerzo', dinner: 'Después de la cena' };
    for (const meal of schedule.timing?.meals ?? []) if (isTime(meal.time)) labels.set(clock(minutes(meal.time) + meal.delayMinutes), names[meal.meal] ?? '');
  }
  const occurrences = [...new Set(schedule.times ?? [])].filter(isTime).toSorted().map(time => {
    const occurrence = { time, context: labels.get(time) ?? '' };
    if (schedule.frequency !== 'wake-sleep') return occurrence;
    const slot = time === schedule.timing.sleepTime ? 'sleep' : 'wake';
    const date = localDay(day);
    // The bedtime belongs to this personal day, even when the estimated clock
    // time falls after midnight. The alert has a real date; its key stays on day.
    if (slot === 'sleep' && schedule.timing.sleepTime <= schedule.timing.wakeTime) date.setDate(date.getDate() + 1);
    date.setHours(Number(time.slice(0, 2)), Number(time.slice(3)), 0, 0);
    return { ...occurrence, slot, flexible: true, at: date };
  });
  return schedule.frequency==='wake-sleep' ? occurrences.sort((a,b)=>a.at-b.at) : occurrences;
}
