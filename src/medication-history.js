import { medicationOccurrencesForDay, medicationIntervalHours, createMedicationTiming, anchorMedicationTiming } from './medication-schedule.js';
import { normalizeMedicationType } from './medication-types.js';

const doseKey = (id, date, time) => `${id}|${date}|${time}`;
const recorded = status => status === 'taken' || status === 'omitted';

export function timingForMedicationEdit(start,timing,original,today) {
  if (original && start >= today && original.start <= today && original.start < start && medicationIntervalHours(timing) && timing.frequency === original.frequency && timing.timing.anchorTime === original.timing?.anchorTime) {
    // A name, instruction or presentation edit must keep the running cadence,
    // especially for ten-hour intervals which rotate through the clock.
    const first=medicationOccurrencesForDay(original,start)[0];
    if (first?.at) return createMedicationTiming(timing.frequency,{anchorTime:first.time,anchorAt:first.at.toISOString()});
  }
  return anchorMedicationTiming(start,timing,original);
}

export function medicationScheduleForDay(record, day) {
  if (!record || record.archived || record.deleted || record.cancelled || record.canceled || record.completed) return undefined;
  return record.schedules.findLast(schedule => schedule.start <= day && (!schedule.end || schedule.end >= day));
}

export function medicationDosesForDay(state, day, locale = 'es-EC') {
  return (state.medication ?? []).flatMap(record => {
    if (record.archived || record.deleted || record.cancelled || record.canceled || record.completed) return [];
    const schedule = medicationScheduleForDay(record, day);
    const rows = new Map((schedule ? medicationOccurrencesForDay(schedule, day, locale) : []).map(({time,context}) => [time, {
      id:record.id, name:schedule.name, dose:schedule.dose, medicationType:normalizeMedicationType(schedule.medicationType),
      time,context,date:day,status:state.medicationLog?.[doseKey(record.id,day,time)] ?? 'pending',
    }]));
    // Confirmed/skipped occurrences are immutable snapshots. An edit replaces
    // pending slots, while already recorded doses keep their original details.
    for (const [key, snapshot] of Object.entries(record.doseSnapshots ?? {})) {
      const [date,time] = key.split('|');
      const status = state.medicationLog?.[doseKey(record.id,date,time)];
      if (date !== day || !recorded(status)) continue;
      const existing = rows.get(time);
      rows.set(time,{name:snapshot.name,dose:snapshot.dose,id:record.id,medicationType:normalizeMedicationType(snapshot.medicationType),time,date,status,context:'',historical:!existing});
    }
    return [...rows.values()];
  }).sort((a,b) => a.time.localeCompare(b.time) || a.name.localeCompare(b.name,locale));
}

export function rememberRecordedDoses(state, record, fromDay) {
  const prefix = `${record.id}|`;
  for (const [key,status] of Object.entries(state.medicationLog ?? {})) {
    if (!key.startsWith(prefix) || !recorded(status)) continue;
    const [,day,time] = key.split('|');
    if (day < fromDay || record.doseSnapshots?.[`${day}|${time}`]) continue;
    const schedule = medicationScheduleForDay(record, day);
    if (!schedule) continue;
    record.doseSnapshots ??= {};
    record.doseSnapshots[`${day}|${time}`] = {name:schedule.name,dose:schedule.dose,medicationType:normalizeMedicationType(schedule.medicationType)};
  }
}

export function applyMedicationSchedule(state, {id,schedule,today,originalStart}) {
  const next = structuredClone(state);
  const record = next.medication.find(item => item.id === id);
  if (!record) { next.medication.push({id,schedules:[structuredClone(schedule)]}); return next; }
  rememberRecordedDoses(next,record,schedule.start);
  // Moving a future edit removes that future version, but never removes today's
  // effective schedule when scheduling a change for a later date.
  record.schedules = record.schedules.filter(previous => previous.start !== schedule.start && !(originalStart > today && previous.start === originalStart));
  record.schedules.push(structuredClone(schedule));
  record.schedules.sort((a,b) => a.start.localeCompare(b.start));
  for(const[key,status]of Object.entries(next.medicationLog ?? {})){
    if(status!=='pending'||!key.startsWith(`${id}|`))continue;
    const [,day,time]=key.split('|');
    const effective=medicationScheduleForDay(record,day);
    if(!effective||!medicationOccurrencesForDay(effective,day).some(entry=>entry.time===time))delete next.medicationLog[key];
  }
  return next;
}

export function changeMedicationDoseStatus(state, {id,day,time,status}) {
  const entry = medicationDosesForDay(state,day).find(row => row.id === id && row.time === time);
  if (!entry || (entry.historical && status !== 'pending')) return null;
  const next = structuredClone(state);
  const record = next.medication.find(item => item.id === id);
  const key = doseKey(id,day,time), snapshotKey = `${day}|${time}`;
  if (status === 'pending') {
    delete next.medicationLog[key];
    if (record.doseSnapshots) delete record.doseSnapshots[snapshotKey];
  } else {
    next.medicationLog[key] = status;
    record.doseSnapshots ??= {};
    record.doseSnapshots[snapshotKey] = {name:entry.name,dose:entry.dose,medicationType:entry.medicationType};
  }
  return next;
}
