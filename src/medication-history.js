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
    const rows = new Map((schedule ? medicationOccurrencesForDay(schedule, day, locale) : []).map(({time,context,slot,flexible,at}) => [time, {
      id:record.id, name:schedule.name, dose:schedule.dose, medicationType:normalizeMedicationType(schedule.medicationType),
      time,context,date:day,status:state.medicationLog?.[doseKey(record.id,day,time)] ?? 'pending',
      ...(slot ? {slot,flexible} : {}), ...(at ? {estimatedAt:at.toISOString()} : {}),
    }]));
    // Confirmed/skipped occurrences are immutable snapshots. An edit replaces
    // pending slots, while already recorded doses keep their original details.
    for (const [key, snapshot] of Object.entries(record.doseSnapshots ?? {})) {
      const [date,time] = key.split('|');
      const status = state.medicationLog?.[doseKey(record.id,date,time)];
      if (date !== day || !recorded(status)) continue;
      const existing = rows.get(time);
      rows.set(time,{...existing,name:snapshot.name,dose:snapshot.dose,id:record.id,medicationType:normalizeMedicationType(snapshot.medicationType),time,date,status,context:snapshot.context ?? existing?.context ?? '',historical:!existing,
        ...(snapshot.slot ? {slot:snapshot.slot,flexible:true} : {}),
        ...(snapshot.estimatedAt ? {estimatedAt:snapshot.estimatedAt} : {}),
        ...(snapshot.actualAt ? {actualAt:snapshot.actualAt,approximate:snapshot.approximate === true} : {}),
      });
    }
    return [...rows.values()];
  }).sort((a,b) => {
    const moment = row => row.estimatedAt ? Date.parse(row.estimatedAt) : new Date(`${row.date}T${row.time}:00`).valueOf();
    return moment(a)-moment(b) || a.time.localeCompare(b.time) || a.name.localeCompare(b.name,locale);
  });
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

export function changeMedicationDoseStatus(state, {id,day,time,status,actualAt,approximate=false}) {
  if (!['taken','omitted','pending'].includes(status)) return null;
  if (actualAt !== undefined && (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(actualAt) || !Number.isFinite(Date.parse(actualAt)) || new Date(actualAt).toISOString() !== actualAt)) return null;
  if (typeof approximate !== 'boolean') return null;
  const entry = medicationDosesForDay(state,day).find(row => row.id === id && row.time === time);
  if (!entry) return null;
  const next = structuredClone(state);
  const record = next.medication.find(item => item.id === id);
  const key = doseKey(id,day,time), snapshotKey = `${day}|${time}`;
  if (status === 'pending') {
    delete next.medicationLog[key];
    if (record.doseSnapshots) delete record.doseSnapshots[snapshotKey];
  } else {
    next.medicationLog[key] = status;
    record.doseSnapshots ??= {};
    record.doseSnapshots[snapshotKey] = {name:entry.name,dose:entry.dose,medicationType:entry.medicationType,
      ...(entry.context ? {context:entry.context} : {}), ...(entry.slot ? {slot:entry.slot} : {}),
      ...(entry.estimatedAt ? {estimatedAt:entry.estimatedAt} : {}),
      ...(status==='taken' && (actualAt ?? entry.actualAt) ? {actualAt:actualAt ?? entry.actualAt,approximate:actualAt ? approximate : entry.approximate === true} : {}),
    };
  }
  return next;
}

const shiftDay = (day, amount) => {
  const date = new Date(`${day}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + amount);
  return date.toISOString().slice(0,10);
};

// Pagination is lazy: old unfinished days remain reachable without generating
// an unbounded backlog in Hoy, the widget or the notification planner.
export function previousPendingMedicationDoses(state, today, {limit=20,offset=0,locale='es-EC'}={}) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(today) || !Number.isInteger(limit) || limit<1 || !Number.isInteger(offset) || offset<0) return [];
  const reference=new Date(`${today}T12:00:00Z`);
  if(!Number.isFinite(reference.valueOf())||reference.toISOString().slice(0,10)!==today)return [];
  const first=(state.medication ?? []).filter(record=>!record.archived&&!record.deleted&&!record.cancelled&&!record.canceled&&!record.completed).flatMap(record=>(record.schedules ?? []).map(schedule=>schedule.start)).sort()[0];
  if (!first || first>=today) return [];
  const result=[];let skipped=0;
  for(let day=shiftDay(today,-1);day>=first;day=shiftDay(day,-1)) {
    for(const entry of medicationDosesForDay(state,day,locale).filter(row=>row.status==='pending')) {
      if(skipped++<offset)continue;
      result.push(entry);if(result.length>=limit)return result;
    }
    if(day==='0000-01-01')break;
  }
  return result;
}

export function medicationActualTimeInput(entry,now=new Date()) {
  const date=new Date(entry?.actualAt ?? now);
  if(!Number.isFinite(date.valueOf()))return '';
  return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}T${String(date.getHours()).padStart(2,'0')}:${String(date.getMinutes()).padStart(2,'0')}`;
}

export function medicationEstimatedLabel(entry,locale='es-EC') {
  const date=new Date(entry?.estimatedAt??NaN);
  return Number.isFinite(date.valueOf()) ? new Intl.DateTimeFormat(locale,{dateStyle:'short',timeStyle:'short'}).format(date) : entry?.time??'';
}

export function validateMedicationActualTime(value,now=new Date(),previousAt) {
  if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d$/.test(value))return null;
  const previous=new Date(previousAt??NaN);
  // Editing an unrelated field during a fall-back hour must retain which of
  // the two real instants was originally recorded for the repeated local time.
  if(Number.isFinite(previous.valueOf())&&previous<=now&&medicationActualTimeInput({actualAt:previous.toISOString()})===value)return previous.toISOString();
  const date=new Date(`${value}:00`);
  if(!Number.isFinite(date.valueOf())||medicationActualTimeInput({actualAt:date.toISOString()})!==value||date>now)return null;
  return date.toISOString();
}
