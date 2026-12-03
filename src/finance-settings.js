export const SUPPORTED_CURRENCIES = ['USD', 'EUR', 'COP', 'MXN', 'PEN', 'ARS', 'GBP'];

export function normalizeCurrency(value, fallback = 'USD') {
  return SUPPORTED_CURRENCIES.includes(value) ? value : fallback;
}

// Records created before currency settings existed were stored in US cents.
export function recordCurrency(record) {
  return normalizeCurrency(record?.currency);
}

const iso = (date) => date.toISOString().slice(0, 10);
const startDay = (value) => Math.min(31, Math.max(1, Math.trunc(Number(value)) || 1));

function monthStart(month, startsOn) {
  const date = new Date(`${month}-01T12:00:00Z`);
  if (Number.isNaN(date.valueOf()) || date.toISOString().slice(0, 7) !== month) throw new RangeError('Invalid month');
  const limit = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate();
  date.setUTCDate(Math.min(startDay(startsOn), limit));
  return iso(date);
}

export function shiftFinancialMonth(month, amount) {
  const date = new Date(`${month}-01T12:00:00Z`);
  date.setUTCMonth(date.getUTCMonth() + amount);
  return date.toISOString().slice(0, 7);
}

export function financialPeriodForMonth(month, monthStartsOn = 1) {
  const start = monthStart(month, monthStartsOn);
  const nextStart = monthStart(shiftFinancialMonth(month, 1), monthStartsOn);
  const last = new Date(`${nextStart}T12:00:00Z`);
  last.setUTCDate(last.getUTCDate() - 1);
  return { key: month, start, end: iso(last), nextStart };
}

export function financialPeriod(day, monthStartsOn = 1) {
  const month = day.slice(0, 7);
  if (day.length === 7) return financialPeriodForMonth(month, monthStartsOn);
  const date = new Date(`${day}T12:00:00Z`);
  if (Number.isNaN(date.valueOf()) || iso(date) !== day) throw new RangeError('Invalid date');
  const key = day < monthStart(month, monthStartsOn) ? shiftFinancialMonth(month, -1) : month;
  return financialPeriodForMonth(key, monthStartsOn);
}

export function periodLabel(day, settings = {}, locale = 'es-EC') {
  const period = financialPeriod(day, settings.monthStartsOn);
  const formatter = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
  if (startDay(settings.monthStartsOn) === 1) {
    return new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${period.start}T12:00:00Z`));
  }
  return `${formatter.format(new Date(`${period.start}T12:00:00Z`))} – ${formatter.format(new Date(`${period.end}T12:00:00Z`))}`;
}
