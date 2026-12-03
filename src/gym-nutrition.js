export function seedGymNutrition(today) {
  const yesterday = offsetDate(today, -1);
  const tomorrow = offsetDate(today, 1);
  return {
    routines: [
      {
        id: 'upper-body', title: 'Tren superior', date: today, time: '17:30',
        exercises: ['Press de banca', 'Remo con mancuerna', 'Press militar'],
      },
      {
        id: 'lower-body', title: 'Tren inferior', date: tomorrow, time: '17:30',
        exercises: ['Sentadilla', 'Peso muerto rumano', 'Elevación de talones'],
      },
    ],
    sessions: [
      {
        id: 'upper-body-previous', routineId: 'upper-body', title: 'Tren superior', date: offsetDate(today, -3),
        exercises: [
          { name: 'Press de banca', sets: [{ kg: 35, reps: 10 }, { kg: 37.5, reps: 8 }] },
          { name: 'Remo con mancuerna', sets: [{ kg: 14, reps: 12 }, { kg: 16, reps: 10 }] },
          { name: 'Press militar', sets: [{ kg: 15, reps: 10 }, { kg: 17.5, reps: 8 }] },
        ],
      },
    ],
    meals: [
      {
        id: 'meal-yesterday', date: yesterday, time: '13:00', title: 'Almuerzo', consumed: true,
        foods: [{ name: 'Lentejas con arroz', portion: '1 plato' }, { name: 'Aguacate', portion: '½ unidad' }],
        nutrients: {},
      },
      {
        id: 'meal-breakfast', date: today, time: '08:00', title: 'Desayuno', consumed: true,
        foods: [{ name: 'Avena con yogur', portion: '1 tazón' }, { name: 'Banano', portion: '1 unidad' }],
        nutrients: { calories: 330, protein: 15, carbs: 45, fat: 10 },
      },
      {
        id: 'meal-lunch', date: today, time: '13:30', title: 'Almuerzo', consumed: false,
        foods: [
          { name: 'Pollo a la plancha', portion: '150 g' },
          { name: 'Arroz integral', portion: '½ taza' },
          { name: 'Ensalada verde', portion: '1 taza' },
        ],
        nutrients: {},
      },
      {
        id: 'meal-dinner', date: today, time: '19:30', title: 'Cena', consumed: false,
        foods: [{ name: 'Crema de zapallo', portion: '1 plato' }, { name: 'Pan integral', portion: '1 rebanada' }],
        nutrients: {},
      },
      {
        id: 'meal-tomorrow', date: tomorrow, time: '08:30', title: 'Desayuno', consumed: false,
        foods: [{ name: 'Tostadas integrales con huevo', portion: '2 tostadas' }, { name: 'Papaya', portion: '1 taza' }],
        nutrients: {},
      },
    ],
    mealTemplates: [
      {
        id: 'recipe-oats', title: 'Tazón de yogur y avena',
        foods: [
          { name: 'Yogur natural', portion: '150 g' },
          { name: 'Avena', portion: '40 g' },
          { name: 'Banano', portion: '1 unidad' },
        ],
        nutrients: { calories: 330, protein: 15, carbs: 45, fat: 10 },
      },
    ],
  };
}

function offsetDate(iso, days) {
  const date = new Date(`${iso}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

const nutrients = [
  { id: 'calories', label: 'Calorías', en: 'Calories', unit: 'kcal' },
  { id: 'protein', label: 'Proteínas', en: 'Protein', unit: 'g' },
  { id: 'carbs', label: 'Carbohidratos', en: 'Carbohydrates', unit: 'g' },
  { id: 'fat', label: 'Grasas', en: 'Fat', unit: 'g' },
];

const exerciseKey = (name) => name.trim().toLocaleLowerCase('es');
const plannedExercises = (routine) => routine.exercises.map((exercise) => (
  typeof exercise === 'string' ? { name: exercise, sets: 1 } : exercise
));

function requireText(field, message) {
  const content = field.value.trim();
  if (content) return content;
  field.setCustomValidity(message);
  field.reportValidity();
  field.addEventListener('input', () => field.setCustomValidity(''), { once: true });
  return null;
}

export function registerGymNutrition(app) {
  const { esc, icon } = app;
  const t = (es, en) => app.t ? app.t(es, en) : es;
  const number = (value) => new Intl.NumberFormat(app.locale ?? 'es-ES', { maximumFractionDigits: 3 }).format(value);
  const backButton = () => `<button type="button" class="btn btn-text" data-action="training-back">${t('Cancelar', 'Cancel')}</button>`;
  const controls = (label) => `<div class="form-actions">${backButton()}<button class="btn btn-primary" type="submit">${esc(label)}</button></div>`;
  const forward = () => `<span class="lm-gn-chevron" aria-hidden="true">${icon('chevron-right', 19)}</span>`;

  function dayLabel(date) {
    if (date === app.today) return t('Hoy', 'Today');
    if (date === app.shift(app.today, -1)) return t('Ayer', 'Yesterday');
    if (date === app.shift(app.today, 1)) return t('Mañana', 'Tomorrow');
    return app.date(date);
  }

  function scheduledRoutines() {
    return app.state.routines.filter((item) => item.date && item.time
      && !app.state.sessions.some((session) => session.routineId === item.id && session.date === item.date))
      .sort((first, second) => `${first.date}T${first.time}`.localeCompare(`${second.date}T${second.time}`));
  }

  app.nextRoutine = () => {
    const routine = scheduledRoutines().find((item) => `${item.date}T${item.time}` >= (app.now ?? app.today));
    if (!routine) return null;
    return { id: routine.id, title: routine.title, detail: `${dayLabel(routine.date)}, ${routine.time} · ${exerciseCount(routine)}` };
  };

  app.gymRecommendation = () => {
    const routine = scheduledRoutines().find((item) => item.date === app.today);
    if (!routine) return null;
    for (const { name } of plannedExercises(routine)) {
      const kg = lastWeight(name);
      if (kg !== null) return { id: routine.id, title: routine.title, exercise: name, kg, time: routine.time };
    }
    return null;
  };

  app.nextMeal = () => {
    const meal = app.state.meals.filter((item) => !item.consumed && `${item.date}T${item.time}` >= (app.now ?? app.today))
      .sort((first, second) => `${first.date}T${first.time}`.localeCompare(`${second.date}T${second.time}`))[0];
    if (!meal) return null;
    const timing = `${dayLabel(meal.date)}, ${meal.time}`;
    return { id: meal.id, title: meal.title, detail: meal.foods[0] ? `${meal.foods[0].name} · ${timing}` : timing };
  };

  app.action('training-back', () => app.back());

  function exerciseCount(routine) {
    const count = routine.exercises.length;
    return `${count} ${count === 1 ? t('ejercicio', 'exercise') : t('ejercicios', 'exercises')}`;
  }

  function routineRow(routine, inPicker = false) {
    const target = inPicker ? `data-action="select-routine" data-id="${esc(routine.id)}"` : app.nav('session-new', { id: routine.id });
    const schedule = routine.date && routine.time ? ` · ${dayLabel(routine.date)}, ${routine.time}` : '';
    const row = `<button type="button" class="list-row" ${target}>
      <span class="leading lm-gym-tint">${icon('dumbbell', 21)}</span>
      <span class="row-copy"><span class="row-title">${esc(routine.title)}</span><span class="row-meta">${esc(exerciseCount(routine) + schedule)}</span></span>
      ${forward()}
    </button>`;
    return inPicker ? row : `<article class="lm-gym-routine">${row}
      <div class="lm-gym-routine-actions">
        <button type="button" class="btn btn-text" ${app.nav('routine-edit', { id: routine.id })} aria-label="${esc(t('Editar ', 'Edit ') + routine.title)}">${icon('edit', 16 )} ${t('Editar', 'Edit')}</button>
        <button type="button" class="btn btn-text" ${app.nav('routine-copy', { id: routine.id })} aria-label="${esc(t('Duplicar ', 'Duplicate ') + routine.title)}">${icon('plus', 16 )} ${t('Duplicar', 'Duplicate')}</button>
      </div>
    </article>`;
  }

  function sessionRow(session) {
    const count = session.exercises.reduce((total, exercise) => total + exercise.sets.length, 0);
    return `<button type="button" class="list-row" ${app.nav('session-detail', { id: session.id })}>
      <span class="leading lm-gym-tint">${icon('history', 21)}</span>
      <span class="row-copy"><span class="row-title">${esc(session.title)}</span><span class="row-meta">${esc(app.date(session.date))} · ${count} ${count === 1 ? t('serie', 'set') : t('series', 'sets')}</span></span>
      ${forward()}
    </button>`;
  }

  app.register('gym', ({ tab = 'routines' } = {}) => {
    const history = tab === 'history';
    const next = app.nextRoutine();
    const create = `<button class="btn btn-secondary" type="button" ${app.nav('routine-new')}>${icon('plus', 18)}${t('Nueva rutina', 'New routine')}</button>`;
    const tabs = `<div class="segment lm-gym-tabs" aria-label="${t('Vistas de Gym', 'Gym views')}">
      <button type="button" data-action="gym-tab" data-tab="routines" class="${history ? '' : 'active'}" aria-pressed="${!history}">${t('Rutinas', 'Routines')}</button>
      <button type="button" data-action="gym-tab" data-tab="history" class="${history ? 'active' : ''}" aria-pressed="${history}">${t('Historial', 'History')}</button>
    </div>`;
    const upcoming = next ? `<article class="card lm-module-feature lm-gym-feature">
      <div class="lm-feature-icon">${icon('dumbbell', 25)}</div>
      <p class="lm-module-kicker">${t('Próxima rutina', 'Next routine')}</p><h2>${esc(next.title)}</h2>
      <p>${esc(next.detail)}</p>
      <button type="button" class="btn btn-primary" ${app.nav('session-new', { id: next.id })}>${t('Iniciar sesión', 'Start session')}</button>
    </article>` : '';
    const routines = `${upcoming}${app.heading(t('Rutinas guardadas', 'Saved routines'), '', create)}
      ${app.state.routines.length ? `<div class="list-card">${app.state.routines.map((routine) => routineRow(routine)).join('')}</div>` : app.empty('dumbbell', t('Aún no hay rutinas', 'No routines yet'), t('Agrega tus ejercicios para iniciar una sesión.', 'Add your exercises to start a session.'))}`;
    const sessions = `${app.heading(t('Sesiones realizadas', 'Completed sessions'))}
      ${app.state.sessions.length ? `<div class="list-card">${app.state.sessions.map(sessionRow).join('')}</div>` : app.empty('history', t('Aún no hay sesiones', 'No sessions yet'), t('Las sesiones finalizadas aparecerán aquí.', 'Completed sessions will appear here.'))}`;
    return app.page({ title: t('Gym', 'Gym'), body: `<div class="lm-gn-stack">${tabs}${history ? sessions : routines}</div>` });
  });

  app.action('gym-tab', ({ tab }) => app.go('gym', { tab }, { replace: true }));

  function routineExerciseRow(index, count, { name = '', sets = 1 } = {}) {
    return `<div class="lm-gym-plan-row" data-repeat-row>
      <div class="lm-gym-plan-fields">
        <label class="field"><span data-exercise-label>${t('Ejercicio', 'Exercise')} ${index}</span><input name="exercise" maxlength="80" required placeholder="${t('Ej. Sentadilla', 'E.g. Squat')}" value="${esc(name)}"></label>
        <label class="field"><span>${t('Series', 'Sets')}</span><input name="setCount" type="number" inputmode="numeric" min="1" max="12" step="1" value="${sets}" required></label>
      </div>
      <div class="lm-gym-plan-actions" aria-label="${t('Orden del ejercicio', 'Exercise order')} ${index}">
        <button type="button" class="icon-btn lm-gym-move-up" data-action="move-exercise" data-step="-1" aria-label="${t('Subir ejercicio', 'Move exercise up')} ${index}" ${index === 1 ? 'disabled' : ''}>${icon('chevron-down', 18)}</button>
        <button type="button" class="icon-btn" data-action="move-exercise" data-step="1" aria-label="${t('Bajar ejercicio', 'Move exercise down')} ${index}" ${index === count ? 'disabled' : ''}>${icon('chevron-down', 18)}</button>
        <button type="button" class="icon-btn" data-action="remove-exercise" aria-label="${t('Quitar ejercicio', 'Remove exercise')} ${index}" ${count === 1 ? 'disabled' : ''}>${icon('trash', 18)}</button>
      </div>
    </div>`;
  }

  function addButton(action, label) {
    return `<button type="button" class="btn btn-secondary lm-gn-add" data-action="${action}">${icon('plus', 18)}${esc(label)}</button>`;
  }

  function routineForm({ id, duplicate = false } = {}) {
    const source = app.state.routines.find((item) => item.id === id);
    if (id && !source) return app.page({ title: t('Rutina', 'Routine'), back: true, body: app.empty('dumbbell', t('Rutina no encontrada', 'Routine not found'), t('Vuelve a Gym para ver las rutinas guardadas.', 'Return to Gym to see saved routines.')) });
    const exercises = source ? plannedExercises(source) : [{}];
    const existingTitle = source?.title ?? '';
    const title = duplicate ? `${existingTitle.slice(0, 62)} ${t('(copia)', '(copy)')}` : existingTitle;
    return app.page({ title: duplicate ? t('Duplicar rutina', 'Duplicate routine') : source ? t('Editar rutina', 'Edit routine') : t('Nueva rutina', 'New routine'), back: true,
      body: `<form data-form="routine-save" data-id="${esc(duplicate ? '' : id)}" class="lm-gn-stack">
        <div class="card lm-gn-form-card">
          <label class="field"><span>${t('Nombre de la rutina', 'Routine name')}</span><input name="title" required maxlength="70" placeholder="${t('Ej. Fuerza de piernas', 'E.g. Leg strength')}" value="${esc(title)}"></label>
        </div>
        <section class="card lm-gn-form-card" aria-label="${t('Programación', 'Schedule')}">
          <h2>${t('Programación', 'Schedule')} <small>${t('(opcional)', '(optional)')}</small></h2>
          <div class="lm-gn-two">
            <label class="field"><span>${t('Fecha', 'Date')}</span><input name="date" type="date" value="${esc(duplicate ? '' : source?.date)}"></label>
            <label class="field"><span>${t('Hora', 'Time')}</span><input name="time" type="time" value="${esc(duplicate ? '17:30' : source?.time || '17:30')}"></label>
          </div>
        </section>
        <section class="card lm-gn-form-card" aria-label="${t('Ejercicios de la rutina', 'Routine exercises')}">
          <h2>${t('Ejercicios', 'Exercises')}</h2><div class="lm-gn-repeat" data-repeat>${exercises.map((exercise, index) => routineExerciseRow(index + 1, exercises.length, exercise)).join('')}</div>
          ${addButton('add-exercise', t('Agregar ejercicio', 'Add exercise'))}
        </section>${controls(t('Guardar rutina', 'Save routine'))}
      </form>`,
    });
  }

  app.register('routine-new', routineForm);
  app.register('routine-edit', routineForm);
  app.register('routine-copy', ({ id }) => routineForm({ id, duplicate: true }));

  function refreshExerciseOrder(list) {
    const count = list.children.length;
    [...list.children].forEach((row, index) => {
      const number = index + 1;
      row.querySelector('[data-exercise-label]').textContent = `${t('Ejercicio', 'Exercise')} ${number}`;
      row.querySelector('.lm-gym-plan-actions').setAttribute('aria-label', `${t('Orden del ejercicio', 'Exercise order')} ${number}`);
      const [up, down, remove] = row.querySelectorAll('.lm-gym-plan-actions button');
      up.disabled = number === 1;
      down.disabled = number === count;
      remove.disabled = count === 1;
      up.setAttribute('aria-label', `${t('Subir ejercicio', 'Move exercise up')} ${number}`);
      down.setAttribute('aria-label', `${t('Bajar ejercicio', 'Move exercise down')} ${number}`);
      remove.setAttribute('aria-label', `${t('Quitar ejercicio', 'Remove exercise')} ${number}`);
    });
  }

  app.action('add-exercise', (_, button) => {
    const list = button.parentElement.querySelector('[data-repeat]');
    const next = list.children.length + 1;
    list.insertAdjacentHTML('beforeend', routineExerciseRow(next, next));
    refreshExerciseOrder(list);
    list.lastElementChild.querySelector('input').focus();
  });

  app.action('remove-exercise', (_, button) => {
    const row = button.closest('[data-repeat-row]');
    const list = row.parentElement;
    if (list.children.length === 1) return;
    row.remove();
    refreshExerciseOrder(list);
    list.parentElement.querySelector('[data-action="add-exercise"]').focus();
  });

  app.action('move-exercise', ({ step }, button) => {
    const row = button.closest('[data-repeat-row]');
    const previous = step === '-1';
    const sibling = previous ? row.previousElementSibling : row.nextElementSibling;
    if (!sibling) return;
    if (previous) sibling.before(row);
    else sibling.after(row);
    refreshExerciseOrder(row.parentElement);
    row.querySelector('[name="exercise"]').focus();
  });

  app.form('routine-save', (_, form) => {
    const title = requireText(form.elements.title, t('Escribe un nombre para la rutina.', 'Enter a name for the routine.'));
    if (!title) return;
    const exercises = [];
    for (const row of form.querySelectorAll('[data-repeat-row]')) {
      const name = requireText(row.querySelector('[name="exercise"]'), t('Escribe el nombre del ejercicio.', 'Enter the exercise name.'));
      if (!name) return;
      exercises.push({ name, sets: row.querySelector('[name="setCount"]').valueAsNumber });
    }
    const date = form.elements.date.value;
    const time = date && (form.elements.time.value || '17:30');
    const existing = app.state.routines.find((item) => item.id === form.dataset.id);
    const changes = { title, exercises, date, time };
    if (existing) Object.assign(existing, changes);
    else app.state.routines.push({ id: app.id(), ...changes });
    app.back();
    app.save(t('Rutina guardada', 'Routine saved'));
  });

  function lastWeight(name) {
    const key = exerciseKey(name);
    for (const session of app.state.sessions) {
      const exercise = session.exercises.find((item) => exerciseKey(item.name) === key);
      if (exercise?.sets.length) return exercise.sets.at(-1).kg;
    }
    return null;
  }

  function setRow(index) {
    return `<div class="lm-gym-set" data-set-row>
      <span class="lm-gym-set-number" aria-label="${t('Serie', 'Set')} ${index}" data-set-number>${index}</span>
      <label class="field"><span>${t('Peso (kg)', 'Weight (kg)')}</span><input type="number" inputmode="decimal" step="any" min="0" name="kg" placeholder="0"></label>
      <label class="field"><span>${t('Reps.', 'Reps.')}</span><input type="number" inputmode="numeric" step="1" min="1" name="reps" placeholder="0"></label>
      ${index === 1 ? '' : `<button type="button" class="icon-btn lm-gn-remove" data-action="remove-set" aria-label="${t('Quitar serie', 'Remove set')} ${index}">${icon('trash', 18)}</button>`}
    </div>`;
  }

  function exerciseSection({ name, sets }) {
    const kg = lastWeight(name);
    return `<section class="card lm-gn-form-card lm-gym-exercise" data-exercise="${esc(name)}">
      <div><h2>${esc(name)}</h2><p class="lm-gn-muted">${kg === null ? t('Primer registro', 'First entry') : `${t('Último peso', 'Last weight')} · ${number(kg)} kg`}</p></div>
      <div class="lm-gn-repeat" data-sets>${Array.from({ length: sets }, (_, index) => setRow(index + 1)).join('')}</div>${addButton('add-set', t('Agregar serie', 'Add set'))}
    </section>`;
  }

  app.register('session-new', ({ id } = {}) => {
    const routine = app.state.routines.find((item) => item.id === id);
    if (!routine) {
      return app.page({ title: t('Iniciar sesión', 'Start session'), back: true, body: `<div class="lm-gn-stack">
        ${app.heading(t('Elige una rutina', 'Choose a routine'))}
        ${app.state.routines.length ? `<div class="list-card">${app.state.routines.map((choice) => routineRow(choice, true)).join('')}</div>` : app.empty('dumbbell', t('Aún no hay rutinas', 'No routines yet'), t('Crea tu primera rutina para empezar.', 'Create your first routine to get started.'), `<button class="btn btn-primary" type="button" ${app.nav('routine-new')}>${t('Nueva rutina', 'New routine')}</button>`)}
        </div>` });
    }
    return app.page({ title: routine.title, eyebrow: t('Sesión de gym', 'Gym session'), back: true, body: `<form data-form="gym-session" data-routine-id="${esc(routine.id)}" data-routine-title="${esc(routine.title)}" class="lm-gn-stack">
      ${plannedExercises(routine).map(exerciseSection).join('')}
      ${controls(t('Finalizar sesión', 'Finish session'))}
    </form>` });
  });

  app.action('select-routine', ({ id }) => app.go('session-new', { id }, { replace: true }));

  app.action('add-set', (_, button) => {
    const list = button.parentElement.querySelector('[data-sets]');
    list.insertAdjacentHTML('beforeend', setRow(list.children.length + 1));
    list.lastElementChild.querySelector('[name="kg"]').focus();
  });

  app.action('remove-set', (_, button) => {
    const row = button.closest('[data-set-row]');
    const list = row.parentElement;
    row.remove();
    [...list.children].forEach((item, index) => {
      const label = item.querySelector('[data-set-number]');
      label.textContent = index + 1;
      label.setAttribute('aria-label', `${t('Serie', 'Set')} ${index + 1}`);
      item.querySelector('button')?.setAttribute('aria-label', `${t('Quitar serie', 'Remove set')} ${index + 1}`);
    });
    list.parentElement.querySelector('[data-action="add-set"]').focus();
  });

  app.form('gym-session', (_, form) => {
    const exercises = [];
    for (const section of form.querySelectorAll('[data-exercise]')) {
      const sets = [];
      for (const series of section.querySelectorAll('[data-set-row]')) {
        const kg = series.querySelector('[name="kg"]');
        const reps = series.querySelector('[name="reps"]');
        if (!kg.value && !reps.value) continue;
        if (!requireText(kg, t('Ingresa el peso en kg.', 'Enter the weight in kg.')) || !requireText(reps, t('Ingresa las repeticiones.', 'Enter the repetitions.'))) return;
        sets.push({ kg: kg.valueAsNumber, reps: reps.valueAsNumber });
      }
      if (sets.length) exercises.push({ name: section.dataset.exercise, sets });
    }
    if (!exercises.length) {
      app.toast(t('Registra al menos una serie para finalizar', 'Record at least one set to finish'));
      form.querySelector('[name="kg"]').focus();
      return;
    }
    app.state.sessions.unshift({ id: app.id(), routineId: form.dataset.routineId, title: form.dataset.routineTitle, date: app.today, exercises });
    app.go('gym', { tab: 'history' }, { replace: true });
    app.save(t('Sesión guardada en el historial', 'Session saved in history'));
  });

  app.register('session-detail', ({ id } = {}) => {
    const session = app.state.sessions.find((item) => item.id === id);
    if (!session) return app.page({ title: t('Sesión', 'Session'), back: true, body: app.empty('history', t('Sesión no encontrada', 'Session not found'), t('Vuelve al historial para abrir una sesión.', 'Return to history to open a session.')) });
    return app.page({ title: session.title, eyebrow: t('Historial de gym', 'Gym history'), subtitle: app.date(session.date, 'long'), back: true,
      body: `<div class="lm-gn-stack">${session.exercises.map((exercise) => `<section class="card lm-gn-form-card">
        <h2>${esc(exercise.name)}</h2>
        <table class="lm-gym-history"><thead><tr><th scope="col">${t('Serie', 'Set')}</th><th scope="col">${t('Peso', 'Weight')}</th><th scope="col">${t('Reps.', 'Reps.')}</th></tr></thead>
        <tbody>${exercise.sets.map((set, index) => `<tr><th scope="row">${index + 1}</th><td>${number(set.kg)} kg</td><td>${set.reps}</td></tr>`).join('')}</tbody></table>
      </section>`).join('')}</div>` });
  });

  function mealCard(meal) {
    const food = meal.foods.map((item) => `${esc(item.name)} <span>· ${esc(item.portion)}</span>`);
    const macros = nutrients.filter(({ id }) => meal.nutrients[id] !== undefined)
      .map(({ id, label, en, unit }) => `${number(meal.nutrients[id])} ${unit}${id === 'calories' ? '' : ` ${t(label, en).toLocaleLowerCase(app.locale ?? 'es')}`}`);
    return `<button type="button" class="card lm-meal-card" ${app.nav('meal-edit', { id: meal.id, day: meal.date })}>
      <span class="lm-meal-card-top"><span class="leading lm-meal-tint">${icon('utensils', 21)}</span>
        <span class="row-copy"><span class="row-title">${esc(meal.title)}</span><span class="row-meta">${esc(meal.time)}</span></span>
        ${meal.consumed ? `<span class="badge lm-meal-done">${icon('check', 15)}${t('Consumida', 'Consumed')}</span>` : `<span class="badge lm-meal-planned">${t('Planificada', 'Planned')}</span>`}${forward()}
      </span>
      <span class="lm-meal-foods">${food.map((line) => `<span>${line}</span>`).join('')}</span>
      ${macros.length ? `<span class="lm-meal-macros">${macros.join(' · ')}</span>` : ''}
    </button>`;
  }

  function diaryDate(day) {
    return `<div class="card lm-meal-day lm-nutrition-date">
      <button class="icon-btn" type="button" data-action="meal-day" data-day="${app.shift(day, -1)}" aria-label="${t('Día anterior', 'Previous day')}">${icon('chevron-left', 20)}</button>
      <div><strong>${esc(dayLabel(day))}</strong><span>${esc(app.date(day, 'long'))}</span></div>
      <button class="icon-btn" type="button" data-action="meal-day" data-day="${app.shift(day, 1)}" aria-label="${t('Siguiente día', 'Next day')}">${icon('chevron-right', 20)}</button>
      <form class="lm-nutrition-date-form" data-form="meal-date">
        <input type="date" name="day" aria-label="${t('Elegir fecha del diario', 'Choose diary date')}" required value="${esc(day)}">
        <button type="submit" class="btn btn-text">${t('Ir a fecha', 'Go to date')}</button>
      </form>
    </div>`;
  }

  function diaryNutrition(consumed) {
    const totals = {};
    for (const meal of consumed) {
      for (const { id } of nutrients) {
        const amount = meal.nutrients[id];
        if (Number.isFinite(amount)) totals[id] = (totals[id] ?? 0) + amount;
      }
    }
    return `<section class="card lm-nutrition-summary" aria-label="${t('Consumo registrado', 'Recorded consumption')}">
      <div class="lm-nutrition-summary-head">
        <span class="leading lm-meal-tint">${icon('utensils', 20)}</span>
        <div><h2>${t('Consumo registrado', 'Recorded consumption')}</h2><p>${t('Totales de los datos ingresados', 'Totals from your entries')}</p></div>
      </div>
      <dl>${nutrients.map(({ id, label, en, unit }) => `<div><dt>${t(label, en)}</dt><dd>${totals[id] === undefined
        ? `<span aria-label="${t('Sin datos', 'No data')}">—</span>`
        : `<strong>${number(totals[id])}</strong> <span>${unit}</span>`}</dd></div>`).join('')}</dl>
    </section>`;
  }

  function diaryMeals(title, entries, emptyText) {
    return `<section class="lm-gn-repeat">
      <header class="lm-nutrition-group-head"><h2>${title}</h2><span class="badge">${entries.length}</span></header>
      ${entries.length ? entries.map(mealCard).join('') : `<p class="card lm-nutrition-empty">${emptyText}</p>`}
    </section>`;
  }

  function diary(day) {
    const entries = app.state.meals.filter((meal) => meal.date === day).sort((first, second) => first.time.localeCompare(second.time));
    const consumed = entries.filter(({ consumed }) => consumed);
    const planned = entries.filter(({ consumed }) => !consumed);
    return `${diaryDate(day)}
      ${diaryNutrition(consumed)}
      <button class="btn btn-primary lm-nutrition-create" type="button" ${app.nav('meal-quick', { day })}>${icon('plus', 18)}${t('Añadir comida', 'Add meal')}</button>
      ${diaryMeals(t('Planificadas', 'Planned'), planned, t('Sin comidas planificadas.', 'No planned meals.'))}
      ${diaryMeals(t('Consumidas', 'Consumed'), consumed, t('Sin comidas registradas.', 'No recorded meals.'))}`;
  }

  function recipes(day) {
    const create = `<button type="button" class="btn btn-primary" ${app.nav('recipe-edit')}>${icon('plus', 18)}${t('Nueva receta', 'New recipe')}</button>`;
    return `<section class="lm-gn-repeat">
      ${app.heading(t('Recetas guardadas', 'Saved recipes'), '', create)}
      ${app.state.mealTemplates.length ? app.state.mealTemplates.map((recipe) => `
        <article class="card lm-recipe-card">
          <div class="lm-recipe-content"><span class="leading lm-meal-tint">${icon('utensils', 20)}</span>
            <div><h3>${esc(recipe.title)}</h3><p>${recipe.foods.map(({ name, portion }) => esc(`${name} · ${portion}`)).join(' / ')}</p></div>
          </div>
          <div class="lm-recipe-actions">
            <button type="button" class="btn btn-text" ${app.nav('recipe-edit', { id: recipe.id })}>${t('Editar', 'Edit')}<span class="lm-nutrition-sr"> ${esc(recipe.title)}</span></button>
            <button type="button" class="btn btn-secondary" ${app.nav('meal-quick', { day, templateId: recipe.id })}>${t('Usar receta', 'Use recipe')}<span class="lm-nutrition-sr"> ${esc(recipe.title)}</span></button>
          </div>
        </article>`).join('') : app.empty('utensils', t('Sin recetas guardadas', 'No saved recipes'), t('Cuando guardes una receta, podrás usarla para planificar o registrar comidas.', 'Save a recipe to use it for planning or recording meals.'))}
    </section>`;
  }

  app.register('nutrition', ({ day = app.today, view = 'diary' } = {}) => {
    const showRecipes = view === 'recipes';
    const tabs = `<div class="segment lm-nutrition-tabs" role="group" aria-label="${t('Vistas de Nutrición', 'Nutrition views')}">
      <button type="button" data-action="nutrition-tab" data-day="${esc(day)}" data-view="diary" aria-pressed="${!showRecipes}">${t('Diario', 'Diary')}</button>
      <button type="button" data-action="nutrition-tab" data-day="${esc(day)}" data-view="recipes" aria-pressed="${showRecipes}">${t('Recetas', 'Recipes')}</button>
    </div>`;
    return app.page({ title: t('Nutrición', 'Nutrition'), body: `<div class="lm-gn-stack">${tabs}${showRecipes ? recipes(day) : diary(day)}</div>` });
  });

  app.action('meal-day', ({ day }) => app.go('nutrition', { day }, { replace: true }));
  app.action('nutrition-tab', ({ day, view }) => app.go('nutrition', { day, view }, { replace: true }));
  app.form('meal-date', (data) => app.go('nutrition', { day: data.get('day') }, { replace: true }));

  function foodRow(food, index, only = false) {
    return `<div class="lm-gn-edit-row lm-meal-food-row" data-repeat-row>
      <label class="field"><span>${t('Alimento', 'Food')}</span><input name="food" required maxlength="80" placeholder="${t('Ej. Pollo a la plancha', 'E.g. Grilled chicken')}" value="${esc(food.name)}"></label>
      <label class="field"><span>${t('Porción', 'Portion')}</span><input name="portion" required maxlength="36" placeholder="${t('Ej. 150 g', 'E.g. 150 g')}" value="${esc(food.portion)}"></label>
      <button type="button" class="icon-btn lm-gn-remove" data-action="remove-food" aria-label="${t('Quitar alimento', 'Remove food')} ${index}"${only ? ' hidden' : ''}>${icon('trash', 18)}</button>
    </div>`;
  }

  function mealForm(meal, { recipe = false, day = '', fromRecipes = false } = {}) {
    const hasNutrients = Object.keys(meal.nutrients).length !== 0;
    const submit = recipe ? t('Guardar receta', 'Save recipe') : meal.consumed ? t('Guardar cambios', 'Save changes') : t('Registrar consumo', 'Record consumption');
    const titleLabel = recipe ? t('Nombre de la receta', 'Recipe name') : t('Nombre de la comida', 'Meal name');
    const titleHint = recipe ? t('Ej. Tazón de yogur y avena', 'E.g. Yogurt and oat bowl') : t('Ej. Almuerzo', 'E.g. Lunch');
    return `<form data-form="${recipe ? 'recipe-save' : 'meal-save'}" data-meal-id="${esc(meal.id ?? '')}" data-view-day="${esc(day)}" data-from-recipes="${fromRecipes}" class="lm-gn-stack">
      <section class="card lm-gn-form-card" aria-label="${recipe ? t('Datos de la receta', 'Recipe details') : t('Datos de la comida', 'Meal details')}">
        ${meal.consumed ? `<span class="badge lm-meal-done">${icon('check', 15)}${t('Consumida', 'Consumed')}</span>` : ''}
        <label class="field"><span>${titleLabel}</span><input name="title" required maxlength="60" placeholder="${titleHint}" value="${esc(meal.title)}"></label>
        ${recipe ? '' : `<div class="form-grid lm-gn-two"><label class="field"><span>${t('Fecha', 'Date')}</span><input type="date" name="date" required value="${esc(meal.date)}"></label>
        <label class="field"><span>${t('Hora', 'Time')}</span><input type="time" name="time" required value="${esc(meal.time)}"></label></div>`}
      </section>
      <section class="card lm-gn-form-card" aria-label="${t('Alimentos y porciones', 'Foods and portions')}">
        <h2>${t('Alimentos y porciones', 'Foods and portions')}</h2><div class="lm-gn-repeat" data-repeat>${meal.foods.map((item, index) => foodRow(item, index + 1, meal.foods.length === 1)).join('')}</div>${addButton('add-food', t('Agregar alimento', 'Add food'))}
      </section>
      <details class="card lm-gn-form-card lm-meal-nutrients"${hasNutrients ? ' open' : ''}>
        <summary><span><strong>${t('Calorías y macros', 'Calories and macros')}</strong><small>${t('Opcional', 'Optional')}</small></span>${icon('chevron-right', 18)}</summary>
        <div class="form-grid lm-gn-two">${nutrients.map(({ id, label, en, unit }) => `<label class="field"><span>${t(label, en)} (${unit})</span>
          <input type="number" inputmode="decimal" min="0" step="any" name="${id}" value="${esc(meal.nutrients[id] ?? '')}" placeholder="—"></label>`).join('')}</div>
        <p class="lm-nutrition-manual">${t('Si cambias las porciones, ajusta los valores que anotaste.', 'If you change portions, adjust the values you entered.')}</p>
      </details>
      ${recipe ? '' : `<label class="card lm-nutrition-save-recipe"><input type="checkbox" name="saveRecipe" value="yes"><span>${t('Guardar también como receta', 'Also save as a recipe')}</span></label>`}
      ${controls(submit)}
      ${!recipe && !meal.consumed ? `<button class="btn btn-text lm-gn-save-plan" type="submit" name="intent" value="plan">${meal.id ? t('Guardar cambios en el plan', 'Save plan changes') : t('Guardar en el plan', 'Save to plan')}</button>` : ''}
    </form>`;
  }

  app.register('meal-edit', ({ id, day } = {}) => {
    const meal = app.state.meals.find((item) => item.id === id);
    if (!meal) return app.page({ title: t('Comida', 'Meal'), back: true, body: app.empty('utensils', t('Comida no encontrada', 'Meal not found'), t('Vuelve al diario para abrir una comida.', 'Return to the diary to open a meal.')) });
    return app.page({ title: meal.title, eyebrow: t('Nutrición', 'Nutrition'), back: true, body: mealForm(meal, { day }) });
  });

  const emptyMeal = () => ({ title: '', foods: [{ name: '', portion: '' }], nutrients: {} });

  app.register('meal-quick', ({ day, templateId } = {}) => {
    const template = app.state.mealTemplates.find((item) => item.id === templateId);
    const food = template ? { title: template.title, foods: template.foods, nutrients: template.nutrients } : emptyMeal();
    const meal = { ...food, date: day ?? app.today, time: app.now?.slice(11, 16) || '13:00' };
    return app.page({ title: t('Añadir comida', 'Add meal'), eyebrow: template ? t('Desde una receta', 'From a recipe') : '', back: true,
      body: mealForm(meal, { day, fromRecipes: Boolean(template) }) });
  });

  app.register('recipe-edit', ({ id } = {}) => {
    const recipe = app.state.mealTemplates.find((item) => item.id === id);
    return app.page({ title: recipe ? t('Editar receta', 'Edit recipe') : t('Nueva receta', 'New recipe'), eyebrow: t('Nutrición', 'Nutrition'), back: true,
      body: mealForm(recipe ?? emptyMeal(), { recipe: true }) });
  });

  app.action('add-food', (_, button) => {
    const list = button.parentElement.querySelector('[data-repeat]');
    list.insertAdjacentHTML('beforeend', foodRow({ name: '', portion: '' }, list.children.length + 1));
    list.firstElementChild.querySelector('button').hidden = false;
    list.lastElementChild.querySelector('[name="food"]').focus();
  });

  app.action('remove-food', (_, button) => {
    const row = button.closest('[data-repeat-row]');
    const list = row.parentElement;
    row.remove();
    [...list.children].forEach((item, index) => {
      const removeButton = item.querySelector('button');
      removeButton.setAttribute('aria-label', `${t('Quitar alimento', 'Remove food')} ${index + 1}`);
      removeButton.hidden = list.children.length === 1;
    });
    list.parentElement.querySelector('[data-action="add-food"]').focus();
  });

  function foodValues(data, form) {
    const title = requireText(form.elements.title, t('Escribe un nombre.', 'Enter a name.'));
    if (!title) return;
    const foods = [];
    for (const row of form.querySelectorAll('[data-repeat-row]')) {
      const name = requireText(row.querySelector('[name="food"]'), t('Escribe el nombre del alimento.', 'Enter the food name.'));
      if (!name) return;
      const portion = requireText(row.querySelector('[name="portion"]'), t('Escribe la porción.', 'Enter the portion.'));
      if (!portion) return;
      foods.push({ name, portion });
    }
    const values = {};
    for (const { id } of nutrients) {
      const input = data.get(id);
      const amount = Number(input);
      if (input && Number.isFinite(amount) && amount >= 0) values[id] = amount;
    }
    return { title, foods, nutrients: values };
  }

  function addRecipe({ title, foods, nutrients: values }) {
    app.state.mealTemplates.push({ id: app.id(), title, foods: foods.map((food) => ({ ...food })), nutrients: { ...values } });
  }

  app.form('recipe-save', (data, form) => {
    const entry = foodValues(data, form);
    if (!entry) return;
    const recipe = app.state.mealTemplates.find((item) => item.id === form.dataset.mealId);
    if (recipe) Object.assign(recipe, entry);
    else addRecipe(entry);
    app.back();
    app.save(recipe ? t('Receta actualizada', 'Recipe updated') : t('Receta guardada', 'Recipe saved'));
  });

  app.form('meal-save', (data, form, event) => {
    const entry = foodValues(data, form);
    if (!entry) return;
    const meal = app.state.meals.find((item) => item.id === form.dataset.mealId);
    const newlyConsumed = !meal?.consumed && event.submitter?.value !== 'plan';
    const consumed = event.submitter?.value !== 'plan';
    const updated = { ...entry, id: meal?.id ?? app.id(), date: data.get('date'), time: data.get('time'), consumed };
    if (meal) Object.assign(meal, updated);
    else app.state.meals.push(updated);
    const saveRecipe = data.get('saveRecipe') === 'yes';
    if (saveRecipe) addRecipe(entry);
    app.back();
    if (form.dataset.fromRecipes === 'true' || (form.dataset.viewDay && form.dataset.viewDay !== updated.date)) {
      app.go('nutrition', { day: updated.date }, { replace: true });
    }
    const message = newlyConsumed ? t('Comida registrada', 'Meal recorded') : consumed ? t('Cambios guardados', 'Changes saved') : t('Plan actualizado', 'Plan updated');
    app.save(saveRecipe ? `${message} ${t('y receta guardada', 'and recipe saved')}` : message);
  });
}
