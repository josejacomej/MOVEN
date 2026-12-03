const weekdayLabels = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
const doseLabels = { pending: 'Pendiente', taken: 'Tomada', omitted: 'Omitida' };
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

function weekStart(day) {
  return shiftDate(day, -((midnight(day).getUTCDay() + 6) % 7));
}

function scheduleForDay(medication, day) {
  return medication.schedules.findLast((schedule) => schedule.start <= day);
}

export function seedPlanning(today) {
  const yesterday = shiftDate(today, -1);
  const earlier = shiftDate(today, -2);
  const medicationId = 'moven-medication-example';
  return {
    medication: [{ id: medicationId, schedules: [{
      start: shiftDate(today, -4), name: 'Medicación diaria', dose: 'Toma habitual', times: ['09:00', '20:30'],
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
  const opening = (name, label, params = {}) => `<button class="btn btn-secondary" type="button" ${nav(name, params)}>${icon('plus', 16)} ${label}</button>`;
  const cancel = '<button class="btn btn-text" type="button" data-action="planning-back">Cancelar</button>';
  const formActions = (save) => `<div class="form-actions">${cancel}<button class="btn btn-primary" type="submit">${save}</button></div>`;

  function doseList(day) {
    return app.state.medication.flatMap((medication) => {
      const schedule = scheduleForDay(medication, day);
      return schedule ? schedule.times.map((time) => ({
        id: medication.id, name: schedule.name, dose: schedule.dose, time, date: day,
        status: app.state.medicationLog[doseKey(medication.id, day, time)] ?? 'pending',
      })) : [];
    }).sort((first, second) => first.time.localeCompare(second.time) || first.name.localeCompare(second.name, 'es'));
  }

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
    app.save(status === 'taken' ? 'Toma confirmada' : status === 'omitted' ? 'Toma marcada como omitida' : 'Toma marcada como pendiente');
    app.render();
  });

  function doseRow(entry, actions) {
    const info = [entry.time, entry.dose].filter(Boolean).join(' · ');
    const update = (status, label, style) => `<button type="button" class="btn ${style}" data-action="medication-status"
      data-id="${esc(entry.id)}" data-day="${esc(entry.date)}" data-time="${esc(entry.time)}" data-status="${status}"
      aria-label="${esc(`${label}: ${entry.name}, ${entry.time}`)}">${label}</button>`;
    return `<article class="planning-dose">
      <div class="planning-dose-main">
        <span class="leading aqua">${icon('pill', 19)}</span>
        <span class="row-copy"><strong class="row-title">${esc(entry.name)}</strong><span class="row-meta">${esc(info)}</span></span>
        <span class="planning-status ${entry.status}">${doseLabels[entry.status]}</span>
      </div>
      ${actions ? `<div class="planning-dose-actions">${entry.status === 'pending'
        ? update('omitted', 'Omitir', 'btn-text') + update('taken', 'Confirmar toma', 'btn-secondary')
        : update('pending', 'Volver a pendiente', 'btn-text')}</div>` : ''}
    </article>`;
  }

  function medicationOverview() {
    const today = doseList(app.today);
    const progress = today.filter((entry) => entry.status === 'taken').length;
    return `<section>${app.heading('Tomas de hoy', today.length ? `${progress} de ${today.length} confirmadas` : '')}
      ${today.length ? `<div class="list-card planning-doses">${today.map((entry) => doseRow(entry, true)).join('')}</div>`
        : app.empty('pill', 'Hoy no tienes tomas programadas', 'Agrega un horario diario para verlo en Hoy.')}</section>
      <section>${app.heading('Horarios diarios')}
        ${app.state.medication.length ? `<div class="list-card">${app.state.medication.map((item) => {
          const current = scheduleForDay(item, app.today);
          const later = item.schedules.at(-1);
          const schedule = current ?? later;
          const scheduleLabel = schedule.times.join(' y ');
          const change = current !== later ? ` · Cambio desde ${app.date(later.start)}` : schedule.start > app.today ? ` · Desde ${app.date(schedule.start)}` : '';
          return `<button class="list-row" type="button" ${nav('medication-edit', { id: item.id })}>
            <span class="leading aqua">${icon('clock', 19)}</span><span class="row-copy">
              <strong class="row-title">${esc(schedule.name)}</strong><span class="row-meta">${esc(scheduleLabel + change)}</span>
            </span>${icon('edit', 17)}</button>`;
        }).join('')}</div>` : app.empty('clock', 'Aún no tienes horarios', 'Usa Nuevo horario para programar una toma diaria.')}</section>
      <p class="planning-hint">${icon('bell', 16)} <span>Consulta tus tomas pendientes en Hoy. Los avisos del teléfono todavía no están activados.</span></p>`;
  }

  function medicationHistory(end) {
    const days = Array.from({ length: 7 }, (_, index) => shiftDate(end, -index));
    const first = app.state.medication.map((item) => item.schedules[0].start).sort()[0];
    const earlier = first && first < days[6];
    const later = end < app.today;
    const start = app.date(days[6]);
    const last = app.date(end);
    return `<section>${app.heading('Historial de tomas')}
      <div class="planning-stepper"><button class="icon-btn" type="button" aria-label="Siete días anteriores"
        data-action="medication-view" data-tab="history" data-end="${shiftDate(end, -7)}" ${earlier ? '' : 'disabled'}>${icon('chevron-left', 19)}</button>
        <strong>${esc(`${start} – ${last}`)}</strong>
        <button class="icon-btn" type="button" aria-label="Siete días siguientes"
        data-action="medication-view" data-tab="history" data-end="${shiftDate(end, 7)}" ${later ? '' : 'disabled'}>${icon('chevron-right', 19)}</button></div>
      <div class="planning-history stack">${days.map((day) => {
        const entries = doseList(day);
        if (!entries.length) return '';
        return `<section class="planning-history-day"><h3>${day === app.today ? 'Hoy' : esc(app.date(day, 'full'))}</h3>
          <div class="list-card planning-doses">${entries.map((entry) => doseRow(entry, false)).join('')}</div></section>`;
      }).join('') || app.empty('history', 'Sin tomas en estas fechas', 'Las tomas diarias programadas aparecen aquí.')}</div>
    </section>`;
  }

  app.register('medication', ({ tab, end }) => {
    const history = tab === 'history';
    const endDate = isDay(end) && end <= app.today ? end : app.today;
    return app.page({
      title: 'Medicación',
      subtitle: 'Horarios y seguimiento de tomas.',
      actions: opening('medication-new', 'Nuevo horario'),
      body: `<div class="stack planning-medication">
        <div class="segment" role="group" aria-label="Vistas de medicación">
          <button type="button" data-action="medication-view" data-tab="today" aria-pressed="${!history}">Tomas de hoy</button>
          <button type="button" data-action="medication-view" data-tab="history" aria-pressed="${history}">Historial</button>
        </div>${history ? medicationHistory(endDate) : medicationOverview()}
      </div>`,
    });
  });
  app.action('medication-view', ({ tab, end }) => app.go('medication', { tab, end }, { replace: true }));

  function timeField(value, index) {
    return `<div class="planning-time-row"><label class="field"><span class="planning-time-label">Hora ${index + 1}</span>
      <input type="time" name="times" required value="${esc(value)}"></label>
      <button class="icon-btn" type="button" data-action="planning-remove-time" aria-label="Quitar hora ${index + 1}">${icon('x', 18)}</button></div>`;
  }

  function medicationForm(medication) {
    const schedule = medication?.schedules.at(-1) ?? { name: '', dose: '', times: ['09:00'], start: app.today };
    const earliest = medication && scheduleForDay(medication, app.today) ? shiftDate(app.today, 1) : app.today;
    const start = schedule.start < earliest ? earliest : schedule.start;
    return app.page({
      title: medication ? 'Editar horario diario' : 'Nuevo horario diario',
      subtitle: medication ? 'La edición se aplica desde la fecha elegida.' : 'Programa una o más horas que se repitan cada día.',
      body: `<form class="card form-grid planning-form" data-form="planning-medication">
        <input type="hidden" name="id" value="${esc(medication?.id ?? '')}">
        <label class="field"><span>Nombre de la medicación</span><input name="name" type="text" maxlength="90" required value="${esc(schedule.name)}" placeholder="Ej. Medicación diaria"></label>
        <label class="field"><span>Indicaciones <small>(opcional)</small></span><input name="dose" type="text" maxlength="120" value="${esc(schedule.dose)}" placeholder="Ej. Toma habitual"></label>
        <label class="field"><span>Fecha de inicio</span><input name="start" type="date" min="${earliest}" required value="${esc(start)}"></label>
        <fieldset class="planning-times">
          <legend>Horas de toma</legend>
          <div class="planning-time-fields">${schedule.times.map(timeField).join('')}</div>
          <button class="btn btn-text" type="button" data-action="planning-add-time">${icon('plus', 16)} Añadir hora</button>
        </fieldset>${formActions('Guardar horario')}
      </form>`,
    });
  }

  function indexTimeFields(container) {
    const rows = [...container.querySelectorAll('.planning-time-row')];
    rows.forEach((row, index) => {
      row.querySelector('.planning-time-label').textContent = `Hora ${index + 1}`;
      const button = row.querySelector('button');
      button.setAttribute('aria-label', `Quitar hora ${index + 1}`);
      button.disabled = rows.length === 1;
    });
  }

  app.register('medication-new', () => medicationForm());
  app.register('medication-edit', ({ id }) => {
    const item = app.state.medication.find((medication) => medication.id === id);
    return item ? medicationForm(item) : app.page({ title: 'Horario no disponible', body: app.empty('pill', 'Horario no disponible', 'Vuelve a Medicación para ver tus horarios.') });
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
      app.toast('Revisa el nombre, la fecha y las horas.');
      return;
    }
    if (new Set(times).size !== times.length) {
      app.toast('Selecciona una hora distinta para cada toma.');
      return;
    }
    const schedule = { name, dose, start, times: times.toSorted() };
    if (item) {
      item.schedules = [...item.schedules.filter((previous) => previous.start <= app.today), schedule];
    } else {
      app.state.medication.push({ id: app.id(), schedules: [schedule] });
    }
    app.go('medication', {}, { replace: true });
    app.save('Horario guardado');
  });

  app.calendarEntries = (day) => {
    const chosenEvents = app.state.calendarEvents.filter((entry) => entry.date === day).map((entry) => ({
      id: entry.id, title: entry.title, time: entry.time, description: entry.notes, date: day,
      detail: entry.important ? 'Fecha importante' : 'Evento', kind: 'event', route: 'event-edit', params: { id: entry.id },
    }));
    const chosenReminders = app.state.reminders.filter((entry) => entry.date === day).map((entry) => ({
      id: entry.id, title: entry.title, time: entry.time, date: day,
      detail: entry.completed ? 'Recordatorio completado' : 'Recordatorio', kind: 'reminder', route: 'reminder-edit', params: { id: entry.id },
    }));
    const chosenRoutines = app.state.routines.filter((entry) => entry.date === day).map((entry) => {
      const session = app.state.sessions.find((candidate) => candidate.routineId === entry.id && candidate.date === day);
      return {
        id: entry.id, title: entry.title, time: entry.time ?? '', date: day,
        detail: session ? 'Rutina completada' : 'Rutina de Gym', kind: 'routine',
        route: session ? 'session-detail' : 'session-new', params: { id: session?.id ?? entry.id },
      };
    });
    return [...chosenEvents, ...chosenReminders, ...chosenRoutines].sort((first, second) =>
      first.time.localeCompare(second.time) || first.title.localeCompare(second.title, 'es'));
  };

  const calendarStyle = {
    event: { icon: 'calendar', tint: 'indigo' },
    reminder: { icon: 'bell', tint: 'rose' },
    routine: { icon: 'dumbbell', tint: 'orange' },
  };

  function eventRow(entry, view) {
    const glyph = calendarStyle[entry.kind];
    const detail = [entry.time || 'Todo el día', entry.detail].join(' · ');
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
    const firstCell = weekStart(monthMode ? firstDay : day);
    const lastCell = monthMode ? shiftDate(weekStart(shiftDate(nextMonth, -1)), 6) : shiftDate(firstCell, 6);
    const count = Math.round((midnight(lastCell) - midnight(firstCell)) / 86_400_000) + 1;
    const prev = monthMode ? shiftMonth(day, -1) : shiftDate(day, -7);
    const next = monthMode ? shiftMonth(day, 1) : shiftDate(day, 7);
    const title = monthMode ? app.date(day, 'month') : `${app.date(firstCell)} – ${app.date(lastCell)}`;
    const choose = (target, view = calendarView) => `data-action="planning-calendar-view" data-day="${target}" data-view="${view}"`;
    return `<section class="card planning-calendar" aria-label="Selector de fechas del calendario">
      <div class="planning-calendar-tabs"><div class="segment" role="group" aria-label="Periodo del calendario">
        <button type="button" ${choose(day, 'week')} aria-pressed="${!monthMode}">Semana</button>
        <button type="button" ${choose(day, 'month')} aria-pressed="${monthMode}">Mes</button>
      </div><button class="btn btn-text" type="button" aria-label="Ir a hoy" ${choose(app.today)}>Hoy</button></div>
      <div class="planning-stepper">
        <button type="button" class="icon-btn" aria-label="${monthMode ? 'Mes anterior' : 'Semana anterior'}" ${choose(prev)}>${icon('chevron-left', 19)}</button>
        <strong>${esc(title)}</strong>
        <button type="button" class="icon-btn" aria-label="${monthMode ? 'Mes siguiente' : 'Semana siguiente'}" ${choose(next)}>${icon('chevron-right', 19)}</button>
      </div>
      <div class="planning-calendar-grid">
        ${weekdayLabels.map((label) => `<span class="planning-weekday" aria-hidden="true">${label}</span>`).join('')}
        ${Array.from({ length: count }, (_, i) => {
          const cell = shiftDate(firstCell, i);
          const entries = app.calendarEntries(cell);
          const kinds = [...new Set(entries.map((entry) => entry.kind))];
          const label = [app.date(cell, 'full'), cell === app.today ? 'hoy' : '', entries.length ? `${entries.length} ${entries.length === 1 ? 'actividad' : 'actividades'}` : ''].filter(Boolean).join(', ');
          return `<button type="button" class="planning-day ${monthMode && !cell.startsWith(month) ? 'adjacent' : ''}"
            ${choose(cell)} aria-pressed="${day === cell}" ${cell === app.today ? 'aria-current="date"' : ''}
            aria-label="${esc(label)}"><span>${Number(cell.slice(-2))}</span><span class="planning-day-marks" aria-hidden="true">
            ${kinds.map((kind) => `<i class="${kind}"></i>`).join('')}</span></button>`;
        }).join('')}
      </div>
    </section>`;
  }

  app.register('calendar', ({ day, view: viewParam }) => {
    const selected = isDay(day) ? day : app.today;
    const view = viewParam === 'week' ? 'week' : 'month';
    const agenda = app.calendarEntries(selected);
    const headingLabel = selected === app.today ? 'Agenda de hoy' : 'Agenda del día';
    return app.page({
      title: 'Calendario',
      subtitle: 'Fechas importantes, rutinas y recordatorios.',
      actions: opening('event-new', 'Nuevo evento', { day: selected, view }),
      body: `<div class="stack planning-calendar-page">${calendarDisplay(selected, view)}
        <section>${app.heading(headingLabel, app.date(selected, 'full'))}
          ${agenda.length ? `<div class="list-card">${agenda.map((entry) => eventRow(entry, view)).join('')}</div>`
            : app.empty('calendar', 'Día libre', 'No hay actividades programadas para esta fecha.')}</section>
      </div>`,
    });
  });

  app.action('planning-calendar-view', ({ day, view }) => app.go('calendar', { day, view }, { replace: true }));
  function eventForm(event, day, view) {
    return app.page({
      title: event ? 'Editar evento' : 'Nuevo evento',
      body: `<form class="card form-grid planning-form" data-form="planning-event">
        <input type="hidden" name="id" value="${esc(event?.id ?? '')}">
        <input type="hidden" name="view" value="${esc(view ?? 'month')}">
        <label class="field"><span>Título</span><input name="title" type="text" required maxlength="90" placeholder="Ej. Entrega del proyecto" value="${esc(event?.title ?? '')}"></label>
        <div class="planning-date-fields">
          <label class="field"><span>Fecha</span><input name="date" type="date" required value="${esc(event?.date ?? day)}"></label>
          <label class="field"><span>Hora <small>(opcional)</small></span><input name="time" type="time" value="${esc(event?.time ?? '')}"></label>
        </div>
        <label class="planning-checkbox"><input type="checkbox" name="important" ${event?.important ? 'checked' : ''}><span>Marcar como fecha importante</span></label>
        <label class="field"><span>Notas <small>(opcional)</small></span><textarea name="notes" rows="3" maxlength="300" placeholder="Detalles que quieres recordar">${esc(event?.notes ?? '')}</textarea></label>
        ${formActions('Guardar evento')}
      </form>`,
    });
  }

  app.register('event-new', ({ day, view }) => eventForm(null, isDay(day) ? day : app.today, view));
  app.register('event-edit', ({ id, view }) => {
    const item = app.state.calendarEvents.find((event) => event.id === id);
    return item ? eventForm(item, item.date, view) : app.page({ title: 'Evento no disponible', body: app.empty('calendar', 'Evento no disponible', 'Vuelve a Calendario para consultar la agenda.') });
  });
  app.form('planning-event', (data) => {
    const id = data.get('id');
    const event = app.state.calendarEvents.find((item) => item.id === id);
    if (id && !event) return;
    const title = data.get('title').trim();
    const date = data.get('date');
    const time = data.get('time');
    if (!title || !isDay(date) || (time && !isTime(time))) {
      app.toast('Revisa el título, la fecha y la hora.');
      return;
    }
    const entry = { title, date, time, notes: data.get('notes').trim(), important: data.has('important') };
    if (event) Object.assign(event, entry);
    else app.state.calendarEvents.push({ id: app.id(), ...entry });
    app.go('calendar', { day: date, view: data.get('view') }, { replace: true });
    app.save(event ? 'Cambios guardados' : 'Evento guardado');
  });
}
