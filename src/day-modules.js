import { ensureHabitState, habitStatus, setHabitProgress, incrementHabit, habitWeekStats } from './habit-progress.js';
import { minimumReminderMoment, reminderFormBounds, validateReminderSchedule } from './reminder-validation.js';

const clockTime = '10:30';

export function seedDayModules(today) {
  const day = (offset) => {
    const date = new Date(`${today}T12:00:00Z`);
    date.setUTCDate(date.getUTCDate() + offset);
    return date.toISOString().slice(0, 10);
  };

  return {
    reminders: [
      { id: 'reminder-internet', title: 'Pagar internet', date: day(-1), time: '18:00', completed: false },
      { id: 'reminder-gastos', title: 'Revisar gastos de la semana', date: today, time: '18:00', completed: false },
      { id: 'reminder-comprobante', title: 'Enviar comprobante', date: day(-2), time: '12:00', completed: true },
    ],
    habits: [
      { id: 'habit-water', title: 'Tomar agua', target: 2, unit: 'L', step: 0.25, history: [-6, -4, -3, -1].map(day), logs: Object.fromEntries([-6, -4, -3, -1].map((offset) => [day(offset), { value: 2, target: 2, unit: 'L' }])) },
      { id: 'habit-read', title: 'Leer', target: 10, unit: 'min', step: 5, history: [-5, -3, -2, -1, 0].map(day), logs: Object.fromEntries([-5, -3, -2, -1, 0].map((offset) => [day(offset), { value: 10, target: 10, unit: 'min' }])) },
    ],
  };
}

export function reminderStatus(reminder, now) {
  if (reminder.completed) return 'completed';
  return `${reminder.date}T${reminder.time}` < now ? 'overdue' : 'upcoming';
}

const reminderGroups = [
  { status: 'overdue', title: 'Vencidos', en: 'Overdue', icon: 'clock' },
  { status: 'upcoming', title: 'Próximos', en: 'Upcoming', icon: 'bell' },
  { status: 'completed', title: 'Completados', en: 'Completed', icon: 'check' },
];


export function registerDayModules(app) {
  const { esc, icon, nav } = app;
  const t = (es, en) => app.t ? app.t(es, en) : es;
  ensureHabitState(app.state);
  app.habitStatus = habitStatus;
  app.habitInsights = (day = app.today) => habitWeekStats(app.state.habits, day);

  function reminderRow(reminder, group) {
    const title = esc(reminder.title);
    const scheduled = `${esc(app.date(reminder.date))} · ${esc(reminder.time)}`;
    const completion = reminder.completed ? '' : `
      <button type="button" class="icon-btn day-check" data-action="complete-reminder" data-id="${esc(reminder.id)}" aria-label="${t('Completar', 'Complete')} ${title}">${icon('check', 20)}</button>`;

    return `<div class="list-row day-reminder-row">
      <button type="button" class="day-reminder-link" ${nav('reminder-edit', { id: reminder.id })} aria-label="${t('Ver', 'View')} ${title}">
        <span class="leading day-leading day-${group.status}">${icon(group.icon, 20)}</span>
        <span class="row-copy"><span class="row-title">${title}</span><span class="row-meta">${scheduled}</span></span>
      </button>
      ${completion}
    </div>`;
  }

  function newButton(label, route) {
    return `<button type="button" class="btn btn-primary day-new" ${nav(route)}>${icon('plus', 20)} ${label}</button>`;
  }

  app.register('reminders', () => {
    const now = app.now ?? `${app.today}T${clockTime}`;
    const reminders = [...app.state.reminders].sort((first, second) =>
      `${first.date}T${first.time}`.localeCompare(`${second.date}T${second.time}`));
    const sections = reminderGroups.map((group) => {
      const items = reminders.filter((reminder) => reminderStatus(reminder, now) === group.status);
      if (!items.length) return '';

      return `<section class="day-section">
        ${app.heading(t(group.title, group.en), String(items.length))}
        <div class="list-card card">${items.map((reminder) => reminderRow(reminder, group)).join('')}</div>
      </section>`;
    }).join('');

    return app.page({
      title: t('Recordatorios', 'Reminders'),
      body: `<div class="day-sections">
        ${sections || app.empty('bell', t('Aún no tienes recordatorios', 'No reminders yet'), t('Agrega una fecha y una hora para tu próximo pendiente.', 'Add a date and time for your next task.'))}
        ${newButton(t('Nuevo recordatorio', 'New reminder'), 'reminder-new')}
      </div>`,
    });
  });

  function formActions() {
    return `<div class="form-actions">
      <button type="button" class="btn btn-secondary" data-action="cancel-day-form">${t('Cancelar', 'Cancel')}</button>
      <button type="submit" class="btn btn-primary">${t('Guardar', 'Save')}</button>
    </div>`;
  }

  function reminderForm(reminder) {
    const now = app.now ?? `${app.today}T${clockTime}`;
    const minimum = minimumReminderMoment(now);
    const defaultMoment = `${app.today}T17:00` > now ? { date: app.today, time: '17:00' } : minimum;
    const date = reminder?.date ?? defaultMoment?.date ?? app.today;
    const time = reminder?.time ?? defaultMoment?.time ?? '17:00';
    const bounds = reminderFormBounds({ date, time, now, original: reminder });
    const historical = reminder && `${date}T${time}` <= now;

    return app.page({
      title: reminder ? t('Editar recordatorio', 'Edit reminder') : t('Nuevo recordatorio', 'New reminder'),
      back: true,
      body: `<form class="card day-form" data-form="save-reminder" data-reminder-form${reminder ? ` data-original-date="${esc(reminder.date)}" data-original-time="${esc(reminder.time)}"` : ''}>
        ${reminder ? `<input type="hidden" name="id" value="${esc(reminder.id)}">` : ''}
        <div class="form-grid">
          <label class="field"><span>${t('Título', 'Title')}</span><input name="title" required maxlength="100" placeholder="${t('Ej. Pagar internet', 'E.g. Pay internet bill')}" value="${esc(reminder?.title ?? '')}"></label>
          <div class="day-schedule">
            <label class="field"><span>${t('Fecha', 'Date')}</span><input type="date" name="date" required min="${esc(bounds.dateMin)}" value="${esc(date)}"></label>
            <label class="field"><span>${t('Hora', 'Time')}</span><input type="time" name="time" required step="60"${bounds.timeMin ? ` min="${esc(bounds.timeMin)}"` : ''} value="${esc(time)}"></label>
          </div>
          <p class="row-meta">${historical ? t('Puedes corregir el título conservando la fecha original. Para cambiar el horario, elige una fecha y hora futuras.', 'You can correct the title while keeping the original date. To change the schedule, choose a future date and time.') : t('Elige una fecha y hora posteriores al momento actual.', 'Choose a date and time later than now.')}</p>
        </div>
        ${formActions()}
        ${reminder ? `<button type="button" class="btn btn-danger day-delete" data-action="delete-reminder" data-id="${esc(reminder.id)}">${icon('trash', 17)} ${t('Eliminar recordatorio', 'Delete reminder')}</button>` : ''}
      </form>`,
    });
  }

  app.register('reminder-new', () => reminderForm());
  app.register('reminder-edit', ({ id }) => {
    const reminder = app.state.reminders.find((item) => item.id === id);
    if (reminder) return reminderForm(reminder);
    return app.page({
      title: t('Recordatorio', 'Reminder'),
      back: true,
      body: app.empty('bell', t('Recordatorio no disponible', 'Reminder unavailable'), t('Vuelve a la lista para buscar otro recordatorio.', 'Return to the list to find another reminder.')),
    });
  });

  app.form('save-reminder', (data, form) => {
    const title = String(data.get('title') ?? '').trim();
    if (!title) {
      app.toast(t('Escribe un título.', 'Enter a title.'));
      return;
    }

    const id = data.get('id');
    const date = data.get('date');
    const time = data.get('time');
    const reminders = app.state.reminders;
    const reminder = reminders.find((item) => item.id === id);
    if (id && !reminder) return;
    const validation = validateReminderSchedule({ date, time, now: app.now ?? `${app.today}T${clockTime}`, original: reminder });
    if (!validation.valid) {
      const message = validation.reason === 'date' ? t('Elige una fecha válida.', 'Choose a valid date.')
        : validation.reason === 'time' ? t('Elige una hora válida.', 'Choose a valid time.')
        : validation.reason === 'clock' ? t('No se pudo comprobar la hora. Vuelve a abrir el recordatorio.', 'Could not check the time. Reopen the reminder.')
        : t('El recordatorio debe tener una fecha y hora futuras.', 'The reminder must have a future date and time.');
      const input = validation.reason === 'date' ? form?.elements?.date : form?.elements?.time;
      input?.setCustomValidity?.(message);
      input?.reportValidity?.();
      input?.focus?.();
      app.toast(message);
      return;
    }
    if (reminder) {
      Object.assign(reminder, { title, date, time });
    } else {
      reminders.push({ id: app.id(), title, date, time, completed: false });
    }
    app.save(reminder ? t('Cambios guardados', 'Changes saved') : t('Recordatorio creado', 'Reminder created'));
    app.back();
  });

  app.action('cancel-day-form', () => app.back());

  app.action('delete-reminder', async ({ id }) => {
    const reminder = app.state.reminders.find(item => item.id === id);
    if (!reminder || !app.confirmDeletion || !app.commitState) return false;
    return app.confirmDeletion({
      title: t('Eliminar recordatorio', 'Delete reminder'),
      description: t(`Se eliminará «${reminder.title}» y se cancelarán sus avisos pendientes.`, `“${reminder.title}” will be deleted and its pending alerts will be cancelled.`),
      onConfirm: async () => {
        const ok = await app.commitState({ ...app.state, reminders: app.state.reminders.filter(item => item.id !== id) }, t('Recordatorio eliminado', 'Reminder deleted'));
        if (ok) app.go('reminders', {}, { replace: true });
        return ok;
      },
    });
  });

  if (typeof document !== 'undefined') {
    const updateReminderBounds = ({ target }) => {
      const form = target.closest?.('[data-reminder-form]');
      if (!form) return;
      const date = form.elements.date;
      const time = form.elements.time;
      date.setCustomValidity('');
      time.setCustomValidity('');
      const original = form.dataset.originalDate ? { date: form.dataset.originalDate, time: form.dataset.originalTime } : null;
      const bounds = reminderFormBounds({ date: date.value, time: time.value, now: app.now ?? `${app.today}T${clockTime}`, original });
      date.min = bounds.dateMin;
      if (bounds.timeMin) time.min = bounds.timeMin;
      else time.removeAttribute('min');
    };
    document.addEventListener('input', updateReminderBounds);
    document.addEventListener('change', updateReminderBounds);
    document.addEventListener('focusin', updateReminderBounds);
  }

  app.action('complete-reminder', ({ id }) => {
    const reminder = app.state.reminders.find((item) => item.id === id);
    if (!reminder || reminder.completed) return;

    reminder.completed = true;
    app.render();
    app.save(t('Recordatorio completado', 'Reminder completed'));
  });

  function habitCard(habit, days) {
    const title = esc(habit.title);
    const status = habitStatus(habit, app.today);
    const stats = habitWeekStats([habit], app.today);
    const number = (value) => new Intl.NumberFormat(app.locale ?? 'es-EC', { maximumSignificantDigits: 12 }).format(value);
    const percent = Math.round(status.percent);
    const marks = days.map((date) => {
      const daily = habitStatus(habit, date);
      const today = date === app.today;
      const weekday = today ? t('Hoy', 'Today') : new Intl.DateTimeFormat(app.locale ?? 'es-EC', { weekday: 'short', timeZone: 'UTC' }).format(new Date(`${date}T12:00:00Z`)).replace('.', '');
      const known=Object.hasOwn(habit.logs??{},date)||habit.history.includes(date);
      const dateStatus = known?`${app.date(date)}, ${number(daily.value)} / ${number(daily.target)} ${daily.unit}, ${Math.round(daily.percent)}%`:`${app.date(date)}, ${t('Sin registro','No record')}`;

      return `<li class="day-mark ${today ? 'day-mark-today' : ''}" aria-label="${esc(dateStatus)}">
        <span class="day-mark-label" aria-hidden="true">${weekday}</span>
        <span class="habit-day-ring ${daily.completed ? 'is-complete' : ''}" style="--habit-percent:${daily.percent}%" aria-hidden="true">${!known?'—':daily.completed ? icon('check', 14) : `${Math.round(daily.percent)}<small>%</small>`}</span>
      </li>`;
    }).join('');

    return `<article class="card day-habit-card ${status.completed ? 'habit-complete' : ''}">
      <div class="day-habit-header">
        <span class="leading day-leading day-upcoming">${icon('repeat', 20)}</span>
        <div class="row-copy"><h2 class="row-title">${title}</h2><p class="row-meta">${stats.perHabit[0].completedDays} ${t('de 7 días', 'of 7 days')} · ${status.completed ? t('Objetivo alcanzado', 'Goal reached') : t('Cada avance cuenta', 'Every step counts')}</p></div>
        <button type="button" class="icon-btn day-check ${status.completed ? 'day-checked' : ''}" data-action="toggle-habit" data-id="${esc(habit.id)}" aria-pressed="${status.completed}" aria-label="${esc(status.completed ? t(`Desmarcar ${habit.title} hoy`, `Unmark ${habit.title} today`) : t(`Completar ${habit.title} hoy`, `Complete ${habit.title} today`))}">${status.completed ? icon('check', 20) : '<span class="day-unchecked" aria-hidden="true"></span>'}</button>
      </div>
      <div class="habit-progress-copy"><strong>${esc(number(status.value))} <span>/ ${esc(number(status.target))} ${esc(status.unit)}</span></strong><strong class="habit-progress-percent">${percent}%</strong></div>
      <div class="habit-progress-track" role="progressbar" aria-label="${esc(t(`Progreso de ${habit.title}`, `Progress for ${habit.title}`))}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${status.percent}" aria-valuetext="${esc(`${number(status.value)} / ${number(status.target)} ${status.unit}`)}"><span style="width:${status.percent}%"></span></div>
      <div class="habit-quick-controls" aria-label="${t('Registrar avance de hoy', 'Log today’s progress')}">
        <button class="btn btn-secondary" type="button" data-action="habit-increment" data-id="${esc(habit.id)}" data-amount="${-status.step}" aria-label="${esc(t(`Restar ${number(status.step)} ${status.unit}`, `Subtract ${number(status.step)} ${status.unit}`))}" ${status.value === 0 ? 'disabled' : ''}>−${esc(number(status.step))}</button>
        <button class="btn btn-primary" type="button" data-action="habit-increment" data-id="${esc(habit.id)}" data-amount="${status.step}" aria-label="${esc(t(`Sumar ${number(status.step)} ${status.unit}`, `Add ${number(status.step)} ${status.unit}`))}">+${esc(number(status.step))} ${esc(status.unit)}</button>
        <form data-form="habit-progress" class="habit-exact-form"><input type="hidden" name="id" value="${esc(habit.id)}"><label class="sr-only" for="habit-value-${esc(habit.id)}">${t('Cantidad total de hoy', 'Today’s total amount')}</label><input id="habit-value-${esc(habit.id)}" name="value" type="number" min="0" step="any" inputmode="decimal" required value="${status.value}"><button type="submit" class="btn btn-secondary">${t('Registrar', 'Log')}</button></form>
      </div>
      <button type="button" class="btn btn-text record-habit-open" ${nav('habit-edit',{id:habit.id})}>${t('Ver hábito','View habit')}</button>
      <ul class="day-history" aria-label="${t('Historial de siete días', 'Seven-day history')}">${marks}</ul>
      <div class="habit-week-summary"><span>${Math.round(stats.weeklyCompletionRate)}% ${t('esta semana', 'this week')}</span><span>${icon('flame', 14)} ${stats.streak} ${t(stats.streak === 1 ? 'día seguido' : 'días seguidos', stats.streak === 1 ? 'day streak' : 'day streak')}</span></div>
    </article>`;
  }

  app.register('habits', () => {
    ensureHabitState(app.state);
    const days = Array.from({ length: 7 }, (_, index) => app.shift(app.today, index - 6));
    const habits = app.state.habits;
    const insights = app.habitInsights();
    return app.page({
      title: t('Hábitos', 'Habits'),
      subtitle: habits.length ? t(`${insights.completed} de ${habits.length} completados hoy`, `${insights.completed} of ${habits.length} completed today`) : '',
      body: `<div class="day-sections">
        ${habits.length ? `
          <section class="day-section">
            ${app.heading(t('Últimos 7 días', 'Last 7 days'))}
            <div class="day-habit-list">${habits.map((habit) => habitCard(habit, days)).join('')}</div>
          </section>
        ` : app.empty('repeat', t('Aún no tienes hábitos', 'No habits yet'), t('Crea tu primer hábito diario.', 'Create your first daily habit.'))}
        ${newButton(t('Nuevo hábito', 'New habit'), 'habit-new')}
      </div>`,
    });
  });

  function habitForm(habit) {
    if (habit) ensureHabitState({ habits: [habit] });
    return app.page({
      title: habit ? t('Editar hábito', 'Edit habit') : t('Nuevo hábito', 'New habit'),
      back: true,
      body: `<form class="card day-form" data-form="save-habit" data-habit-form>
        <input type="hidden" name="id" value="${esc(habit?.id ?? '')}">
        <div class="form-grid">
          <label class="field"><span>${t('Nombre', 'Name')}</span><input name="title" required maxlength="100" placeholder="${t('Ej. Tomar agua', 'E.g. Drink water')}" value="${esc(habit?.title ?? '')}"></label>
          <div class="habit-goal-fields"><label class="field"><span>${t('Objetivo diario', 'Daily goal')}</span><input name="target" type="number" min="0.000001" step="any" inputmode="decimal" required value="${habit?.target ?? 1}"></label>
          <label class="field"><span>${t('Unidad', 'Unit')}</span><input name="unit" maxlength="24" required placeholder="${t('L, minutos, pasos…', 'L, minutes, steps…')}" value="${esc(habit?.unit ?? t('vez', 'time'))}"></label></div>
          <label class="field"><span>${t('Cantidad de cada registro rápido', 'Amount for each quick log')}</span><input name="step" type="number" min="0.000001" step="any" inputmode="decimal" required value="${habit?.step ?? 1}"><small>${t('Ejemplo: objetivo 2 L y avance rápido de 0,25 L.', 'Example: a 2 L goal and a 0.25 L quick step.')}</small></label>
          ${habit ? `<p class="habit-edit-note">${t('El objetivo se actualiza para hoy y los próximos días. Tus registros anteriores conservan su objetivo y unidad.', 'The goal updates for today and future days. Earlier logs keep their goal and unit.')}</p><label class="planning-checkbox habit-unit-reset" data-habit-unit-reset hidden><input type="checkbox" name="resetUnit"><span>${t('Al cambiar la unidad, el avance de hoy empezará en 0. Confirmo este cambio.', 'Changing units starts today’s progress at 0. I confirm this change.')}</span></label><input type="hidden" name="originalUnit" value="${esc(habit.unit)}">` : ''}
        </div>${formActions()}
        ${habit ? `<button type="button" class="btn btn-danger day-delete" data-action="delete-habit" data-id="${esc(habit.id)}">${icon('trash', 17)} ${t('Eliminar hábito', 'Delete habit')}</button>` : ''}
      </form>`,
    });
  }

  app.register('habit-new', () => habitForm());
  app.register('habit-edit', ({ id }) => {
    const habit = app.state.habits.find((item) => item.id === id);
    return habit ? habitForm(habit) : app.page({ title: t('Hábito no disponible', 'Habit unavailable'), back: true, body: app.empty('repeat', t('Hábito no disponible', 'Habit unavailable'), t('Vuelve a Hábitos para ver tus registros.', 'Return to Habits to see your logs.')) });
  });

  app.action('delete-habit', async ({ id }) => {
    const habit = app.state.habits.find(item => item.id === id);
    if (!habit || !app.confirmDeletion || !app.commitState) return false;
    return app.confirmDeletion({
      title: t('Eliminar hábito', 'Delete habit'),
      description: t(`Se eliminará «${habit.title}» junto con sus avances e historial.`, `“${habit.title}” will be deleted along with its progress and history.`),
      onConfirm: async () => {
        const ok = await app.commitState({ ...app.state, habits: app.state.habits.filter(item => item.id !== id) }, t('Hábito eliminado', 'Habit deleted'));
        if (ok) app.go('habits', {}, { replace: true });
        return ok;
      },
    });
  });

  if (typeof document !== 'undefined') document.addEventListener('input', ({ target }) => {
    if (target.name !== 'unit') return;
    const form = target.closest?.('[data-habit-form]');
    const notice = form?.querySelector('[data-habit-unit-reset]');
    if (!notice) return;
    const changed = target.value.trim() !== form.elements.originalUnit.value;
    notice.hidden = !changed;
    notice.querySelector('input').required = changed;
    if (!changed) notice.querySelector('input').checked = false;
  });

  app.form('save-habit', (data) => {
    const title = data.get('title').trim();
    if (!title) {
      app.toast(t('Escribe el nombre del hábito.', 'Enter the habit name.'));
      return;
    }

    const id = data.get('id');
    const habit = app.state.habits.find((item) => item.id === id);
    if (id && !habit) return;
    if (habit) ensureHabitState({ habits: [habit] });
    const target = Number(data.get('target') ?? 1);
    const step = Number(data.get('step') ?? 1);
    const unit = String(data.get('unit') ?? t('vez', 'time')).trim();
    if (!Number.isFinite(target) || target <= 0 || !Number.isFinite(step) || step <= 0 || !unit) {
      app.toast(t('Escribe un objetivo y un avance mayores que 0, y una unidad.', 'Enter a goal and step above 0, and a unit.'));
      return;
    }
    if (habit) {
      const unitChanged = unit !== habit.unit;
      if (unitChanged && !data.has('resetUnit')) {
        app.toast(t('Confirma que el avance de hoy comenzará en 0 con la nueva unidad.', 'Confirm that today’s progress will start at 0 with the new unit.'));
        return;
      }
      const value = unitChanged ? 0 : habitStatus(habit, app.today).value;
      Object.assign(habit, { title, target, unit, step });
      habit.logs[app.today] = { ...habit.logs[app.today], value, target, unit };
      setHabitProgress(habit, app.today, value);
    } else app.state.habits.push({ id: app.id(), title, history: [], target, unit, step, logs: {} });
    app.save(habit ? t('Hábito actualizado', 'Habit updated') : t('Hábito creado', 'Habit created'));
    app.back();
  });

  app.action('habit-increment', ({ id, amount }) => {
    const habit = app.state.habits.find((item) => item.id === id);
    if (!habit) return;
    const before = habitStatus(habit, app.today);
    const after = incrementHabit(habit, app.today, Number(amount));
    app.render();
    app.save(!before.completed && after.completed ? t('Objetivo alcanzado. ¡Buen avance!', 'Goal reached. Great progress!') : t('Avance guardado', 'Progress saved'));
  });

  const pastDay=day=>/^\d{4}-\d{2}-\d{2}$/.test(day??'')&&Number.isFinite(Date.parse(`${day}T12:00:00Z`))&&new Date(`${day}T12:00:00Z`).toISOString().slice(0,10)===day&&day<=app.today;
  app.register('habit-history',({id,day=app.today}={})=>{
    const selected=pastDay(day)?day:app.today,habit=app.state.habits.find(h=>h.id===id)??app.state.habits[0];
    const entry=habit?.logs?.[selected];
    return app.page({title:t('Avance de otro día','Progress from another day'),back:true,body:habit?`<div class="catch-stack"><form class="card catch-card" data-form="habit-history-pick"><label class="field"><span>${t('Hábito','Habit')}</span><select name="id">${app.state.habits.map(h=>`<option value="${esc(h.id)}" ${h.id===habit.id?'selected':''}>${esc(h.title)}</option>`).join('')}</select></label><label class="field"><span>${t('Fecha','Date')}</span><input name="day" type="date" required max="${app.today}" value="${selected}"></label><button class="btn btn-secondary" type="submit">${t('Revisar este día','Review this day')}</button></form><form class="card catch-card" data-form="habit-progress"><h2>${esc(habit.title)} · ${esc(app.date(selected))}</h2><p>${t('Anota el total del día. No se suma al valor anterior. Una fecha vacía significa sin registro.','Enter the daily total. It replaces the previous value; it is not added. An empty date means unrecorded.')}</p><input type="hidden" name="id" value="${esc(habit.id)}"><input type="hidden" name="day" value="${selected}"><label class="field"><span>${t('Cantidad registrada','Recorded amount')}</span><input name="value" type="number" min="0" step="any" required value="${entry?.value??''}"></label><label class="field"><span>${t('Objetivo de ese día','Goal for that day')}</span><input name="target" type="number" min="0.000001" step="any" required ${entry?'readonly':''} value="${entry?.target??(selected===app.today?habit.target:'')}"></label><label class="field"><span>${t('Unidad de ese día','Unit for that day')}</span><input name="unit" maxlength="24" required ${entry?'readonly':''} value="${esc(entry?.unit??(selected===app.today?habit.unit:''))}"></label><div class="form-actions"><button class="btn btn-secondary" type="button" data-action="back">${t('Cancelar','Cancel')}</button><button class="btn btn-primary" type="submit">${t('Guardar avance','Save progress')}</button></div></form></div>`:app.empty('habit',t('Primero crea un hábito','Create a habit first'),t('Luego podrás completar días anteriores.','Then you can fill in earlier days.'),`<button class="btn btn-primary" type="button" ${nav('habit-new')}>${t('Nuevo hábito','New habit')}</button>`)});
  });
  app.form('habit-history-pick',data=>{if(pastDay(data.get('day')))app.go('habit-history',{id:data.get('id'),day:data.get('day')},{replace:true});});
  app.form('habit-progress', async (data) => {
    const next=structuredClone(app.state);
    const habit = next.habits.find((item) => item.id === data.get('id'));
    const day=data.get('day')??app.today;
    if(!pastDay(day)){app.toast(t('Elige una fecha válida hasta hoy.','Choose a valid date up to today.'));return;}
    const raw = String(data.get('value') ?? '').trim().replace(',', '.');
    const value = Number(raw);
    if (!habit) return;
    if (!raw || !Number.isFinite(value) || value < 0) { app.toast(t('Escribe una cantidad válida desde 0.', 'Enter a valid amount from 0.')); return; }
    if(day<app.today&&!habit.logs?.[day]){
      const target=Number(data.get('target')),unit=String(data.get('unit')??'').trim();
      if(!Number.isFinite(target)||target<=0||!unit){app.toast(t('Indica el objetivo y la unidad que tenías ese día.','Enter the goal and unit you used that day.'));return;}
      habit.logs??={};habit.logs[day]={value:0,target,unit};
    }
    const before = habitStatus(habit, day);
    const after = setHabitProgress(habit, day, value);
    const message=!before.completed&&after.completed?t('Objetivo alcanzado. ¡Buen avance!','Goal reached. Great progress!'):t('Avance guardado','Progress saved');
    if(app.commitState){if(!await app.commitState(next,message))return;}else{app.state=next;app.save(message);app.render();}
  });

  app.action('toggle-habit', ({ id }) => {
    const habit = app.state.habits.find((item) => item.id === id);
    if (!habit) return;

    const status = habitStatus(habit, app.today);
    const done = status.completed;
    setHabitProgress(habit, app.today, done ? 0 : status.target);
    app.render();
    app.save(done ? t('Hábito desmarcado', 'Habit unchecked') : t('Hábito completado', 'Habit completed'));
  });
}
