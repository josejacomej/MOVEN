import { medicationTypes, normalizeMedicationType, medicationIcon, medicationPresentation } from './medication-types.js';
import { MEDICATION_FREQUENCIES, MEDICATION_MEALS, createMedicationTiming, anchorMedicationTiming, normalizeMedicationSchedule, medicationOccurrencesForDay, medicationFrequencyLabel, medicationIntervalHours } from './medication-schedule.js';
import { medicationScheduleForDay, medicationDosesForDay, applyMedicationSchedule, changeMedicationDoseStatus, timingForMedicationEdit, previousPendingMedicationDoses, medicationEstimatedLabel } from './medication-history.js';
import { registerMedicationHistoryEditor } from './medication-dose-ui.js';
import { MAX_EVENT_ALERTS, createEventAlerts, normalizeEventAlerts } from './calendar-alerts.js';
import { creditPayments } from './credit-payments.js';

const doseKey = (id, date, time) => [id, date, time].join('|');
const midnight = (date) => new Date(`${date}T00:00:00Z`);
const iso = (date) => date.toISOString().slice(0, 10);
const isTime = (time) => /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time);

function isDay(day) {
  return /^\d{4}-\d{2}-\d{2}$/.test(day) && !Number.isNaN(midnight(day).valueOf()) && iso(midnight(day)) === day;
}

function shiftDate(day, amount) {
  const date = midnight(day);
  date.setUTCDate(date.getUTCDate() + amount);
  return iso(date);
}

function shiftMonth(day, amount) {
  const date = midnight(day);
  const selected = date.getUTCDate();
  date.setUTCDate(1);
  date.setUTCMonth(date.getUTCMonth() + amount);
  const limit = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate();
  date.setUTCDate(Math.min(selected, limit));
  return iso(date);
}

export function weekStart(day, startsOn = 1) {
  const first = [0, 1, 6].includes(Number(startsOn)) ? Number(startsOn) : 1;
  return shiftDate(day, -((midnight(day).getUTCDay() - first + 7) % 7));
}

export function sortCalendarEntries(entries, sort = 'time', locale = 'es-EC') {
  const title = (a, b) => a.title.localeCompare(b.title, locale);
  const time = (a, b) => (a.time ?? '').localeCompare(b.time ?? '');
  const type = (a, b) => a.kind.localeCompare(b.kind);
  const primary = sort === 'title' ? title : sort === 'type' ? type : time;
  return [...entries].sort((a, b) => primary(a, b) || time(a, b) || type(a, b) || title(a, b));
}

export function scheduleForDay(medication, day) {
  return medicationScheduleForDay(medication,day);
}

export function ensureMedicationState(state) {
  for (const medication of state.medication ?? []) {
    for (const schedule of medication.schedules ?? []) {
      schedule.medicationType = normalizeMedicationType(schedule.medicationType);
      normalizeMedicationSchedule(schedule);
    }
  }
  return state;
}

export function medicationDoseList(state, day, locale = 'es-EC') {
  return medicationDosesForDay(state,day,locale);
}

export function seedPlanning(today) {
  const yesterday = shiftDate(today, -1);
  const earlier = shiftDate(today, -2);
  const medicationId = 'moven-medication-example';
  return {
    medication: [{ id: medicationId, schedules: [{
      start: shiftDate(today, -4), name: 'Medicación diaria', dose: 'Toma habitual', medicationType: 'pill', times: ['09:00', '20:30'],
    }] }],
    medicationLog: {
      [doseKey(medicationId, yesterday, '09:00')]: 'taken',
      [doseKey(medicationId, yesterday, '20:30')]: 'taken',
      [doseKey(medicationId, earlier, '20:30')]: 'omitted',
    },
    calendarEvents: [
      { id: 'moven-calendar-market', title: 'Visita al mercado', date: today, time: '11:30', important: false, notes: 'Llevar las bolsas de tela.' },
      { id: 'moven-calendar-class', title: 'Entrega del proyecto', date: shiftDate(today, 3), time: '15:00', important: true, notes: 'Revisar los archivos antes de la entrega.' },
    ],
  };
}

export function registerPlanning(app) {
  const { esc, icon, nav } = app;
  const t = (es, en) => app.t ? app.t(es, en) : es;
  const settings = () => app.settings ?? app.state.settings ?? {};
  const opening = (name, label, params = {}) => `<button class="btn btn-secondary" type="button" ${nav(name, params)}>${icon('plus', 16)} ${label}</button>`;
  const cancel = () => `<button class="btn btn-text" type="button" data-action="planning-back">${t('Cancelar', 'Cancel')}</button>`;
  const formActions = (save) => `<div class="form-actions">${cancel()}<button class="btn btn-primary" type="submit">${save}</button></div>`;
  ensureMedicationState(app.state);
  app.medicationIcon = medicationIcon;
  app.medicationPresentation = (type) => medicationPresentation(type, t('es', 'en'));
  let medicationSaving = false;
  async function persistMedication(next,message) {
    if (app.commitState) return app.commitState(next,message);
    // Standalone module hosts may provide only save(). The application uses the
    // durable commitState path above and publishes state after successful I/O.
    const before=app.state; app.state=next;
    try { if (await app.save(message) === false) {app.state=before;return false;} return true; }
    catch {app.state=before;return false;}
  }

  function doseList(day) {
    return medicationDoseList(app.state, day, app.locale ?? 'es-EC');
  }

  app.medicationDoses = doseList;
  app.pendingMedicationDoses = () => doseList(app.today).filter((entry) => entry.status === 'pending');
  app.previousPendingMedicationDoses = options => previousPendingMedicationDoses(app.state,app.today,{locale:app.locale??'es-EC',...options});
  app.action('planning-back', () => app.back());
  app.saveMedicationDose = async ({ id, time, day, status, actualAt, approximate=false }) => {
    if (medicationSaving) return false;
    if (!(status === 'taken' || status === 'omitted' || status === 'pending') || !isDay(day) || day > app.today || !isTime(time)) return false;
    const entry = doseList(day).find(row => row.id === id && row.time === time);
    const next = changeMedicationDoseStatus(app.state,{id,time,day,status,actualAt,approximate});
    if (!entry || !next) return false;
    const presentation = app.medicationPresentation(entry.medicationType);
    medicationSaving=true;
    try {
      const saved=await persistMedication(next,status === 'taken' ? presentation.confirmedLabel : status === 'omitted' ? t('Registro marcado como omitido', 'Medication marked as skipped') : entry.historical ? t('Registro deshecho', 'Record undone') : t('Registro marcado como pendiente', 'Medication marked as pending'));
      return saved;
    } finally {medicationSaving=false;}
  };
  registerMedicationHistoryEditor(app);
  app.action('medication-status', async ({id,time,day,status}) => {
    const entry=doseList(day).find(row=>row.id===id&&row.time===time);
    if(!entry)return;
    // Older pending doses ask what really happened; confirming today records now.
    if(day<app.today&&status==='taken'){app.go('medication-dose-edit',{id,time,day});return;}
    const moment=new Date(app.now??Date.now());
    const actualAt=status==='taken'&&Number.isFinite(moment.valueOf())?moment.toISOString():undefined;
    if(await app.saveMedicationDose({id,time,day,status,actualAt}))app.render();
  });

  function doseRow(entry, actions) {
    const presentation = app.medicationPresentation(entry.medicationType);
    const actual = entry.actualAt ? `${t('Hora real','Actual time')}: ${new Intl.DateTimeFormat(app.locale ?? 'es-EC',{dateStyle:'short',timeStyle:'short'}).format(new Date(entry.actualAt))}${entry.approximate?t(' (aproximada)',' (approximate)'):''}` : entry.status==='taken' ? t('Hora real no registrada','Actual time not recorded') : '';
    const info = [entry.flexible||entry.date!==app.today?`${t('Jornada','Personal day')}: ${app.date(entry.date)}`:'',entry.flexible?`${t('Aviso estimado','Estimated alert')}: ${medicationEstimatedLabel(entry,app.locale??'es-EC')}`:entry.time, entry.context, presentation.label, entry.dose,actual].filter(Boolean).join(' · ');
    const update = (status, label, style) => `<button type="button" class="btn ${style}" data-action="medication-status"
      data-id="${esc(entry.id)}" data-day="${esc(entry.date)}" data-time="${esc(entry.time)}" data-status="${status}"
      aria-label="${esc(`${label}: ${entry.name}, ${entry.time}`)}">${label}</button>`;
    return `<article class="planning-dose">
      <div class="planning-dose-main">
        <span class="leading aqua">${medicationIcon(entry.medicationType, 21)}</span>
        <span class="row-copy"><strong class="row-title">${esc(entry.name)}</strong><span class="row-meta">${esc(info)}</span></span>
        <span class="planning-status ${entry.status}">${({ pending: presentation.pendingLabel, taken: presentation.takenLabel, omitted: presentation.omittedLabel })[entry.status]}</span>
      </div>
      <div class="planning-dose-actions">${actions ? entry.status === 'pending'
        ? update('omitted', t('Omitir', 'Skip'), 'btn-text') + update('taken', presentation.confirmLabel, 'btn-secondary')
        : update('pending', entry.historical ? t('Deshacer registro','Undo record') : t('Volver a pendiente', 'Mark pending'), 'btn-text') : ''}<button class="btn btn-text" type="button" ${nav('medication-dose-edit',{id:entry.id,day:entry.date,time:entry.time})}>${entry.status==='pending'?t('Registrar otra hora','Log another time'):t('Corregir registro','Correct entry')}</button></div>
    </article>`;
  }

  function medicationOverview() {
    const today = doseList(app.today);
    const progress = today.filter((entry) => entry.status === 'taken').length;
    return `<section>${app.heading(t('Medicación de hoy', 'Today’s medication'), today.length ? t(`${progress} de ${today.length} confirmadas`, `${progress} of ${today.length} confirmed`) : '')}
      ${today.length ? `<div class="list-card planning-doses">${today.map((entry) => doseRow(entry, true)).join('')}</div>`
        : app.empty('pill', t('Hoy no tienes medicación programada', 'No medication scheduled today'), t('Agrega un horario diario para verlo en Hoy.', 'Add a daily schedule to see it in Today.'))}</section>
      ${previousPendingSection(0,5)}
      <section>${app.heading(t('Horarios diarios', 'Daily schedules'))}
        ${app.state.medication.length ? `<div class="list-card">${app.state.medication.map((item) => {
          const current = scheduleForDay(item, app.today);
          const later = item.schedules.at(-1);
          const upcoming=item.schedules.filter(schedule=>schedule.start>app.today);
          const schedule = current ?? later;
          const visibleDay = current ? app.today : schedule.start;
          const visibleTimes = medicationOccurrencesForDay(schedule, visibleDay, app.locale ?? 'es-EC').map(entry => entry.time);
          const nextAnchor = schedule.timing?.anchorAt ? new Date(schedule.timing.anchorAt) : null;
          const firstDose = nextAnchor && Number.isFinite(nextAnchor.valueOf()) ? new Intl.DateTimeFormat(app.locale ?? 'es-EC', { dateStyle: 'medium', timeStyle: 'short' }).format(nextAnchor) : '';
          const scheduleLabel = `${medicationFrequencyLabel(schedule, t('es', 'en'))} · ${visibleTimes.length ? visibleTimes.join(t(' y ', ' and ')) : firstDose ? `${t('Primera toma', 'First dose')}: ${firstDose}` : t('Sin tomas en esta fecha', 'No doses on this date')}`;
          const change = current && upcoming.length ? ` · ${t('Cambio desde', 'Changes from')} ${app.date(upcoming[0].start)}` : schedule.start > app.today ? ` · ${t('Desde', 'From')} ${app.date(schedule.start)}` : '';
          return `<button class="list-row" type="button" ${nav('medication-edit', { id: item.id })}>
            <span class="leading aqua">${medicationIcon(schedule.medicationType, 21)}</span><span class="row-copy">
              <strong class="row-title">${esc(schedule.name)}</strong><span class="row-meta">${esc(app.medicationPresentation(schedule.medicationType).label)} · ${esc(scheduleLabel + change)}</span>
            </span>${icon('chevron-right', 17)}</button>${upcoming.filter(change=>change!==schedule).map(change=>`<button type="button" class="btn btn-text" ${nav('medication-edit',{id:item.id,scheduleStart:change.start})}>${esc(t('Ver cambio programado','View scheduled change'))}: ${esc(app.date(change.start))} · ${esc(change.name)}</button>`).join('')}`;
        }).join('')}</div>` : app.empty('clock', t('Aún no tienes horarios', 'No schedules yet'), t('Usa Nuevo horario para programar tu medicación diaria.', 'Use New schedule to plan your daily medication.'))}</section>
      <p class="planning-hint">${icon('bell', 16)} <span>${t('Consulta tu medicación pendiente en Hoy. Configura los avisos en Ajustes.', 'Check your pending medication in Today. Configure alerts in Settings.')}</span></p>`;
  }

  function previousPendingSection(offset=0,limit=20) {
    const rows=app.previousPendingMedicationDoses({limit:limit+1,offset});
    if(!rows.length)return '';
    return `<section>${app.heading(t('Pendientes de jornadas anteriores','Pending from earlier days'))}<p class="planning-hint">${t('Siguen aquí hasta que registres lo que ocurrió o los marques como omitidos. No son tomas adicionales.','They remain until you record what happened or mark them as skipped. They are not extra doses.')}</p><div class="list-card planning-doses">${rows.slice(0,limit).map(entry=>doseRow(entry,true)).join('')}</div><div class="form-actions">${offset?`<button class="btn btn-text" type="button" ${nav('medication',{tab:'pending',offset:Math.max(0,offset-20)})}>${t('Anteriores','Previous')}</button>`:''}${rows.length>limit?`<button class="btn btn-secondary" type="button" ${nav('medication',{tab:'pending',offset:offset+limit})}>${t('Ver más pendientes','View more pending')}</button>`:''}</div></section>`;
  }

  function medicationHistory(end) {
    const days = Array.from({ length: 7 }, (_, index) => shiftDate(end, -index));
    const first = app.state.medication.map((item) => item.schedules[0].start).sort()[0];
    const earlier = first && first < days[6];
    const later = end < app.today;
    const start = app.date(days[6]);
    const last = app.date(end);
    return `<section>${app.heading(t('Historial de medicación', 'Medication history'))}<button class="btn btn-secondary" type="button" ${nav('medication-dose-pick')}>${icon('plus',16)} ${t('Añadir una toma olvidada','Add a missed dose')}</button>
      <div class="planning-stepper"><button class="icon-btn" type="button" aria-label="${t('Siete días anteriores', 'Previous seven days')}"
        data-action="medication-view" data-tab="history" data-end="${shiftDate(end, -7)}" ${earlier ? '' : 'disabled'}>${icon('chevron-left', 19)}</button>
        <strong>${esc(`${start} – ${last}`)}</strong>
        <button class="icon-btn" type="button" aria-label="${t('Siete días siguientes', 'Next seven days')}"
        data-action="medication-view" data-tab="history" data-end="${shiftDate(end, 7)}" ${later ? '' : 'disabled'}>${icon('chevron-right', 19)}</button></div>
      <div class="planning-history stack">${days.map((day) => {
        const entries = doseList(day);
        if (!entries.length) return '';
        return `<section class="planning-history-day"><h3>${day === app.today ? t('Hoy', 'Today') : esc(app.date(day, 'full'))}</h3>
          <div class="list-card planning-doses">${entries.map((entry) => doseRow(entry, false)).join('')}</div></section>`;
      }).join('') || app.empty('history', t('Sin medicación en estas fechas', 'No medication on these dates'), t('La medicación diaria programada aparece aquí.', 'Scheduled daily medication appears here.'))}</div>
    </section>`;
  }

  app.register('medication', ({ tab, end,offset }) => {
    const history = tab === 'history';
    const previous = tab === 'pending';
    const pageOffset=Number.isSafeInteger(Number(offset))&&Number(offset)>=0?Number(offset):0;
    const endDate = isDay(end) && end <= app.today ? end : app.today;
    return app.page({
      title: t('Medicación', 'Medication'),
      subtitle: t('Horarios y seguimiento de medicación.', 'Medication schedules and tracking.'),
      actions: opening('medication-new', t('Nuevo horario', 'New schedule')),
      body: `<div class="stack planning-medication">
        <div class="segment" role="group" aria-label="${t('Vistas de medicación', 'Medication views')}">
          <button type="button" data-action="medication-view" data-tab="today" aria-pressed="${!history&&!previous}">${t('Medicación de hoy', 'Today’s medication')}</button>
          <button type="button" data-action="medication-view" data-tab="history" aria-pressed="${history}">${t('Historial', 'History')}</button>
        </div>${history ? medicationHistory(endDate) : previous ? previousPendingSection(pageOffset)||app.empty('pill',t('No quedan pendientes anteriores','No earlier pending doses'),'') : medicationOverview()}
      </div>`,
    });
  });
  app.action('medication-view', ({ tab, end }) => app.go('medication', { tab, end }, { replace: true }));

  function timeField(value, index, disabled = false) {
    return `<div class="planning-time-row"><label class="field"><span class="planning-time-label">${t('Hora', 'Time')} ${index + 1}</span>
      <input type="time" name="times" required value="${esc(value)}" ${disabled ? 'disabled' : ''}></label>
      <button class="icon-btn" type="button" data-action="planning-remove-time" ${disabled ? 'disabled' : ''} aria-label="${t('Quitar hora', 'Remove time')} ${index + 1}">${icon('x', 18)}</button></div>`;
  }

  function timingFields(schedule) {
    const frequency = schedule.frequency ?? 'custom';
    const config = schedule.timing ?? {};
    const anchor = config.anchorAt ? new Date(config.anchorAt) : null;
    const anchorInfo = anchor && Number.isFinite(anchor.valueOf()) ? `<p class="planning-hint">${t('Primera toma guardada, en tu zona actual:', 'Saved first dose, in your current timezone:')} ${esc(new Intl.DateTimeFormat(app.locale ?? 'es-EC', { dateStyle: 'medium', timeStyle: 'short' }).format(anchor))}. ${t('Si conservas la fecha y hora originales, se mantiene ese mismo inicio.', 'Keeping the original date and time preserves that same starting instant.')}</p>` : '';
    const isMode = mode => mode === 'interval' ? !!medicationIntervalHours(frequency) : frequency === mode;
    const field = (label, name, value, group) => `<label class="field"><span>${label}</span><input type="time" name="${name}" value="${esc(value)}" required ${isMode(group) ? '' : 'disabled'}></label>`;
    const panel = (mode, body) => `<div data-medication-frequency-fields="${mode}" ${isMode(mode) ? '' : 'hidden'}>${body}</div>`;
    const meals = config.meals ?? [{ meal: 'breakfast', time: '08:00', delayMinutes: 30 }, { meal: 'lunch', time: '13:00', delayMinutes: 30 }, { meal: 'dinner', time: '19:00', delayMinutes: 30 }];
    const mealNames = { breakfast: t('Desayuno', 'Breakfast'), lunch: t('Almuerzo', 'Lunch'), dinner: t('Cena', 'Dinner') };
    return `<label class="field"><span>${t('Frecuencia', 'Frequency')}</span><select name="frequency" data-medication-frequency>${MEDICATION_FREQUENCIES.map(mode => `<option value="${mode}" ${mode === frequency ? 'selected' : ''}>${esc(medicationFrequencyLabel({ frequency: mode }, t('es', 'en')))}</option>`).join('')}</select></label>
      ${panel('daily', field(t('Hora de la toma', 'Dose time'), 'dailyTime', config.time ?? schedule.times[0] ?? '09:00', 'daily'))}
      ${panel('interval', `${field(t('Hora original de la primera toma', 'Original first dose time'), 'anchorTime', config.anchorTime ?? '06:00', 'interval')}${anchorInfo}<p class="planning-hint">${t('El intervalo continúa durante la noche y entre días, contando desde la primera toma. Al viajar, las horas locales se ajustan para conservarlo.', 'The interval continues overnight and across days, starting from the first dose. When you travel, local times adjust to preserve it.')}</p>`)}
      ${panel('wake-sleep', `<div class="planning-date-fields">${field(t('Aviso al despertar (estimado)', 'Estimated waking alert'), 'wakeTime', config.wakeTime ?? '07:00', 'wake-sleep')}${field(t('Aviso al dormir (estimado)', 'Estimated bedtime alert'), 'sleepTime', config.sleepTime ?? '22:00', 'wake-sleep')}</div><p class="planning-hint">${t('Estas horas solo sirven para los avisos. Confirma cuando realmente lo hagas. Si la hora de dormir es anterior a la de despertar, el aviso queda en la madrugada siguiente y pertenece a la jornada anterior. MOVEN no detecta automáticamente cuándo duermes.', 'These times are only for alerts. Confirm when it actually happens. A bedtime earlier than waking falls on the following morning and belongs to the previous personal day. MOVEN does not detect sleep.')}</p>`)}
      ${panel('after-meals', `<div class="medication-meal-times">${MEDICATION_MEALS.map(meal => {
        const chosen = meals.find(entry => entry.meal === meal);
        const active = frequency === 'after-meals';
        return `<fieldset class="medication-meal"><legend><label class="planning-checkbox"><input type="checkbox" name="meal-${meal}-enabled" data-medication-meal ${chosen ? 'checked' : ''} ${active ? '' : 'disabled'}><span>${mealNames[meal]}</span></label></legend><div class="planning-date-fields"><label class="field"><span>${t('Hora de la comida', 'Meal time')}</span><input type="time" name="meal-${meal}-time" value="${esc(chosen?.time ?? ({ breakfast: '08:00', lunch: '13:00', dinner: '19:00' })[meal])}" required ${active && chosen ? '' : 'disabled'}></label><label class="field"><span>${t('Minutos después', 'Minutes after')}</span><input type="number" name="meal-${meal}-delay" min="0" max="180" step="1" value="${chosen?.delayMinutes ?? 30}" required ${active && chosen ? '' : 'disabled'}></label></div></fieldset>`;
      }).join('')}</div><p class="planning-hint">${t('Los avisos usan estas horas, aunque no registres la comida. Selecciona al menos una y ajusta los minutos según tus indicaciones.', 'Alerts use these times, even if you do not log a meal. Select at least one and set the minutes according to your instructions.')}</p>`)}
      ${panel('custom', `<fieldset class="planning-times"><legend>${t('Horas programadas', 'Scheduled times')}</legend><div class="planning-time-fields">${schedule.times.map((value, index) => timeField(value, index, frequency !== 'custom')).join('')}</div><button class="btn btn-text" type="button" data-action="planning-add-time" ${frequency === 'custom' ? '' : 'disabled'}>${icon('plus', 16)} ${t('Añadir hora', 'Add time')}</button></fieldset>`)}
      <p class="medication-schedule-preview" data-medication-preview role="status" aria-live="polite">${esc(medicationPreview(schedule,schedule.start,schedule))}</p>`;
  }

  function medicationPreview(timing,start,previous) {
    if (!timing) return t('Completa horarios distintos y válidos para ver el resumen.','Enter valid, distinct times to see the summary.');
    if (!medicationIntervalHours(timing)) return `${medicationFrequencyLabel(timing,t('es','en'))} · ${timing.times.join(' · ')}`;
    const anchored=isDay(start) && timingForMedicationEdit(start,timing,previous,app.today);
    if (!anchored) return t('Revisa la fecha y la primera hora.','Check the date and first time.');
    const first=start < app.today ? app.today : start;
    const upcoming=[];
    for(let offset=0;offset<4&&upcoming.length<4;offset++){
      const day=shiftDate(first,offset);
      for(const entry of medicationOccurrencesForDay({start,...anchored},day))upcoming.push(`${app.date(day)} ${entry.time}`);
    }
    return `${medicationFrequencyLabel(timing,t('es','en'))} · ${upcoming.slice(0,4).join(' · ')}`;
  }

  function timingFromData(data) {
    const frequency = data.get('frequency') || 'custom';
    const timing = frequency === 'daily' ? { time: data.get('dailyTime') }
      : medicationIntervalHours(frequency) ? { anchorTime: data.get('anchorTime') }
        : frequency === 'wake-sleep' ? { wakeTime: data.get('wakeTime'), sleepTime: data.get('sleepTime') }
          : frequency === 'after-meals' ? { meals: MEDICATION_MEALS.filter(meal => data.has(`meal-${meal}-enabled`)).map(meal => ({ meal, time: data.get(`meal-${meal}-time`), delayMinutes: !data.get(`meal-${meal}-delay`) ? NaN : Number(data.get(`meal-${meal}-delay`)) })) } : {};
    return createMedicationTiming(frequency, timing, data.getAll('times'));
  }

  function refreshTimingForm(form) {
    if (!form) return;
    const frequency = form.elements.namedItem('frequency').value;
    for (const panel of form.querySelectorAll('[data-medication-frequency-fields]')) {
      const active = panel.dataset.medicationFrequencyFields === 'interval' ? !!medicationIntervalHours(frequency) : panel.dataset.medicationFrequencyFields === frequency;
      panel.hidden = !active;
      for (const input of panel.querySelectorAll('input, button')) input.disabled = !active;
      if (active && frequency === 'after-meals') for (const meal of panel.querySelectorAll('.medication-meal')) {
        const enabled = meal.querySelector('[data-medication-meal]').checked;
        for (const input of meal.querySelectorAll('input:not([type="checkbox"])')) input.disabled = !enabled;
      }
    }
    const fields = form.querySelector('.planning-time-fields');
    if (frequency === 'custom' && fields) indexTimeFields(fields);
    const result = timingFromData(new FormData(form));
    const preview = form.querySelector('[data-medication-preview]');
    const id=form.elements.namedItem('id')?.value;
    const original=form.elements.namedItem('originalStart')?.value;
    const previous=app.state.medication.find(item=>item.id===id)?.schedules.find(schedule=>schedule.start===original);
    if (preview) preview.textContent = medicationPreview(result,form.elements.namedItem('start')?.value,previous);
  }

  function medicationForm(medication,selectedStart) {
    const schedule = medication?.schedules.find(item=>item.start===selectedStart) ?? scheduleForDay(medication,app.today) ?? medication?.schedules.at(-1) ?? { name: '', dose: '', medicationType: 'pill', frequency: 'daily', timing: { time: '09:00' }, times: ['09:00'], start: app.today };
    const earliest = app.today;
    const start = schedule.start < earliest ? earliest : schedule.start;
    return app.page({
      title: medication ? t('Editar horario', 'Edit schedule') : t('Nuevo horario', 'New schedule'),
      subtitle: medication ? t('Aplica los cambios desde hoy o desde una fecha futura. Las tomas ya registradas conservan sus datos originales.', 'Apply changes from today or a future date. Recorded doses keep their original details.') : t('Elige las horas según las indicaciones de tu tratamiento.', 'Set times according to your treatment instructions.'),
      body: `<form class="card form-grid planning-form" data-form="planning-medication">
        <input type="hidden" name="id" value="${esc(medication?.id ?? '')}">
        <input type="hidden" name="originalStart" value="${esc(medication ? schedule.start : '')}">
        <label class="field"><span>${t('Nombre de la medicación', 'Medication name')}</span><input name="name" type="text" maxlength="90" required value="${esc(schedule.name)}" placeholder="${t('Ej. Medicación diaria', 'E.g. Daily medication')}"></label>
        <fieldset class="medication-type-fieldset"><legend>${t('Tipo de medicación', 'Medication type')}</legend><div class="medication-type-options">${medicationTypes.map(({ type, es, en }) => `<label class="medication-type-option"><input type="radio" name="medicationType" value="${type}" ${normalizeMedicationType(schedule.medicationType) === type ? 'checked' : ''} required><span>${medicationIcon(type, 29)}<strong>${esc(t(es, en))}</strong></span></label>`).join('')}</div></fieldset>
        <label class="field"><span>${t('Indicaciones', 'Instructions')} <small>${t('(opcional)', '(optional)')}</small></span><input name="dose" type="text" maxlength="120" value="${esc(schedule.dose)}" placeholder="${t('Indicaciones que quieres recordar', 'Instructions you want to remember')}"></label>
        <label class="field"><span>${medication?t('Aplicar cambios desde','Apply changes from'):t('Fecha de inicio', 'Start date')}</span><input name="start" type="date" min="${earliest}" required value="${esc(start)}"></label>
        ${timingFields({...schedule,start})}${formActions(t('Guardar horario', 'Save schedule'))}
      </form>`,
    });
  }

  function indexTimeFields(container) {
    const rows = [...container.querySelectorAll('.planning-time-row')];
    rows.forEach((row, index) => {
      row.querySelector('.planning-time-label').textContent = `${t('Hora', 'Time')} ${index + 1}`;
      const button = row.querySelector('button');
      button.setAttribute('aria-label', `${t('Quitar hora', 'Remove time')} ${index + 1}`);
      button.disabled = rows.length === 1;
    });
  }

  app.register('medication-new', () => medicationForm());
  app.register('medication-edit', ({ id,scheduleStart }) => {
    const item = app.state.medication.find((medication) => medication.id === id);
    return item ? medicationForm(item,scheduleStart) : app.page({ title: t('Horario no disponible', 'Schedule unavailable'), body: app.empty('pill', t('Horario no disponible', 'Schedule unavailable'), t('Vuelve a Medicación para ver tus horarios.', 'Return to Medication to view your schedules.')) });
  });
  app.action('planning-add-time', (_, button) => {
    const container = button.closest('fieldset').querySelector('.planning-time-fields');
    if (container.childElementCount >= 24) return app.toast(t('Puedes programar hasta 24 horas distintas.', 'You can schedule up to 24 different times.'));
    container.insertAdjacentHTML('beforeend', timeField('', container.childElementCount));
    indexTimeFields(container);
    refreshTimingForm(button.closest('form'));
    container.lastElementChild.querySelector('input').focus();
  });
  app.action('planning-remove-time', (_, button) => {
    const form = button.closest('form');
    const row = button.closest('.planning-time-row');
    const container = row.parentElement;
    if (container.childElementCount <= 1) return;
    const focusTarget = row.nextElementSibling ?? row.previousElementSibling;
    row.remove();
    indexTimeFields(container);
    refreshTimingForm(form);
    focusTarget.querySelector('input').focus();
  });
  app.form('planning-medication', async (data,form) => {
    if (medicationSaving) return false;
    const name = data.get('name').trim();
    const dose = data.get('dose').trim();
    const start = data.get('start');
    let timing = timingFromData(data);
    const id = data.get('id');
    const item = app.state.medication.find((medication) => medication.id === id);
    if (id && !item) return;
    const originalStart=data.get('originalStart') || (item ? (scheduleForDay(item,app.today) ?? item.schedules.at(-1)).start : '');
    const original=item?.schedules.find(entry=>entry.start===originalStart);
    if(item&&!original){app.toast(t('Este horario cambió. Vuelve a abrirlo antes de guardar.','This schedule changed. Reopen it before saving.'));return false;}
    const minimum = app.today;
    if (!name || !isDay(start) || start < minimum || !timing) {
      app.toast(t('Revisa el nombre, la fecha y las horas. No repitas horas; después de comidas el aviso debe quedar dentro del mismo día.', 'Check the name, date and times. Avoid duplicate times; after-meal alerts must remain within the same day.'));
      return;
    }
    timing = timingForMedicationEdit(start, timing, original, app.today);
    if (!timing) {
      app.toast(t('La primera hora no existe en esa fecha por el cambio de horario. Elige otra hora.', 'The first time does not exist on that date due to a clock change. Choose another time.'));
      return;
    }
    const schedule = { name, dose, start, medicationType: normalizeMedicationType(data.get('medicationType')), ...timing };
    const next=applyMedicationSchedule(app.state,{id:id||app.id(),schedule,today:app.today,originalStart});
    medicationSaving=true;
    const submit=form?.querySelector('[type="submit"]'); if(submit)submit.disabled=true;
    try {
      const saved=await persistMedication(next,t('Horario guardado', 'Schedule saved'));
      if(saved)app.go('medication', {}, { replace: true });
      return saved;
    } finally {medicationSaving=false;if(submit?.isConnected)submit.disabled=false;}
  });

  app.calendarEntries = (day) => {
    const chosenEvents = app.state.calendarEvents.filter((entry) => entry.date === day).map((entry) => ({
      id: entry.id, title: entry.title, time: entry.time, description: entry.notes, date: day,
      detail: entry.important ? t('Fecha importante', 'Important date') : t('Evento', 'Event'), kind: 'event', route: 'event-edit', params: { id: entry.id },
    }));
    const chosenReminders = app.state.reminders.filter((entry) => entry.date === day).map((entry) => ({
      id: entry.id, title: entry.title, time: entry.time, date: day,
      detail: entry.completed ? t('Recordatorio completado', 'Completed reminder') : t('Recordatorio', 'Reminder'), kind: 'reminder', route: 'reminder-edit', params: { id: entry.id },
    }));
    const chosenRoutines = app.state.routines.filter((entry) => entry.date === day).map((entry) => {
      const session = app.state.sessions.find((candidate) => candidate.routineId === entry.id && candidate.date === day);
      return {
        id: entry.id, title: entry.title, time: entry.time ?? '', date: day,
        detail: session ? t('Rutina completada', 'Completed routine') : t('Rutina de Gym', 'Gym routine'), kind: 'routine',
        route: session ? 'session-detail' : 'session-new', params: { id: session?.id ?? entry.id },
      };
    });
    const chosenPayments = creditPayments(app.state, { from: day, to: day }).map(payment => ({
      id: payment.id, title: payment.name, time: '', date: day,
      detail: t('Fecha de pago de tarjeta','Card payment date'), kind: 'credit', route: 'record-detail',
      params: { collection: 'accounts', id: payment.accountId },
    }));
    return sortCalendarEntries([...chosenEvents, ...chosenReminders, ...chosenRoutines, ...chosenPayments], settings().calendarSort, app.locale ?? 'es-EC');
  };

  const calendarStyle = {
    event: { icon: 'calendar', tint: 'indigo' },
    reminder: { icon: 'bell', tint: 'rose' },
    routine: { icon: 'dumbbell', tint: 'orange' },
    credit: { icon: 'wallet', tint: 'mint' },
  };

  function eventRow(entry, view) {
    const glyph = calendarStyle[entry.kind];
    const detail = [entry.time || t('Todo el día', 'All day'), entry.detail].join(' · ');
    const params = entry.kind === 'event' ? { ...entry.params, view } : entry.params;
    return `<button class="list-row planning-calendar-entry" type="button" ${nav(entry.route, params)}>
      <span class="leading ${glyph.tint}">${icon(glyph.icon, 19)}</span><span class="row-copy">
      <strong class="row-title">${esc(entry.title)}</strong><span class="row-meta">${esc(detail)}</span>
      ${entry.description ? `<span class="row-meta planning-calendar-note">${esc(entry.description)}</span>` : ''}</span>${icon('chevron-right', 17)}</button>`;
  }

  function calendarDisplay(day, calendarView) {
    const month = day.slice(0, 7);
    const firstDay = `${month}-01`;
    const nextMonth = shiftMonth(firstDay, 1);
    const monthMode = calendarView === 'month';
    const agendaMode = calendarView === 'agenda';
    const firstCell = agendaMode ? day : weekStart(monthMode ? firstDay : day, settings().weekStartsOn);
    const lastCell = agendaMode ? shiftDate(day, 29) : monthMode ? shiftDate(weekStart(shiftDate(nextMonth, -1), settings().weekStartsOn), 6) : shiftDate(firstCell, 6);
    const count = Math.round((midnight(lastCell) - midnight(firstCell)) / 86_400_000) + 1;
    const prev = monthMode ? shiftMonth(day, -1) : shiftDate(day, agendaMode ? -30 : -7);
    const next = monthMode ? shiftMonth(day, 1) : shiftDate(day, agendaMode ? 30 : 7);
    const title = monthMode ? app.date(day, 'month') : `${app.date(firstCell)} – ${app.date(lastCell)}`;
    const choose = (target, view = calendarView) => `data-action="planning-calendar-view" data-day="${target}" data-view="${view}"`;
    return `<section class="card planning-calendar" aria-label="${t('Selector de fechas del calendario', 'Calendar date picker')}">
      <div class="planning-calendar-tabs"><div class="segment" role="group" aria-label="${t('Periodo del calendario', 'Calendar period')}">
        <button type="button" ${choose(day, 'week')} aria-pressed="${calendarView === 'week'}">${t('Semana', 'Week')}</button>
        <button type="button" ${choose(day, 'month')} aria-pressed="${monthMode}">${t('Mes', 'Month')}</button>
        <button type="button" ${choose(day, 'agenda')} aria-pressed="${agendaMode}">${t('Agenda', 'Agenda')}</button>
      </div><button class="btn btn-text" type="button" aria-label="${t('Ir a hoy', 'Go to today')}" ${choose(app.today)}>${t('Hoy', 'Today')}</button></div>
      <div class="planning-stepper">
        <button type="button" class="icon-btn" aria-label="${monthMode ? t('Mes anterior', 'Previous month') : agendaMode ? t('30 días anteriores', 'Previous 30 days') : t('Semana anterior', 'Previous week')}" ${choose(prev)}>${icon('chevron-left', 19)}</button>
        <strong>${esc(title)}</strong>
        <button type="button" class="icon-btn" aria-label="${monthMode ? t('Mes siguiente', 'Next month') : agendaMode ? t('30 días siguientes', 'Next 30 days') : t('Semana siguiente', 'Next week')}" ${choose(next)}>${icon('chevron-right', 19)}</button>
      </div>
      ${agendaMode ? '' : `<div class="planning-calendar-grid">
        ${Array.from({ length: 7 }, (_, index) => {
          const dayIndex = (Number(settings().weekStartsOn ?? 1) + index) % 7;
          const label = new Intl.DateTimeFormat(app.locale ?? 'es-EC', { weekday: 'short', timeZone: 'UTC' }).format(midnight(shiftDate('2026-11-01', dayIndex))).replace('.', '');
          return `<span class="planning-weekday" aria-hidden="true">${esc(label)}</span>`;
        }).join('')}
        ${Array.from({ length: count }, (_, i) => {
          const cell = shiftDate(firstCell, i);
          const entries = app.calendarEntries(cell);
          const kinds = [...new Set(entries.map((entry) => entry.kind))];
          const label = [app.date(cell, 'full'), cell === app.today ? t('hoy', 'today') : '', entries.length ? `${entries.length} ${entries.length === 1 ? t('actividad', 'activity') : t('actividades', 'activities')}` : ''].filter(Boolean).join(', ');
          return `<button type="button" class="planning-day ${monthMode && !cell.startsWith(month) ? 'adjacent' : ''}"
            ${choose(cell)} aria-pressed="${day === cell}" ${cell === app.today ? 'aria-current="date"' : ''}
            aria-label="${esc(label)}"><span>${Number(cell.slice(-2))}</span><span class="planning-day-marks" aria-hidden="true">
            ${kinds.map((kind) => `<i class="${kind}"></i>`).join('')}</span></button>`;
        }).join('')}
      </div>`}
    </section>`;
  }

  app.register('calendar', ({ day, view: viewParam } = {}) => {
    const selected = isDay(day) ? day : app.today;
    const preferred = ['month', 'week', 'agenda'].includes(settings().calendarView) ? settings().calendarView : 'month';
    const view = ['month', 'week', 'agenda'].includes(viewParam) ? viewParam : preferred;
    const agenda = app.calendarEntries(selected);
    const headingLabel = selected === app.today ? t('Agenda de hoy', 'Today’s agenda') : t('Agenda del día', 'Day agenda');
    return app.page({
      title: t('Calendario', 'Calendar'),
      subtitle: t('Fechas importantes, rutinas y recordatorios.', 'Important dates, routines and reminders.'),
      actions: opening('event-new', t('Nuevo evento', 'New event'), { day: selected, view }),
      body: `<div class="stack planning-calendar-page">${calendarDisplay(selected, view)}
        <label class="field"><span>${t('Ordenar actividades', 'Sort activities')}</span><select data-calendar-sort data-day="${selected}" data-view="${view}">
          ${[['time', t('Hora', 'Time')], ['type', t('Tipo', 'Type')], ['title', t('Título', 'Title')]].map(([value, label]) => `<option value="${value}"${value === (settings().calendarSort ?? 'time') ? ' selected' : ''}>${label}</option>`).join('')}
        </select></label>
        ${view === 'agenda' ? agendaList(selected, view) : `<section>${app.heading(headingLabel, app.date(selected, 'full'))}
          ${agenda.length ? `<div class="list-card">${agenda.map((entry) => eventRow(entry, view)).join('')}</div>`
            : app.empty('calendar', t('Día libre', 'Free day'), t('No hay actividades programadas para esta fecha.', 'No activities scheduled for this date.'))}</section>`}
      </div>`,
    });
  });

  function agendaList(start, view) {
    const groups = Array.from({ length: 30 }, (_, index) => shiftDate(start, index)).map((day) => {
      const entries = app.calendarEntries(day);
      return entries.length ? `<section class="planning-agenda-day">${app.heading(app.date(day, 'full'))}<div class="list-card">${entries.map((entry) => eventRow(entry, view)).join('')}</div></section>` : '';
    }).join('');
    return `<section class="stack planning-agenda" aria-label="${t('Agenda de los próximos 30 días', 'Agenda for the next 30 days')}">${app.heading(t('Próximos 30 días', 'Next 30 days'))}${groups || app.empty('calendar', t('Sin actividades', 'No activities'), t('No hay actividades en este período.', 'No activities in this period.'))}</section>`;
  }

  if (typeof document !== 'undefined') document.addEventListener('change', ({ target }) => {
    const medicationForm = target.closest?.('[data-form="planning-medication"]');
    if (medicationForm) {
      refreshTimingForm(medicationForm);
      return;
    }
    if (!target.matches?.('[data-calendar-sort]') || !['time', 'type', 'title'].includes(target.value)) return;
    app.state.settings ??= {};
    app.state.settings.calendarSort = target.value;
    app.go('calendar', { day: target.dataset.day, view: target.dataset.view }, { replace: true });
    app.save();
  });
  if (typeof document !== 'undefined') document.addEventListener('input', ({ target }) => {
    const medicationForm = target.closest?.('[data-form="planning-medication"]');
    if (medicationForm && target.matches?.('input[type="time"], input[type="number"], input[type="date"]')) refreshTimingForm(medicationForm);
  });

  app.action('planning-calendar-view', ({ day, view }) => app.go('calendar', { day, view }, { replace: true }));
  function eventAlertRow(offset=0) {
    const unit=offset%1440===0?'days':offset%60===0?'hours':'minutes';
    const amount=unit==='days'?offset/1440:unit==='hours'?offset/60:offset;
    return `<div class="event-alert-row" data-event-alert-row><label class="field"><span>${t('Anticipación','In advance')}</span><input name="alertAmount" type="number" min="0" max="525600" step="1" required value="${amount}"></label><label class="field"><span>${t('Unidad','Unit')}</span><select name="alertUnit"><option value="days" ${unit==='days'?'selected':''}>${t('días antes','days before')}</option><option value="hours" ${unit==='hours'?'selected':''}>${t('horas antes','hours before')}</option><option value="minutes" ${unit==='minutes'?'selected':''}>${t('minutos antes','minutes before')}</option></select></label><button class="icon-btn" type="button" data-action="event-remove-alert" aria-label="${t('Quitar aviso','Remove alert')}">${icon('trash',18)}</button></div>`;
  }
  function eventAlertFields(event) {
    const alerts=event?normalizeEventAlerts(event):{enabled:true,time:'09:00',offsets:[1440,0]};
    return `<fieldset class="event-alert-fields"><legend>${t('Avisos del evento','Event alerts')}</legend><label class="planning-checkbox"><input type="checkbox" name="eventAlertsEnabled" ${alerts.enabled?'checked':''}><span>${t('Avisarme de este evento','Notify me about this event')}</span></label><div data-event-alert-settings ${alerts.enabled?'':'hidden'}><label class="field" data-event-all-day-time ${event?.time?'hidden':''}><span>${t('Hora de aviso para todo el día','Alert time for all-day events')}</span><input name="eventAlertTime" type="time" required value="${esc(alerts.time)}" ${alerts.enabled&&!event?.time?'':'disabled'}></label><p class="settings-hint">${t('0 días significa el mismo día. En eventos con hora, los avisos se calculan desde esa hora. Puedes añadir hasta 10 anticipaciones distintas.','0 days means the same day. Timed event alerts are calculated from the event time. Add up to 10 different advance alerts.')}</p><div class="event-alert-rows" data-event-alert-rows>${(alerts.offsets.length?alerts.offsets:[0]).map(eventAlertRow).join('')}</div><button class="btn btn-secondary" type="button" data-action="event-add-alert">${icon('plus',16)} ${t('Añadir aviso','Add alert')}</button></div><p class="settings-hint">${t('Activa los avisos del calendario y el permiso de notificaciones en Configuración. Los eventos anteriores no reciben avisos hasta que los configures.','Enable calendar alerts and notification permission in Settings. Older events receive no alerts until you configure them.')}</p></fieldset>`;
  }
  function refreshEventAlertForm(form) {
    if(!form)return;
    const enabled=form.querySelector('[name="eventAlertsEnabled"]').checked;
    const settings=form.querySelector('[data-event-alert-settings]');settings.hidden=!enabled;
    settings.querySelectorAll('input,select,button').forEach(field=>field.disabled=!enabled);
    const hasTime=!!form.querySelector('[name="time"]').value;
    form.querySelector('[data-event-all-day-time]').hidden=hasTime;
    form.querySelector('[name="eventAlertTime"]').disabled=!enabled||hasTime;
    const rows=[...form.querySelectorAll('[data-event-alert-row]')];
    rows.forEach((row,index)=>{const button=row.querySelector('button');button.disabled=!enabled||rows.length===1;button.setAttribute('aria-label',`${t('Quitar aviso','Remove alert')} ${index+1}`);});
    form.querySelector('[data-action="event-add-alert"]').disabled=!enabled||rows.length>=MAX_EVENT_ALERTS;
  }
  app.action('event-add-alert',(_,button)=>{
    const form=button.closest('form'),rows=form.querySelector('[data-event-alert-rows]');
    if(rows.childElementCount>=MAX_EVENT_ALERTS)return;
    rows.insertAdjacentHTML('beforeend',eventAlertRow(0));refreshEventAlertForm(form);rows.lastElementChild.querySelector('input').focus();
  });
  app.action('event-remove-alert',(_,button)=>{
    const form=button.closest('form'),row=button.closest('[data-event-alert-row]');
    if(row.parentElement.childElementCount<=1)return;
    const next=row.nextElementSibling??row.previousElementSibling;row.remove();refreshEventAlertForm(form);next.querySelector('input').focus();
  });
  if(typeof document!=='undefined')document.addEventListener('change',({target})=>{
    const form=target.closest?.('[data-form="planning-event"]');
    if(form&&(target.name==='eventAlertsEnabled'||target.name==='time'))refreshEventAlertForm(form);
  });
  function eventForm(event, day, view) {
    return app.page({
      title: event ? t('Editar evento', 'Edit event') : t('Nuevo evento', 'New event'),
      body: `<form class="card form-grid planning-form" data-form="planning-event">
        <input type="hidden" name="id" value="${esc(event?.id ?? '')}">
        <input type="hidden" name="view" value="${esc(view ?? 'month')}">
        <label class="field"><span>${t('Título', 'Title')}</span><input name="title" type="text" required maxlength="90" placeholder="${t('Ej. Entrega del proyecto', 'E.g. Project deadline')}" value="${esc(event?.title ?? '')}"></label>
        <div class="planning-date-fields">
          <label class="field"><span>${t('Fecha', 'Date')}</span><input name="date" type="date" required value="${esc(event?.date ?? day)}"></label>
          <label class="field"><span>${t('Hora', 'Time')} <small>${t('(opcional)', '(optional)')}</small></span><input name="time" type="time" value="${esc(event?.time ?? '')}"></label>
        </div>
        <label class="planning-checkbox"><input type="checkbox" name="important" ${event?.important ? 'checked' : ''}><span>${t('Marcar como fecha importante', 'Mark as important date')}</span></label>
        <label class="field"><span>${t('Notas', 'Notes')} <small>${t('(opcional)', '(optional)')}</small></span><textarea name="notes" rows="3" maxlength="300" placeholder="${t('Detalles que quieres recordar', 'Details you want to remember')}">${esc(event?.notes ?? '')}</textarea></label>
        ${eventAlertFields(event)}
        ${formActions(t('Guardar evento', 'Save event'))}
      </form>`,
    });
  }

  app.register('event-new', ({ day, view }) => eventForm(null, isDay(day) ? day : app.today, view));
  app.register('event-edit', ({ id, view }) => {
    const item = app.state.calendarEvents.find((event) => event.id === id);
    return item ? eventForm(item, item.date, view) : app.page({ title: t('Evento no disponible', 'Event unavailable'), body: app.empty('calendar', t('Evento no disponible', 'Event unavailable'), t('Vuelve a Calendario para consultar la agenda.', 'Return to Calendar to view the agenda.')) });
  });
  let eventSaving=false;
  app.form('planning-event', async (data,form) => {
    if(eventSaving)return false;
    const id = data.get('id');
    const event = app.state.calendarEvents.find((item) => item.id === id);
    if (id && !event) return;
    const title = String(data.get('title')??'').trim();
    const date = data.get('date');
    const time = data.get('time');
    if (!title || !isDay(date) || (time && !isTime(time))) {
      app.toast(t('Revisa el título, la fecha y la hora.', 'Check the title, date and time.'));
      return;
    }
    const enabled=data.has('eventAlertsEnabled');
    const amounts=data.getAll('alertAmount'),units=data.getAll('alertUnit');
    const multiplier={days:1440,hours:60,minutes:1};
    const offsets=enabled?amounts.map((amount,index)=>String(amount).trim()&&Number.isInteger(Number(amount))&&multiplier[units[index]]?Number(amount)*multiplier[units[index]]:NaN):(event?.alerts?.offsets??[]);
    const alerts=createEventAlerts({enabled,time:data.get('eventAlertTime')||event?.alerts?.time||'09:00',offsets});
    if(!alerts||(enabled&&(amounts.length!==units.length||new Set(offsets).size!==offsets.length))) {
      app.toast(t('Revisa los avisos: usa anticipaciones distintas entre 0 y 365 días, con una hora válida.','Check alerts: use different advance times between 0 and 365 days, with a valid time.'));return false;
    }
    const entry = { title, date, time, notes: String(data.get('notes')??'').trim(), important: data.has('important'),alerts };
    const next=structuredClone(app.state);
    if(event)Object.assign(next.calendarEvents.find(item=>item.id===id),entry);
    else next.calendarEvents.push({id:app.id(),...entry});
    eventSaving=true;const submit=form?.querySelector?.('[type="submit"]');if(submit)submit.disabled=true;
    try {
      const saved=await persistMedication(next,event?t('Cambios guardados','Changes saved'):t('Evento guardado','Event saved'));
      if(saved)app.go('calendar',{day:date,view:data.get('view')},{replace:true});
      return saved;
    } finally {eventSaving=false;if(submit?.isConnected)submit.disabled=false;}
  });
}
