export const MAX_EVENT_ALERTS = 10;
export const MAX_EVENT_OFFSET_MINUTES = 365 * 24 * 60;
const validTime = value => typeof value === 'string' && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value);
const dayISO = date => [date.getFullYear(),String(date.getMonth()+1).padStart(2,'0'),String(date.getDate()).padStart(2,'0')].join('-');

/** Strict constructor for user input/backups. Missing legacy alerts remain disabled. */
export function createEventAlerts(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value) || typeof value.enabled !== 'boolean' || !validTime(value.time) || !Array.isArray(value.offsets) || value.offsets.length > MAX_EVENT_ALERTS) return null;
  if (value.offsets.some(offset => !Number.isInteger(offset) || offset < 0 || offset > MAX_EVENT_OFFSET_MINUTES)) return null;
  const offsets = [...new Set(value.offsets)].sort((a,b)=>b-a);
  if (value.enabled && !offsets.length) return null;
  return {enabled:value.enabled,time:value.time,offsets};
}

export function normalizeEventAlerts(value) {
  return createEventAlerts(value?.alerts ?? value) ?? {enabled:false,time:'09:00',offsets:[]};
}

export function eventAlertSignature(event) {
  return JSON.stringify([event?.date,event?.time||'',event?.title||'',normalizeEventAlerts(event)]);
}

/** Whole-day offsets keep the chosen local clock time across DST boundaries. */
export function calendarEventAlerts(event) {
  const alerts=normalizeEventAlerts(event);
  if (!alerts.enabled || !/^\d{4}-\d{2}-\d{2}$/.test(event?.date??'')) return [];
  const time=event.time || alerts.time;
  if (!validTime(time)) return [];
  const base=new Date(`${event.date}T${time}:00`);
  if (!Number.isFinite(base.valueOf()) || dayISO(base)!==event.date || `${String(base.getHours()).padStart(2,'0')}:${String(base.getMinutes()).padStart(2,'0')}`!==time) return [];
  return alerts.offsets.flatMap(offsetMinutes=>{
    const at=new Date(base);
    if (offsetMinutes%1440===0) {
      at.setDate(at.getDate()-offsetMinutes/1440);
      // Do not silently move a chosen local time through a daylight-saving gap.
      if(at.getHours()!==base.getHours()||at.getMinutes()!==base.getMinutes())return [];
    }
    else at.setTime(at.valueOf()-offsetMinutes*60000);
    if (!Number.isFinite(at.valueOf())) return [];
    return [{at,offsetMinutes,date:dayISO(at),time:`${String(at.getHours()).padStart(2,'0')}:${String(at.getMinutes()).padStart(2,'0')}`}];
  });
}
