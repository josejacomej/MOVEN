import { medicationTypes, normalizeMedicationType, medicationIcon, medicationPresentation } from './medication-types.js';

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
  return medication.schedules.findLast((schedule) => schedule.start <= day);
}

export function ensureMedicationState(state) {
  for (const medication of state.medication ?? []) {
    for (const schedule of medication.schedules ?? []) schedule.medicationType = normalizeMedicationType(schedule.medicationType);
  }
  return state;
}

export function medicationDoseList(state, day, locale = 'es-EC') {
  return (state.medication ?? []).flatMap((medication) => {
    const schedule = scheduleForDay(medication, day);
    return schedule ? schedule.times.map((time) => ({
      id: medication.id, name: schedule.name, dose: schedule.dose, medicationType: normalizeMedicationType(schedule.medicationType), time, date: day,
      status: state.medicationLog?.[doseKey(medication.id, day, time)] ?? 'pending',
    })) : [];
  }).sort((first, second) => first.time.localeCompare(second.time) || first.name.localeCompare(second.name, locale));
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

  function doseList(day) {
    return medicationDoseList(app.state, day, app.locale ?? 'es-EC');
  }

  app.medicationDoses = doseList;
  app.pendingMedicationDoses = () => doseList(app.today).filter((entry) => entry.status === 'pending');
  app.action('planning-back', () => app.back());
  app.action('medication-status', ({ id, time, day, status }) => {
    if (!(status === 'taken' || status === 'omitted' || status === 'pending') || !isDay(day) || day > app.today || !isTime(time)) return;
    const record = app.state.medication.find((item) => item.id === id);
    if (!record || !scheduleForDay(record, day)?.times.includes(time)) return;
    const key = doseKey(id, day, time);
    if (status === 'pending') {
      delete app.state.medicationLog[key];
    } else {
      app.state.medicationLog[key] = status;
    }
    const presentation = app.medicationPresentation(scheduleForDay(record, day).medicationType);
    app.save(status === 'taken' ? presentation.confirmedLabel : status === 'omitted' ? t('Registro marcado como omitido', 'Medication marked as skipped') : t('Registro marcado como pendiente', 'Medication marked as pending'));
    app.render();
  });

  function doseRow(entry, actions) {
    const presentation = app.medicationPresentation(entry.medicationType);
    const info = [entry.time, presentation.label, entry.dose].filter(Boolean).join(' · ');
    const update = (status, label, style) => `<button type="button" class="btn ${style}" data-action="medication-status"
      data-id="${esc(entry.id)}" data-day="${esc(entry.date)}" data-time="${esc(entry.time)}" data-status="${status}"
      aria-label="${esc(`${label}: ${entry.name}, ${entry.time}`)}">${label}</button>`;
    return `<article class="planning-dose">
      <div class="planning-dose-main">
        <span class="leading aqua">${medicationIcon(entry.medicationType, 21)}</span>
        <span class="row-copy"><strong class="row-title">${esc(entry.name)}</strong><span class="row-meta">${esc(info)}</span></span>
        <span class="planning-status ${entry.status}">${({ pending: presentation.pendingLabel, taken: presentation.takenLabel, omitted: presentation.omittedLabel })[entry.status]}</span>
      </div>
      ${actions ? `<div class="planning-dose-actions">${entry.status === 'pending'
        ? update('omitted', t('Omitir', 'Skip'), 'btn-text') + update('taken', presentation.confirmLabel, 'btn-secondary')
        : update('pending', t('Volver a pendiente', 'Mark pending'), 'btn-text')}</div>` : ''}
    </article>`;
  }

  function medicationOverview() {
    const today = doseList(app.today);
    const progress = today.filter((entry) => entry.status === 'taken').length;
    return `<section>${app.heading(t('Medicación de hoy', 'Today’s medication'), today.length ? t(`${progress} de ${today.length} confirmadas`, `${progress} of ${today.length} confirmed`) : '')}
      ${today.length ? `<div class="list-card planning-doses">${today.map((entry) => doseRow(entry, true)).join('')}</div>`
        : app.empty('pill', t('Hoy no tienes medicación programada', 'No medication scheduled today'), t('Agrega un horario diario para verlo en Hoy.', 'Add a daily schedule to see it in Today.'))}</section>
      <section>${app.heading(t('Horarios diarios', 'Daily schedules'))}
        ${app.state.medication.length ? `<div class="list-card">${app.state.medication.map((item) => {
          const current = scheduleForDay(item, app.today);
          const later = item.schedules.at(-1);
          const schedule = current ?? later;
          const scheduleLabel = schedule.times.join(t(' y ', ' and '));
          const change = current !== later ? ` · ${t('Cambio desde', 'Changes from')} ${app.date(later.start)}` : schedule.start > app.today ? ` · ${t('Desde', 'From')} ${app.date(schedule.start)}` : '';
          return `<button class="list-row" type="button" ${nav('medication-edit', { id: item.id })}>
            <span class="leading aqua">${medicationIcon(schedule.medicationType, 21)}</span><span class="row-copy">
              <strong class="row-title">${esc(schedule.name)}</strong><span class="row-meta">${esc(app.medicationPresentation(schedule.medicationType).label)} · ${esc(scheduleLabel + change)}</span>
            </span>${icon('edit', 17)}</button>`;
        }).join('')}</div>` : app.empty('clock', t('Aún no tienes horarios', 'No schedules yet'), t('Usa Nuevo horario para programar tu medicación diaria.', 'Use New schedule to plan your daily medication.'))}</section>
      <p class="planning-hint">${icon('bell', 16)} <span>${t('Consulta tu medicación pendiente en Hoy. Configura los avisos en Ajustes.', 'Check your pending medication in Today. Configure alerts in Settings.')}</span></p>`;
  }

  function medicationHistory(end) {
    const days = Array.from({ length: 7 }, (_, index) => shiftDate(end, -index));
    const first = app.state.medication.map((item) => item.schedules[0].start).sort()[0];
    const earlier = first && first < days[6];
    const later = end < app.today;
    const start = app.date(days[6]);
    const last = app.date(end);
    return `<section>${app.heading(t('Historial de medicación', 'Medication history'))}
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

  app.register('medication', ({ tab, end }) => {
    const history = tab === 'history';
    const endDate = isDay(end) && end <= app.today ? end : app.today;
    return app.page({
      title: t('Medicación', 'Medication'),
      subtitle: t('Horarios y seguimiento de medicación.', 'Medication schedules and tracking.'),
      actions: opening('medication-new', t('Nuevo horario', 'New schedule')),
      body: `<div class="stack planning-medication">
        <div class="segment" role="group" aria-label="${t('Vistas de medicación', 'Medication views')}">
          <button type="button" data-action="medication-view" data-tab="today" aria-pressed="${!history}">${t('Medicación de hoy', 'Today’s medication')}</button>
          <button type="button" data-action="medication-view" data-tab="history" aria-pressed="${history}">${t('Historial', 'History')}</button>
        </div>${history ? medicationHistory(endDate) : medicationOverview()}
      </div>`,
    });
  });
  app.action('medication-view', ({ tab, end }) => app.go('medication', { tab, end }, { replace: true }));

  function timeField(value, index) {
    return `<div class="planning-time-row"><label class="field"><span class="planning-time-label">${t('Hora', 'Time')} ${index + 1}</span>
      <input type="time" name="times" required value="${esc(value)}"></label>
      <button class="icon-btn" type="button" data-action="planning-remove-time" aria-label="${t('Quitar hora', 'Remove time')} ${index + 1}">${icon('x', 18)}</button></div>`;
  }

  function medicationForm(medication) {
    const schedule = medication?.schedules.at(-1) ?? { name: '', dose: '', medicationType: 'pill', times: ['09:00'], start: app.today };
    const earliest = medication && scheduleForDay(medication, app.today) ? shiftDate(app.today, 1) : app.today;
    const start = schedule.start < earliest ? earliest : schedule.start;
    return app.page({
      title: medication ? t('Editar horario diario', 'Edit daily schedule') : t('Nuevo horario diario', 'New daily schedule'),
      subtitle: medication ? t('La edición se aplica desde la fecha elegida.', 'Changes apply from the selected date.') : t('Programa una o más horas que se repitan cada día.', 'Schedule one or more times to repeat each day.'),
      body: `<form class="card form-grid planning-form" data-form="planning-medication">
        <input type="hidden" name="id" value="${esc(medication?.id ?? '')}">
        <label class="field"><span>${t('Nombre de la medicación', 'Medication name')}</span><input name="name" type="text" maxlength="90" required value="${esc(schedule.name)}" placeholder="${t('Ej. Medicación diaria', 'E.g. Daily medication')}"></label>
        <fieldset class="medication-type-fieldset"><legend>${t('Tipo de medicación', 'Medication type')}</legend><div class="medication-type-options">${medicationTypes.map(({ type, es, en }) => `<label class="medication-type-option"><input type="radio" name="medicationType" value="${type}" ${normalizeMedicationType(schedule.medicationType) === type ? 'checked' : ''} required><span>${medicationIcon(type, 29)}<strong>${esc(t(es, en))}</strong></span></label>`).join('')}</div></fieldset>
        <label class="field"><span>${t('Indicaciones', 'Instructions')} <small>${t('(opcional)', '(optional)')}</small></span><input name="dose" type="text" maxlength="120" value="${esc(schedule.dose)}" placeholder="${t('Indicaciones que quieres recordar', 'Instructions you want to remember')}"></label>
        <label class="field"><span>${t('Fecha de inicio', 'Start date')}</span><input name="start" type="date" min="${earliest}" required value="${esc(start)}"></label>
        <fieldset class="planning-times">
          <legend>${t('Horas programadas', 'Scheduled times')}</legend>
          <div class="planning-time-fields">${schedule.times.map(timeField).join('')}</div>
          <button class="btn btn-text" type="button" data-action="planning-add-time">${icon('plus', 16)} ${t('Añadir hora', 'Add time')}</button>
        </fieldset>${formActions(t('Guardar horario', 'Save schedule'))}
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
  app.register('medication-edit', ({ id }) => {
    const item = app.state.medication.find((medication) => medication.id === id);
    return item ? medicationForm(item) : app.page({ title: t('Horario no disponible', 'Schedule unavailable'), body: app.empty('pill', t('Horario no disponible', 'Schedule unavailable'), t('Vuelve a Medicación para ver tus horarios.', 'Return to Medication to view your schedules.')) });
  });
  app.action('planning-add-time', (_, button) => {
    const container = button.closest('fieldset').querySelector('.planning-time-fields');
    container.insertAdjacentHTML('beforeend', timeField('', container.childElementCount));
    indexTimeFields(container);
    container.lastElementChild.querySelector('input').focus();
  });
  app.action('planning-remove-time', (_, button) => {
    const row = button.closest('.planning-time-row');
    const container = row.parentElement;
    if (container.childElementCount <= 1) return;
    const focusTarget = row.nextElementSibling ?? row.previousElementSibling;
    row.remove();
    indexTimeFields(container);
    focusTarget.querySelector('input').focus();
  });
  app.form('planning-medication', (data) => {
    const name = data.get('name').trim();
    const dose = data.get('dose').trim();
    const start = data.get('start');
    const times = data.getAll('times');
    const id = data.get('id');
    const item = app.state.medication.find((medication) => medication.id === id);
    if (id && !item) return;
    const minimum = item && scheduleForDay(item, app.today) ? shiftDate(app.today, 1) : app.today;
    if (!name || !isDay(start) || start < minimum || !times.length || !times.every(isTime)) {
      app.toast(t('Revisa el nombre, la fecha y las horas.', 'Check the name, date and times.'));
      return;
    }
    if (new Set(times).size !== times.length) {
      app.toast(t('Selecciona una hora distinta para cada registro.', 'Choose a different time for each entry.'));
      return;
    }
    const schedule = { name, dose, start, medicationType: normalizeMedicationType(data.get('medicationType')), times: times.toSorted() };
    if (item) {
      item.schedules = [...item.schedules.filter((previous) => previous.start <= app.today), schedule];
    } else {
      app.state.medication.push({ id: app.id(), schedules: [schedule] });
    }
    app.go('medication', {}, { replace: true });
    app.save(t('Horario guardado', 'Schedule saved'));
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
    return sortCalendarEntries([...chosenEvents, ...chosenReminders, ...chosenRoutines], settings().calendarSort, app.locale ?? 'es-EC');
  };

  const calendarStyle = {
    event: { icon: 'calendar', tint: 'indigo' },
    reminder: { icon: 'bell', tint: 'rose' },
    routine: { icon: 'dumbbell', tint: 'orange' },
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
    if (!target.matches?.('[data-calendar-sort]') || !['time', 'type', 'title'].includes(target.value)) return;
    app.state.settings ??= {};
    app.state.settings.calendarSort = target.value;
    app.go('calendar', { day: target.dataset.day, view: target.dataset.view }, { replace: true });
    app.save();
  });

  app.action('planning-calendar-view', ({ day, view }) => app.go('calendar', { day, view }, { replace: true }));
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
        ${formActions(t('Guardar evento', 'Save event'))}
      </form>`,
    });
  }

  app.register('event-new', ({ day, view }) => eventForm(null, isDay(day) ? day : app.today, view));
  app.register('event-edit', ({ id, view }) => {
    const item = app.state.calendarEvents.find((event) => event.id === id);
    return item ? eventForm(item, item.date, view) : app.page({ title: t('Evento no disponible', 'Event unavailable'), body: app.empty('calendar', t('Evento no disponible', 'Event unavailable'), t('Vuelve a Calendario para consultar la agenda.', 'Return to Calendar to view the agenda.')) });
  });
  app.form('planning-event', (data) => {
    const id = data.get('id');
    const event = app.state.calendarEvents.find((item) => item.id === id);
    if (id && !event) return;
    const title = data.get('title').trim();
    const date = data.get('date');
    const time = data.get('time');
    if (!title || !isDay(date) || (time && !isTime(time))) {
      app.toast(t('Revisa el título, la fecha y la hora.', 'Check the title, date and time.'));
      return;
    }
    const entry = { title, date, time, notes: data.get('notes').trim(), important: data.has('important') };
    if (event) Object.assign(event, entry);
    else app.state.calendarEvents.push({ id: app.id(), ...entry });
    app.go('calendar', { day: date, view: data.get('view') }, { replace: true });
    app.save(event ? t('Cambios guardados', 'Changes saved') : t('Evento guardado', 'Event saved'));
  });
}
