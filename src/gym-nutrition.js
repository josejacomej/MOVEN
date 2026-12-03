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
  { id: 'calories', label: 'Calorías', unit: 'kcal' },
  { id: 'protein', label: 'Proteínas', unit: 'g' },
  { id: 'carbs', label: 'Carbohidratos', unit: 'g' },
  { id: 'fat', label: 'Grasas', unit: 'g' },
];

const formatNumber = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 3 });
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
  const backButton = '<button type="button" class="btn btn-text" data-action="training-back">Cancelar</button>';
  const controls = (label) => `<div class="form-actions">${backButton}<button class="btn btn-primary" type="submit">${esc(label)}</button></div>`;
  const forward = () => `<span class="lm-gn-chevron" aria-hidden="true">${icon('chevron-right', 19)}</span>`;

  function dayLabel(date) {
    if (date === app.today) return 'Hoy';
    if (date === app.shift(app.today, -1)) return 'Ayer';
    if (date === app.shift(app.today, 1)) return 'Mañana';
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
    return `${count} ${count === 1 ? 'ejercicio' : 'ejercicios'}`;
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
        <button type="button" class="btn btn-text" ${app.nav('routine-edit', { id: routine.id })} aria-label="${esc('Editar ' + routine.title)}">${icon('edit', 16)} Editar</button>
        <button type="button" class="btn btn-text" ${app.nav('routine-copy', { id: routine.id })} aria-label="${esc('Duplicar ' + routine.title)}">${icon('plus', 16)} Duplicar</button>
      </div>
    </article>`;
  }

  function sessionRow(session) {
    const count = session.exercises.reduce((total, exercise) => total + exercise.sets.length, 0);
    return `<button type="button" class="list-row" ${app.nav('session-detail', { id: session.id })}>
      <span class="leading lm-gym-tint">${icon('history', 21)}</span>
      <span class="row-copy"><span class="row-title">${esc(session.title)}</span><span class="row-meta">${esc(app.date(session.date))} · ${count} ${count === 1 ? 'serie' : 'series'}</span></span>
      ${forward()}
    </button>`;
  }

  app.register('gym', ({ tab = 'routines' } = {}) => {
    const history = tab === 'history';
    const next = app.nextRoutine();
    const create = `<button class="btn btn-secondary" type="button" ${app.nav('routine-new')}>${icon('plus', 18)}Nueva rutina</button>`;
    const tabs = `<div class="segment lm-gym-tabs" aria-label="Vistas de Gym">
      <button type="button" data-action="gym-tab" data-tab="routines" class="${history ? '' : 'active'}" aria-pressed="${!history}">Rutinas</button>
      <button type="button" data-action="gym-tab" data-tab="history" class="${history ? 'active' : ''}" aria-pressed="${history}">Historial</button>
    </div>`;
    const upcoming = next ? `<article class="card lm-module-feature lm-gym-feature">
      <div class="lm-feature-icon">${icon('dumbbell', 25)}</div>
      <p class="lm-module-kicker">Próxima rutina</p><h2>${esc(next.title)}</h2>
      <p>${esc(next.detail)}</p>
      <button type="button" class="btn btn-primary" ${app.nav('session-new', { id: next.id })}>Iniciar sesión</button>
    </article>` : '';
    const routines = `${upcoming}${app.heading('Rutinas guardadas', '', create)}
      ${app.state.routines.length ? `<div class="list-card">${app.state.routines.map((routine) => routineRow(routine)).join('')}</div>` : app.empty('dumbbell', 'Aún no hay rutinas', 'Agrega tus ejercicios para iniciar una sesión.')}`;
    const sessions = `${app.heading('Sesiones realizadas')}
      ${app.state.sessions.length ? `<div class="list-card">${app.state.sessions.map(sessionRow).join('')}</div>` : app.empty('history', 'Aún no hay sesiones', 'Las sesiones finalizadas aparecerán aquí.')}`;
    return app.page({ title: 'Gym', body: `<div class="lm-gn-stack">${tabs}${history ? sessions : routines}</div>` });
  });

  app.action('gym-tab', ({ tab }) => app.go('gym', { tab }, { replace: true }));

  function routineExerciseRow(index, count, { name = '', sets = 1 } = {}) {
    return `<div class="lm-gym-plan-row" data-repeat-row>
      <div class="lm-gym-plan-fields">
        <label class="field"><span data-exercise-label>Ejercicio ${index}</span><input name="exercise" maxlength="80" required placeholder="Ej. Sentadilla" value="${esc(name)}"></label>
        <label class="field"><span>Series</span><input name="setCount" type="number" inputmode="numeric" min="1" max="12" step="1" value="${sets}" required></label>
      </div>
      <div class="lm-gym-plan-actions" aria-label="Orden del ejercicio ${index}">
        <button type="button" class="icon-btn lm-gym-move-up" data-action="move-exercise" data-step="-1" aria-label="Subir ejercicio ${index}" ${index === 1 ? 'disabled' : ''}>${icon('chevron-down', 18)}</button>
        <button type="button" class="icon-btn" data-action="move-exercise" data-step="1" aria-label="Bajar ejercicio ${index}" ${index === count ? 'disabled' : ''}>${icon('chevron-down', 18)}</button>
        <button type="button" class="icon-btn" data-action="remove-exercise" aria-label="Quitar ejercicio ${index}" ${count === 1 ? 'disabled' : ''}>${icon('trash', 18)}</button>
      </div>
    </div>`;
  }

  function addButton(action, label) {
    return `<button type="button" class="btn btn-secondary lm-gn-add" data-action="${action}">${icon('plus', 18)}${esc(label)}</button>`;
  }

  function routineForm({ id, duplicate = false } = {}) {
    const source = app.state.routines.find((item) => item.id === id);
    if (id && !source) return app.page({ title: 'Rutina', back: true, body: app.empty('dumbbell', 'Rutina no encontrada', 'Vuelve a Gym para ver las rutinas guardadas.') });
    const exercises = source ? plannedExercises(source) : [{}];
    const existingTitle = source?.title ?? '';
    const title = duplicate ? `${existingTitle.slice(0, 62)} (copia)` : existingTitle;
    return app.page({ title: duplicate ? 'Duplicar rutina' : source ? 'Editar rutina' : 'Nueva rutina', back: true,
      body: `<form data-form="routine-save" data-id="${esc(duplicate ? '' : id)}" class="lm-gn-stack">
        <div class="card lm-gn-form-card">
          <label class="field"><span>Nombre de la rutina</span><input name="title" required maxlength="70" placeholder="Ej. Fuerza de piernas" value="${esc(title)}"></label>
        </div>
        <section class="card lm-gn-form-card" aria-label="Programación">
          <h2>Programación <small>(opcional)</small></h2>
          <div class="lm-gn-two">
            <label class="field"><span>Fecha</span><input name="date" type="date" value="${esc(duplicate ? '' : source?.date)}"></label>
            <label class="field"><span>Hora</span><input name="time" type="time" value="${esc(duplicate ? '17:30' : source?.time || '17:30')}"></label>
          </div>
        </section>
        <section class="card lm-gn-form-card" aria-label="Ejercicios de la rutina">
          <h2>Ejercicios</h2><div class="lm-gn-repeat" data-repeat>${exercises.map((exercise, index) => routineExerciseRow(index + 1, exercises.length, exercise)).join('')}</div>
          ${addButton('add-exercise', 'Agregar ejercicio')}
        </section>${controls('Guardar rutina')}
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
      row.querySelector('[data-exercise-label]').textContent = `Ejercicio ${number}`;
      row.querySelector('.lm-gym-plan-actions').setAttribute('aria-label', `Orden del ejercicio ${number}`);
      const [up, down, remove] = row.querySelectorAll('.lm-gym-plan-actions button');
      up.disabled = number === 1;
      down.disabled = number === count;
      remove.disabled = count === 1;
      up.setAttribute('aria-label', `Subir ejercicio ${number}`);
      down.setAttribute('aria-label', `Bajar ejercicio ${number}`);
      remove.setAttribute('aria-label', `Quitar ejercicio ${number}`);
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
    const title = requireText(form.elements.title, 'Escribe un nombre para la rutina.');
    if (!title) return;
    const exercises = [];
    for (const row of form.querySelectorAll('[data-repeat-row]')) {
      const name = requireText(row.querySelector('[name="exercise"]'), 'Escribe el nombre del ejercicio.');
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
    app.save('Rutina guardada');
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
      <span class="lm-gym-set-number" aria-label="Serie ${index}" data-set-number>${index}</span>
      <label class="field"><span>Peso (kg)</span><input type="number" inputmode="decimal" step="any" min="0" name="kg" placeholder="0"></label>
      <label class="field"><span>Reps.</span><input type="number" inputmode="numeric" step="1" min="1" name="reps" placeholder="0"></label>
      ${index === 1 ? '' : `<button type="button" class="icon-btn lm-gn-remove" data-action="remove-set" aria-label="Quitar serie ${index}">${icon('trash', 18)}</button>`}
    </div>`;
  }

  function exerciseSection({ name, sets }) {
    const kg = lastWeight(name);
    return `<section class="card lm-gn-form-card lm-gym-exercise" data-exercise="${esc(name)}">
      <div><h2>${esc(name)}</h2><p class="lm-gn-muted">${kg === null ? 'Primer registro' : `Último peso · ${formatNumber.format(kg)} kg`}</p></div>
      <div class="lm-gn-repeat" data-sets>${Array.from({ length: sets }, (_, index) => setRow(index + 1)).join('')}</div>${addButton('add-set', 'Agregar serie')}
    </section>`;
  }

  app.register('session-new', ({ id } = {}) => {
    const routine = app.state.routines.find((item) => item.id === id);
    if (!routine) {
      return app.page({ title: 'Iniciar sesión', back: true, body: `<div class="lm-gn-stack">
        ${app.heading('Elige una rutina')}
        ${app.state.routines.length ? `<div class="list-card">${app.state.routines.map((choice) => routineRow(choice, true)).join('')}</div>` : app.empty('dumbbell', 'Aún no hay rutinas', 'Crea tu primera rutina para empezar.', `<button class="btn btn-primary" type="button" ${app.nav('routine-new')}>Nueva rutina</button>`)}
        </div>` });
    }
    return app.page({ title: routine.title, eyebrow: 'Sesión de gym', back: true, body: `<form data-form="gym-session" data-routine-id="${esc(routine.id)}" data-routine-title="${esc(routine.title)}" class="lm-gn-stack">
      ${plannedExercises(routine).map(exerciseSection).join('')}
      ${controls('Finalizar sesión')}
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
      label.setAttribute('aria-label', `Serie ${index + 1}`);
      item.querySelector('button')?.setAttribute('aria-label', `Quitar serie ${index + 1}`);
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
        if (!requireText(kg, 'Ingresa el peso en kg.') || !requireText(reps, 'Ingresa las repeticiones.')) return;
        sets.push({ kg: kg.valueAsNumber, reps: reps.valueAsNumber });
      }
      if (sets.length) exercises.push({ name: section.dataset.exercise, sets });
    }
    if (!exercises.length) {
      app.toast('Registra al menos una serie para finalizar');
      form.querySelector('[name="kg"]').focus();
      return;
    }
    app.state.sessions.unshift({ id: app.id(), routineId: form.dataset.routineId, title: form.dataset.routineTitle, date: app.today, exercises });
    app.go('gym', { tab: 'history' }, { replace: true });
    app.save('Sesión guardada en el historial');
  });

  app.register('session-detail', ({ id } = {}) => {
    const session = app.state.sessions.find((item) => item.id === id);
    if (!session) return app.page({ title: 'Sesión', back: true, body: app.empty('history', 'Sesión no encontrada', 'Vuelve al historial para abrir una sesión.') });
    return app.page({ title: session.title, eyebrow: 'Historial de gym', subtitle: app.date(session.date, 'long'), back: true,
      body: `<div class="lm-gn-stack">${session.exercises.map((exercise) => `<section class="card lm-gn-form-card">
        <h2>${esc(exercise.name)}</h2>
        <table class="lm-gym-history"><thead><tr><th scope="col">Serie</th><th scope="col">Peso</th><th scope="col">Reps.</th></tr></thead>
        <tbody>${exercise.sets.map((set, index) => `<tr><th scope="row">${index + 1}</th><td>${formatNumber.format(set.kg)} kg</td><td>${set.reps}</td></tr>`).join('')}</tbody></table>
      </section>`).join('')}</div>` });
  });

  function mealCard(meal) {
    const food = meal.foods.map((item) => `${esc(item.name)} <span>· ${esc(item.portion)}</span>`);
    const macros = nutrients.filter(({ id }) => meal.nutrients[id] !== undefined)
      .map(({ id, label, unit }) => `${formatNumber.format(meal.nutrients[id])} ${unit}${id === 'calories' ? '' : ` ${label.toLowerCase()}`}`);
    return `<button type="button" class="card lm-meal-card" ${app.nav('meal-edit', { id: meal.id, day: meal.date })}>
      <span class="lm-meal-card-top"><span class="leading lm-meal-tint">${icon('utensils', 21)}</span>
        <span class="row-copy"><span class="row-title">${esc(meal.title)}</span><span class="row-meta">${esc(meal.time)}</span></span>
        ${meal.consumed ? `<span class="badge lm-meal-done">${icon('check', 15)}Consumida</span>` : '<span class="badge lm-meal-planned">Planificada</span>'}${forward()}
      </span>
      <span class="lm-meal-foods">${food.map((line) => `<span>${line}</span>`).join('')}</span>
      ${macros.length ? `<span class="lm-meal-macros">${macros.join(' · ')}</span>` : ''}
    </button>`;
  }

  function diaryDate(day) {
    return `<div class="card lm-meal-day lm-nutrition-date">
      <button class="icon-btn" type="button" data-action="meal-day" data-day="${app.shift(day, -1)}" aria-label="Día anterior">${icon('chevron-left', 20)}</button>
      <div><strong>${esc(dayLabel(day))}</strong><span>${esc(app.date(day, 'long'))}</span></div>
      <button class="icon-btn" type="button" data-action="meal-day" data-day="${app.shift(day, 1)}" aria-label="Siguiente día">${icon('chevron-right', 20)}</button>
      <form class="lm-nutrition-date-form" data-form="meal-date">
        <input type="date" name="day" aria-label="Elegir fecha del diario" required value="${esc(day)}">
        <button type="submit" class="btn btn-text">Ir a fecha</button>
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
    return `<section class="card lm-nutrition-summary" aria-label="Consumo registrado">
      <div class="lm-nutrition-summary-head">
        <span class="leading lm-meal-tint">${icon('utensils', 20)}</span>
        <div><h2>Consumo registrado</h2><p>Totales de los datos ingresados</p></div>
      </div>
      <dl>${nutrients.map(({ id, label, unit }) => `<div><dt>${label}</dt><dd>${totals[id] === undefined
        ? '<span aria-label="Sin datos">—</span>'
        : `<strong>${formatNumber.format(totals[id])}</strong> <span>${unit}</span>`}</dd></div>`).join('')}</dl>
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
      <button class="btn btn-primary lm-nutrition-create" type="button" ${app.nav('meal-quick', { day })}>${icon('plus', 18)}Añadir comida</button>
      ${diaryMeals('Planificadas', planned, 'Sin comidas planificadas.')}
      ${diaryMeals('Consumidas', consumed, 'Sin comidas registradas.')}`;
  }

  function recipes(day) {
    const create = `<button type="button" class="btn btn-primary" ${app.nav('recipe-edit')}>${icon('plus', 18)}Nueva receta</button>`;
    return `<section class="lm-gn-repeat">
      ${app.heading('Recetas guardadas', '', create)}
      ${app.state.mealTemplates.length ? app.state.mealTemplates.map((recipe) => `
        <article class="card lm-recipe-card">
          <div class="lm-recipe-content"><span class="leading lm-meal-tint">${icon('utensils', 20)}</span>
            <div><h3>${esc(recipe.title)}</h3><p>${recipe.foods.map(({ name, portion }) => esc(`${name} · ${portion}`)).join(' / ')}</p></div>
          </div>
          <div class="lm-recipe-actions">
            <button type="button" class="btn btn-text" ${app.nav('recipe-edit', { id: recipe.id })}>Editar<span class="lm-nutrition-sr"> ${esc(recipe.title)}</span></button>
            <button type="button" class="btn btn-secondary" ${app.nav('meal-quick', { day, templateId: recipe.id })}>Usar receta<span class="lm-nutrition-sr"> ${esc(recipe.title)}</span></button>
          </div>
        </article>`).join('') : app.empty('utensils', 'Sin recetas guardadas', 'Cuando guardes una receta, podrás usarla para planificar o registrar comidas.')}
    </section>`;
  }

  app.register('nutrition', ({ day = app.today, view = 'diary' } = {}) => {
    const showRecipes = view === 'recipes';
    const tabs = `<div class="segment lm-nutrition-tabs" role="group" aria-label="Vistas de Nutrición">
      <button type="button" data-action="nutrition-tab" data-day="${esc(day)}" data-view="diary" aria-pressed="${!showRecipes}">Diario</button>
      <button type="button" data-action="nutrition-tab" data-day="${esc(day)}" data-view="recipes" aria-pressed="${showRecipes}">Recetas</button>
    </div>`;
    return app.page({ title: 'Nutrición', body: `<div class="lm-gn-stack">${tabs}${showRecipes ? recipes(day) : diary(day)}</div>` });
  });

  app.action('meal-day', ({ day }) => app.go('nutrition', { day }, { replace: true }));
  app.action('nutrition-tab', ({ day, view }) => app.go('nutrition', { day, view }, { replace: true }));
  app.form('meal-date', (data) => app.go('nutrition', { day: data.get('day') }, { replace: true }));

  function foodRow(food, index, only = false) {
    return `<div class="lm-gn-edit-row lm-meal-food-row" data-repeat-row>
      <label class="field"><span>Alimento</span><input name="food" required maxlength="80" placeholder="Ej. Pollo a la plancha" value="${esc(food.name)}"></label>
      <label class="field"><span>Porción</span><input name="portion" required maxlength="36" placeholder="Ej. 150 g" value="${esc(food.portion)}"></label>
      <button type="button" class="icon-btn lm-gn-remove" data-action="remove-food" aria-label="Quitar alimento ${index}"${only ? ' hidden' : ''}>${icon('trash', 18)}</button>
    </div>`;
  }

  function mealForm(meal, { recipe = false, day = '', fromRecipes = false } = {}) {
    const hasNutrients = Object.keys(meal.nutrients).length !== 0;
    const submit = recipe ? 'Guardar receta' : meal.consumed ? 'Guardar cambios' : 'Registrar consumo';
    const titleLabel = recipe ? 'Nombre de la receta' : 'Nombre de la comida';
    const titleHint = recipe ? 'Ej. Tazón de yogur y avena' : 'Ej. Almuerzo';
    return `<form data-form="${recipe ? 'recipe-save' : 'meal-save'}" data-meal-id="${esc(meal.id ?? '')}" data-view-day="${esc(day)}" data-from-recipes="${fromRecipes}" class="lm-gn-stack">
      <section class="card lm-gn-form-card" aria-label="${recipe ? 'Datos de la receta' : 'Datos de la comida'}">
        ${meal.consumed ? `<span class="badge lm-meal-done">${icon('check', 15)}Consumida</span>` : ''}
        <label class="field"><span>${titleLabel}</span><input name="title" required maxlength="60" placeholder="${titleHint}" value="${esc(meal.title)}"></label>
        ${recipe ? '' : `<div class="form-grid lm-gn-two"><label class="field"><span>Fecha</span><input type="date" name="date" required value="${esc(meal.date)}"></label>
        <label class="field"><span>Hora</span><input type="time" name="time" required value="${esc(meal.time)}"></label></div>`}
      </section>
      <section class="card lm-gn-form-card" aria-label="Alimentos y porciones">
        <h2>Alimentos y porciones</h2><div class="lm-gn-repeat" data-repeat>${meal.foods.map((item, index) => foodRow(item, index + 1, meal.foods.length === 1)).join('')}</div>${addButton('add-food', 'Agregar alimento')}
      </section>
      <details class="card lm-gn-form-card lm-meal-nutrients"${hasNutrients ? ' open' : ''}>
        <summary><span><strong>Calorías y macros</strong><small>Opcional</small></span>${icon('chevron-right', 18)}</summary>
        <div class="form-grid lm-gn-two">${nutrients.map(({ id, label, unit }) => `<label class="field"><span>${label} (${unit})</span>
          <input type="number" inputmode="decimal" min="0" step="any" name="${id}" value="${esc(meal.nutrients[id] ?? '')}" placeholder="—"></label>`).join('')}</div>
        <p class="lm-nutrition-manual">Si cambias las porciones, ajusta los valores que anotaste.</p>
      </details>
      ${recipe ? '' : '<label class="card lm-nutrition-save-recipe"><input type="checkbox" name="saveRecipe" value="yes"><span>Guardar también como receta</span></label>'}
      ${controls(submit)}
      ${!recipe && !meal.consumed ? `<button class="btn btn-text lm-gn-save-plan" type="submit" name="intent" value="plan">${meal.id ? 'Guardar cambios en el plan' : 'Guardar en el plan'}</button>` : ''}
    </form>`;
  }

  app.register('meal-edit', ({ id, day } = {}) => {
    const meal = app.state.meals.find((item) => item.id === id);
    if (!meal) return app.page({ title: 'Comida', back: true, body: app.empty('utensils', 'Comida no encontrada', 'Vuelve al diario para abrir una comida.') });
    return app.page({ title: meal.title, eyebrow: 'Nutrición', back: true, body: mealForm(meal, { day }) });
  });

  const emptyMeal = () => ({ title: '', foods: [{ name: '', portion: '' }], nutrients: {} });

  app.register('meal-quick', ({ day, templateId } = {}) => {
    const template = app.state.mealTemplates.find((item) => item.id === templateId);
    const food = template ? { title: template.title, foods: template.foods, nutrients: template.nutrients } : emptyMeal();
    const meal = { ...food, date: day ?? app.today, time: app.now?.slice(11, 16) || '13:00' };
    return app.page({ title: 'Añadir comida', eyebrow: template ? 'Desde una receta' : '', back: true,
      body: mealForm(meal, { day, fromRecipes: Boolean(template) }) });
  });

  app.register('recipe-edit', ({ id } = {}) => {
    const recipe = app.state.mealTemplates.find((item) => item.id === id);
    return app.page({ title: recipe ? 'Editar receta' : 'Nueva receta', eyebrow: 'Nutrición', back: true,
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
      removeButton.setAttribute('aria-label', `Quitar alimento ${index + 1}`);
      removeButton.hidden = list.children.length === 1;
    });
    list.parentElement.querySelector('[data-action="add-food"]').focus();
  });

  function foodValues(data, form) {
    const title = requireText(form.elements.title, 'Escribe un nombre.');
    if (!title) return;
    const foods = [];
    for (const row of form.querySelectorAll('[data-repeat-row]')) {
      const name = requireText(row.querySelector('[name="food"]'), 'Escribe el nombre del alimento.');
      if (!name) return;
      const portion = requireText(row.querySelector('[name="portion"]'), 'Escribe la porción.');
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
    app.save(recipe ? 'Receta actualizada' : 'Receta guardada');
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
    const message = newlyConsumed ? 'Comida registrada' : consumed ? 'Cambios guardados' : 'Plan actualizado';
    app.save(saveRecipe ? `${message} y receta guardada` : message);
  });
}
