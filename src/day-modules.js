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
      { id: 'habit-water', title: 'Tomar 2 L de agua', history: [-6, -4, -3, -1].map(day) },
      { id: 'habit-read', title: 'Leer 10 minutos', history: [-5, -3, -2, -1, 0].map(day) },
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

  function reminderRow(reminder, group) {
    const title = esc(reminder.title);
    const scheduled = `${esc(app.date(reminder.date))} · ${esc(reminder.time)}`;
    const completion = reminder.completed ? '' : `
      <button type="button" class="icon-btn day-check" data-action="complete-reminder" data-id="${esc(reminder.id)}" aria-label="${t('Completar', 'Complete')} ${title}">${icon('check', 20)}</button>`;

    return `<div class="list-row day-reminder-row">
      <button type="button" class="day-reminder-link" ${nav('reminder-edit', { id: reminder.id })} aria-label="${t('Editar', 'Edit')} ${title}">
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
    const date = reminder?.date ?? app.today;
    const time = reminder?.time ?? '17:00';

    return app.page({
      title: reminder ? t('Editar recordatorio', 'Edit reminder') : t('Nuevo recordatorio', 'New reminder'),
      back: true,
      body: `<form class="card day-form" data-form="save-reminder">
        ${reminder ? `<input type="hidden" name="id" value="${esc(reminder.id)}">` : ''}
        <div class="form-grid">
          <label class="field"><span>${t('Título', 'Title')}</span><input name="title" required maxlength="100" placeholder="${t('Ej. Pagar internet', 'E.g. Pay internet bill')}" value="${esc(reminder?.title ?? '')}"></label>
          <div class="day-schedule">
            <label class="field"><span>${t('Fecha', 'Date')}</span><input type="date" name="date" required value="${esc(date)}"></label>
            <label class="field"><span>${t('Hora', 'Time')}</span><input type="time" name="time" required value="${esc(time)}"></label>
          </div>
        </div>
        ${formActions()}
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

  app.form('save-reminder', (data) => {
    const title = data.get('title').trim();
    if (!title) {
      app.toast(t('Escribe un título.', 'Enter a title.'));
      return;
    }

    const id = data.get('id');
    const date = data.get('date');
    const time = data.get('time');
    const reminders = app.state.reminders;
    const reminder = reminders.find((item) => item.id === id);
    if (reminder) {
      Object.assign(reminder, { title, date, time });
    } else {
      reminders.push({ id: app.id(), title, date, time, completed: false });
    }
    app.save(reminder ? t('Cambios guardados', 'Changes saved') : t('Recordatorio creado', 'Reminder created'));
    app.back();
  });

  app.action('cancel-day-form', () => app.back());

  app.action('complete-reminder', ({ id }) => {
    const reminder = app.state.reminders.find((item) => item.id === id);
    if (!reminder || reminder.completed) return;

    reminder.completed = true;
    app.render();
    app.save(t('Recordatorio completado', 'Reminder completed'));
  });

  function habitCard(habit, days) {
    const title = esc(habit.title);
    const done = habit.history.includes(app.today);
    const progress = days.filter((date) => habit.history.includes(date)).length;
    const marks = days.map((date) => {
      const marked = habit.history.includes(date);
      const today = date === app.today;
      const weekday = today ? t('Hoy', 'Today') : new Intl.DateTimeFormat(app.locale ?? 'es-EC', { weekday: 'short', timeZone: 'UTC' }).format(new Date(`${date}T12:00:00Z`)).replace('.', '');
      const dateStatus = `${esc(app.date(date))}, ${marked ? t('completado', 'completed') : t('pendiente', 'pending')}`;

      return `<li class="day-mark ${today ? 'day-mark-today' : ''}" aria-label="${dateStatus}">
        <span class="day-mark-label" aria-hidden="true">${weekday}</span>
        <span class="day-mark-dot ${marked ? 'day-mark-done' : ''}" aria-hidden="true">${marked ? icon('check', 15) : '<span></span>'}</span>
      </li>`;
    }).join('');

    return `<article class="card day-habit-card">
      <div class="day-habit-header">
        <span class="leading day-leading day-upcoming">${icon('repeat', 20)}</span>
        <div class="row-copy"><h2 class="row-title">${title}</h2><p class="row-meta">${progress} ${t('de 7 días', 'of 7 days')}</p></div>
        <button type="button" class="icon-btn day-check ${done ? 'day-checked' : ''}" data-action="toggle-habit" data-id="${esc(habit.id)}" aria-pressed="${done}" aria-label="${esc(t(`Marcar ${habit.title} hoy`, `Mark ${habit.title} today`))}">${done ? icon('check', 20) : '<span class="day-unchecked" aria-hidden="true"></span>'}</button>
      </div>
      <ul class="day-history" aria-label="${t('Historial de siete días', 'Seven-day history')}">${marks}</ul>
    </article>`;
  }

  app.register('habits', () => {
    const days = Array.from({ length: 7 }, (_, index) => app.shift(app.today, index - 6));
    const habits = app.state.habits;
    const doneToday = habits.filter((habit) => habit.history.includes(app.today)).length;
    return app.page({
      title: t('Hábitos', 'Habits'),
      subtitle: habits.length ? t(`${doneToday} de ${habits.length} completados hoy`, `${doneToday} of ${habits.length} completed today`) : '',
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

  app.register('habit-new', () => app.page({
    title: t('Nuevo hábito', 'New habit'),
    back: true,
    body: `<form class="card day-form" data-form="save-habit">
      <div class="form-grid">
        <label class="field"><span>${t('Nombre', 'Name')}</span><input name="title" required maxlength="100" placeholder="${t('Ej. Caminar 20 minutos', 'E.g. Walk for 20 minutes')}"></label>
      </div>
      ${formActions()}
    </form>`,
  }));

  app.form('save-habit', (data) => {
    const title = data.get('title').trim();
    if (!title) {
      app.toast(t('Escribe el nombre del hábito.', 'Enter the habit name.'));
      return;
    }

    app.state.habits.push({ id: app.id(), title, history: [] });
    app.save(t('Hábito creado', 'Habit created'));
    app.back();
  });

  app.action('toggle-habit', ({ id }) => {
    const habit = app.state.habits.find((item) => item.id === id);
    if (!habit) return;

    const done = habit.history.includes(app.today);
    if (done) {
      habit.history = habit.history.filter((date) => date !== app.today);
    } else {
      habit.history.push(app.today);
    }
    app.render();
    app.save(done ? t('Hábito desmarcado', 'Habit unchecked') : t('Hábito completado', 'Habit completed'));
  });
}
