import foodCatalog from './food-catalog.json' with { type: 'json' };
import { EXERCISE_CATALOG, ROUTINE_TEMPLATES, plannedExercises, findExercise, previousWeight, gymInsights, filterExercises } from './exercise-catalog.js';
import { exerciseVisual, EXERCISE_PATTERNS } from './exercise-visuals.js';
import { estimateFood, estimateFoods, mealNutrition, calculateNutritionTarget, nutritionInsights, refreshNutritionSnapshots, ACTIVITY_FACTORS, NUTRITION_REFERENCES } from './nutrition-model.js';

const validPastDay=(day,today)=>/^\d{4}-\d{2}-\d{2}$/.test(day??'')&&Number.isFinite(Date.parse(`${day}T12:00:00Z`))&&new Date(`${day}T12:00:00Z`).toISOString().slice(0,10)===day&&day<=today;
const localRecipe=(id,title,ingredients)=>({id,title,foods:ingredients.map(([foodId,grams])=>({foodId,grams,name:foodCatalog.find(item=>item.id===foodId).name,portion:`${grams} g`})),nutrients:{},nutrientMode:'estimate'});
// Original home-style portions. Estimates use existing ingredient references, not an official recipe standard.
export const ECUADORIAN_RECIPES=[
  localRecipe('ec-locro','Locro sencillo de papa',[['usda-170440',250],['usda-746782',120],['usda-2710824',50],['usda-171413',5]]),
  localRecipe('ec-menestra','Arroz con menestra de lentejas',[['usda-169757',150],['usda-172421',180],['usda-321360',50],['usda-171413',5]]),
  localRecipe('ec-arroz-pollo','Arroz con pollo casero',[['usda-169757',180],['usda-331960',120],['usda-321360',60],['usda-171413',5]]),
  localRecipe('ec-caldo-pollo','Caldo sencillo de pollo y papa',[['usda-331960',100],['usda-170440',150],['usda-321360',50],['usda-1999633',30]]),
];

export function seedGymNutrition(today) {
  const yesterday = offsetDate(today, -1);
  const tomorrow = offsetDate(today, 1);
  return {
    customExercises: [],
    nutritionProfile: { mode: 'manual' },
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
  const catalog = () => [...EXERCISE_CATALOG, ...(app.state.customExercises ?? [])];
  const builtinName = (exercise) => exercise.nameEn ? t(exercise.name, exercise.nameEn) : exercise.name;
  let exerciseFilters = { muscle: '', equipment: '', q: '' };
  const patternLabel = pattern => {
    const labels = {
      press: ['Empuje horizontal', 'Horizontal push'], overhead: ['Empuje vertical', 'Vertical push'], pushup: ['Flexión', 'Push-up'],
      row: ['Remo', 'Row'], pull: ['Tirón', 'Pull'], squat: ['Sentadilla', 'Squat'], hinge: ['Bisagra de cadera', 'Hip hinge'],
      lunge: ['Zancada', 'Lunge'], bridge: ['Puente de cadera', 'Hip bridge'], calf: ['Elevación de talones', 'Calf raise'],
      curl: ['Flexión de codo', 'Elbow flexion'], extension: ['Extensión de codo', 'Elbow extension'], raise: ['Elevación de brazos', 'Arm raise'],
      core: ['Estabilidad del tronco', 'Core stability'], crunch: ['Flexión del tronco', 'Trunk flexion'],
    };
    return labels[pattern] ? t(...labels[pattern]) : pattern;
  };
  app.refreshNutritionSnapshots = (state = app.state) => refreshNutritionSnapshots(state, foodCatalog);
  app.refreshNutritionSnapshots();
  app.gymInsights = (day = app.today) => gymInsights(app.state.sessions, day, app.shift);
  app.nutritionInsights = (day = app.today) => nutritionInsights(app.state.meals, app.state.nutritionProfile, day, app.shift, foodCatalog);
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
    for (const { name, exerciseId } of plannedExercises(routine)) {
      const kg = lastWeight(name, exerciseId);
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

  function routineRow(routine, inPicker = false, day = app.today) {
    const target = inPicker ? `data-action="select-routine" data-id="${esc(routine.id)}" data-day="${esc(day)}"` : app.nav('record-detail', { collection:'routines',id: routine.id });
    const schedule = routine.date && routine.time ? ` · ${dayLabel(routine.date)}, ${routine.time}` : '';
    const row = `<button type="button" class="list-row" ${target}>
      <span class="leading lm-gym-tint">${icon('dumbbell', 21)}</span>
      <span class="row-copy"><span class="row-title">${esc(routine.title)}</span><span class="row-meta">${esc(exerciseCount(routine) + schedule)}</span></span>
      ${forward()}
    </button>`;
    return inPicker ? row : `<article class="lm-gym-routine">${row}</article>`;
  }

  function sessionRow(session) {
    const count = session.exercises.reduce((total, exercise) => total + exercise.sets.length, 0);
    return `<button type="button" class="list-row" ${app.nav('session-detail', { id: session.id })}>
      <span class="leading lm-gym-tint">${icon('history', 21)}</span>
      <span class="row-copy"><span class="row-title">${esc(session.title)}</span><span class="row-meta">${esc(app.date(session.date))} · ${count} ${count === 1 ? t('serie', 'set') : t('series', 'sets')}</span></span>
      ${forward()}
    </button>`;
  }

  function gymStats() {
    const insight = app.gymInsights();
    return `<section class="card lm-gn-form-card"><h2>${t('Tu actividad en 7 días', 'Your activity in 7 days')}</h2>
      <div class="lm-v03-stats"><div><strong>${insight.weeklySessions}</strong><span>${t('sesiones', 'sessions')}</span></div><div><strong>${number(insight.totalVolumeKg)}</strong><span>${t('kg de volumen', 'kg volume')}</span></div></div>
      <p class="lm-gn-muted">${t('Volumen = peso × repeticiones de tus series registradas.', 'Volume = weight × repetitions from your recorded sets.')}</p>
      <div class="lm-v03-spark">${insight.days.map(({ day, value }) => `<div><span style="--amount:${Math.min(value, 5) / 5}">${value}</span><small>${esc(day.slice(5))}</small></div>`).join('')}</div>
    </section><section class="card lm-gn-form-card"><h2>${t('Récords de peso registrados', 'Recorded weight records')}</h2>${insight.records.length ? insight.records.map((record) => `<div class="lm-v03-record"><strong>${esc(record.name)}</strong><span>${number(record.kg)} kg</span><small>${record.previousKg === null ? t('Primera sesión · sin comparación', 'First session · no comparison') : `${t('Sesión previa: récord', 'Previous session: record')} ${number(record.previousKg)} kg · ${t('Última', 'Latest')} ${number(record.latestKg)} kg${record.improved ? ` · ${t('Nuevo récord', 'New record')}` : ''}`}</small></div>`).join('') : `<p class="lm-gn-muted">${t('Registra una sesión para ver tus datos.', 'Record a session to see your data.')}</p>`}</section>`;
  }

  function exerciseCatalog() {
    const all = catalog();
    const isCustom = exercise => (app.state.customExercises ?? []).some(item => item.id === exercise.id);
    const equipmentLabel = exercise => !exercise.equipment?.trim() ? t('Sin especificar', 'Unspecified') : !isCustom(exercise) && exercise.equipmentEn ? t(exercise.equipment, exercise.equipmentEn) : exercise.equipment;
    const muscles = [...new Map(all.map(exercise => [exercise.muscle, exercise.muscleEn ? t(exercise.muscle, exercise.muscleEn) : exercise.muscle])).entries()].sort((a, b) => a[1].localeCompare(b[1], app.locale));
    const equipment = [...new Map(all.map(exercise => [exercise.equipment?.trim() || 'Sin especificar', equipmentLabel(exercise)])).entries()].sort((a, b) => a[1].localeCompare(b[1], app.locale));
    const shown = filterExercises(all, exerciseFilters);
    const options = (choices, value) => choices.map(([key, label]) => `<option value="${esc(key)}"${value === key ? ' selected' : ''}>${esc(label)}</option>`).join('');
    return `${app.heading(t('Biblioteca de ejercicios', 'Exercise library'), t('Pilas, elige músculo y equipo para encontrar lo que buscas. Los dibujos representan patrones, no instrucciones de técnica.', 'Choose a muscle group and equipment to find your exercise. Drawings represent patterns, not technique instructions.'), `<button class="btn btn-secondary" type="button" ${app.nav('exercise-new')}>${icon('plus', 18)}${t('Registrar ejercicio', 'Register exercise')}</button>`)}
      <form data-form="exercise-filter" class="card lm-exercise-filters" aria-label="${t('Filtrar ejercicios', 'Filter exercises')}">
        <label class="field lm-exercise-search"><span>${t('Buscar ejercicio', 'Search exercises')}</span><input type="search" name="q" maxlength="80" value="${esc(exerciseFilters.q)}" placeholder="${t('Nombre, músculo o equipo', 'Name, muscle or equipment')}"></label>
        <label class="field"><span>${t('Grupo muscular', 'Muscle group')}</span><select name="muscle"><option value="">${t('Todos los músculos', 'All muscle groups')}</option>${options(muscles, exerciseFilters.muscle)}</select></label>
        <label class="field"><span>${t('Equipo', 'Equipment')}</span><select name="equipment"><option value="">${t('Todos los equipos', 'All equipment')}</option>${options(equipment, exerciseFilters.equipment)}</select></label>
        <div class="lm-exercise-filter-actions"><button type="submit" class="btn btn-primary">${t('Aplicar filtros', 'Apply filters')}</button><button type="button" class="btn btn-secondary" data-action="exercise-filter-reset">${t('Restablecer', 'Reset')}</button></div>
        <p class="lm-gn-muted lm-exercise-filter-note">${t('Si el nombre no identifica el equipo de la variante, aparece sin especificar.', 'If the name does not identify the equipment for the variant, it is shown as unspecified.')}</p>
      </form>
      <p class="lm-exercise-result-count" role="status" aria-live="polite">${shown.length} ${t('de', 'of')} ${all.length} ${t('ejercicios', 'exercises')}</p>
      ${shown.length ? `<div class="lm-v03-exercises">${shown.map(exercise => `<article class="card lm-v03-exercise">${exerciseVisual(exercise.pattern, builtinName(exercise), esc)}<h3>${esc(builtinName(exercise))}</h3><p>${esc(exercise.muscleEn ? t(exercise.muscle, exercise.muscleEn) : exercise.muscle)} · ${esc(equipmentLabel(exercise))}</p><p class="lm-exercise-pattern">${t('Patrón:', 'Pattern:')} ${esc(patternLabel(exercise.pattern))}</p>${isCustom(exercise) ? `<button type="button" class="btn btn-secondary" ${app.nav('record-detail', { collection: 'customExercises', id: exercise.id })}>${t('Ver ejercicio', 'View exercise')}</button>` : `<button type="button" class="btn btn-text" ${app.nav('routine-new', { exerciseId: exercise.id })}>${t('Crear rutina', 'Create routine')}</button>`}</article>`).join('')}</div>` : app.empty('dumbbell', t('No hay coincidencias', 'No matching exercises'), t('Prueba otro músculo o equipo, o restablece los filtros.', 'Try another muscle group or equipment, or reset the filters.'))}`;
  }

  app.form('exercise-filter', data => app.go('gym', { tab: 'catalog', muscle: String(data.get('muscle') ?? ''), equipment: String(data.get('equipment') ?? ''), q: String(data.get('q') ?? '').trim().slice(0, 80) }, { replace: true }));
  app.action('exercise-filter-reset', () => app.go('gym', { tab: 'catalog', muscle: '', equipment: '', q: '' }, { replace: true }));

  function templates() {
    return `${app.heading(t('Empieza con una plantilla', 'Start with a template'), t('Ábrela, cambia ejercicios y series, y guarda tu rutina.', 'Open it, change exercises and sets, and save your routine.'))}<div class="lm-v03-templates">${ROUTINE_TEMPLATES.map((template) => `<article class="card lm-gn-form-card"><span class="badge">${template.label}</span><h2>${esc(t(template.title, template.titleEn))}</h2><p class="lm-gn-muted">${template.exercises.map(({ exerciseId }) => esc(builtinName(catalog().find(({ id }) => id === exerciseId)))).join(' · ')}</p><button type="button" class="btn btn-secondary" ${app.nav('routine-new', { templateId: template.id })}>${t('Abrir en editor', 'Open in editor')}</button></article>`).join('')}</div>`;
  }

  app.register('gym', (params = {}) => {
    const { tab = 'routines' } = params;
    if (tab === 'catalog') for (const key of ['muscle', 'equipment', 'q']) if (Object.hasOwn(params, key)) exerciseFilters[key] = String(params[key] ?? '').slice(0, 80);
    const next = app.nextRoutine();
    const create = `<button class="btn btn-secondary" type="button" ${app.nav('routine-new')}>${icon('plus', 18)}${t('Nueva rutina', 'New routine')}</button>`;
    const tabs = `<div class="segment lm-gym-tabs lm-v03-tabs" aria-label="${t('Vistas de Gym', 'Gym views')}">${[['routines', t('Rutinas', 'Routines')], ['templates', t('Plantillas', 'Templates')], ['catalog', t('Ejercicios', 'Exercises')], ['stats', t('Estadísticas', 'Statistics')], ['history', t('Historial', 'History')]].map(([key, label]) => `<button type="button" data-action="gym-tab" data-tab="${key}" class="${tab === key ? 'active' : ''}" aria-pressed="${tab === key}">${label}</button>`).join('')}</div>`;
    const upcoming = next ? `<article class="card lm-module-feature lm-gym-feature"><div class="lm-feature-icon">${icon('dumbbell', 25)}</div><p class="lm-module-kicker">${t('Próxima rutina', 'Next routine')}</p><h2>${esc(next.title)}</h2><p>${esc(next.detail)}</p><button type="button" class="btn btn-primary" ${app.nav('session-new', { id: next.id })}>${t('Iniciar sesión', 'Start session')}</button></article>` : '';
    const routines = `${upcoming}${app.heading(t('Rutinas guardadas', 'Saved routines'), '', create)}${app.state.routines.length ? `<div class="list-card">${app.state.routines.map((routine) => routineRow(routine)).join('')}</div>` : app.empty('dumbbell', t('Aún no hay rutinas', 'No routines yet'), t('Crea una rutina o abre una plantilla para empezar.', 'Create a routine or open a template to start.'))}<button class="btn btn-secondary" type="button" data-action="gym-tab" data-tab="templates">${t('Explorar plantillas', 'Explore templates')}</button>`;
    const sessions = `${app.heading(t('Sesiones realizadas', 'Completed sessions'))}${app.state.sessions.length ? `<div class="list-card">${[...app.state.sessions].sort((a, b) => b.date.localeCompare(a.date)).map(sessionRow).join('')}</div>` : app.empty('history', t('Aún no hay sesiones', 'No sessions yet'), t('Las sesiones finalizadas aparecerán aquí.', 'Completed sessions will appear here.'))}`;
    const content = { routines, history: sessions, templates: tab === 'templates' ? templates() : '', catalog: tab === 'catalog' ? exerciseCatalog() : '', stats: tab === 'stats' ? gymStats() : '' };
    return app.page({ title: t('Gym', 'Gym'), body: `<div class="lm-gn-stack">${tabs}${content[tab] ?? routines}</div>` });
  });

  app.action('gym-tab', ({ tab }) => app.go('gym', { tab }, { replace: true }));

  function routineExerciseRow(index, count, { name = '', sets = 1, exerciseId = '' } = {}) {
    const matched = catalog().find(({ id }) => id === exerciseId) || findExercise(name, app.state.customExercises);
    const options = catalog().map((ex) => `<option value="${esc(ex.id)}" ${matched?.id === ex.id ? 'selected' : ''}>${esc(builtinName(ex))}</option>`).join('');
    return `<div class="lm-gym-plan-row" data-repeat-row>
      <div class="lm-v03-plan-visual" data-plan-visual>${exerciseVisual(matched?.pattern, name || t('Ejercicio', 'Exercise'), esc)}</div>
      <div class="lm-gym-plan-fields">
        <label class="field"><span>${t('Biblioteca', 'Library')}</span><select name="exerciseChoice" data-exercise-choice><option value="">${t('Nombre personalizado', 'Custom name')}</option>${options}</select></label>
        <input type="hidden" name="exerciseId" value="${esc(matched?.id ?? '')}">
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

  function routineForm({ id, duplicate = false, templateId, exerciseId } = {}) {
    const template = ROUTINE_TEMPLATES.find((item) => item.id === templateId);
    const selected = catalog().find((item) => item.id === exerciseId);
    const source = app.state.routines.find((item) => item.id === id) || (template ? { title: t(template.title, template.titleEn), exercises: template.exercises.map((ex) => ({ ...ex, name: builtinName(catalog().find(({ id }) => id === ex.exerciseId)) })) } : selected ? { title: '', exercises: [{ name: builtinName(selected), exerciseId: selected.id, sets: 3 }] } : null);
    if (id && !source) return app.page({ title: t('Rutina', 'Routine'), back: true, body: app.empty('dumbbell', t('Rutina no encontrada', 'Routine not found'), t('Vuelve a Gym para ver las rutinas guardadas.', 'Return to Gym to see saved routines.')) });
    const exercises = source ? plannedExercises(source) : [{}];
    const existingTitle = source?.title ?? '';
    const title = duplicate ? `${existingTitle.slice(0, 62)} ${t('(copia)', '(copy)')}` : existingTitle;
    return app.page({ title: duplicate ? t('Duplicar rutina', 'Duplicate routine') : template ? t('Personalizar plantilla', 'Customize template') : id ? t('Editar rutina', 'Edit routine') : t('Nueva rutina', 'New routine'), back: true,
      body: `<form data-form="routine-save" data-id="${esc(duplicate ? '' : id ?? '')}" class="lm-gn-stack">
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
    list.lastElementChild.querySelector('[name="exercise"]').focus();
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
      const matched = findExercise(name, app.state.customExercises);
      exercises.push({ name, sets: row.querySelector('[name="setCount"]').valueAsNumber, ...(matched ? { exerciseId: matched.id } : {}) });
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

  function lastWeight(name, exerciseId) {
    return previousWeight(app.state.sessions, name, exerciseId);
  }

  function exerciseForm(exercise = null) {
    return app.page({ title: exercise ? t('Editar ejercicio propio', 'Edit custom exercise') : t('Registrar ejercicio', 'Register exercise'), back: true, body: `<form data-form="exercise-save" class="lm-gn-stack">
      <input type="hidden" name="id" value="${esc(exercise?.id ?? '')}">
      <section class="card lm-gn-form-card">
        <label class="field"><span>${t('Nombre', 'Name')}</span><input name="name" required maxlength="80" value="${esc(exercise?.name ?? '')}"></label>
        <label class="field"><span>${t('Grupo muscular', 'Muscle group')}</span><input name="muscle" required maxlength="50" value="${esc(exercise?.muscle ?? '')}"></label>
        <label class="field"><span>${t('Equipo (opcional)', 'Equipment (optional)')}</span><input name="equipment" maxlength="60" value="${esc(exercise?.equipment ?? '')}" placeholder="${t('Ej. Banda elástica', 'E.g. Resistance band')}"><small>${t('Si lo dejas vacío, aparece sin especificar.', 'Leave it empty to show it as unspecified.')}</small></label>
        <label class="field"><span>${t('Patrón de movimiento', 'Movement pattern')}</span><select name="pattern">${EXERCISE_PATTERNS.map(pattern => `<option value="${pattern}"${pattern === (exercise?.pattern ?? 'press') ? ' selected' : ''}>${esc(patternLabel(pattern))}</option>`).join('')}</select></label>
        ${exercise ? `<p class="lm-gn-muted">${t('El nombre se actualizará en las rutinas vinculadas. Las sesiones anteriores conservarán el nombre y los pesos que registraste.', 'The name will update in linked routines. Earlier workouts will keep their recorded name and weights.')}</p>` : ''}
      </section>${controls(exercise ? t('Guardar cambios', 'Save changes') : t('Guardar ejercicio', 'Save exercise'))}
    </form>` });
  }
  app.register('exercise-new', () => exerciseForm());
  app.register('exercise-edit', ({ id } = {}) => {
    const existing = (app.state.customExercises ?? []).find(item => item.id === id);
    if (existing && !EXERCISE_CATALOG.some(item => item.id === id)) return exerciseForm(existing);
    return app.page({ title: t('Ejercicio no disponible', 'Exercise unavailable'), back: true, body: app.empty('dumbbell', t('Ejercicio no disponible', 'Exercise unavailable'), t('Puedes editar los ejercicios que creaste. Vuelve a Gym para elegir uno.', 'You can edit exercises you created. Return to Gym to choose one.')) });
  });
  app.form('exercise-save', async (data, form) => {
    const id = String(data.get('id') ?? '').trim();
    const custom = app.state.customExercises ?? [];
    const existing = id ? custom.find(item => item.id === id) : null;
    if (id && (!existing || EXERCISE_CATALOG.some(item => item.id === id))) { app.toast(t('El ejercicio ya no está disponible para editar.', 'The exercise is no longer available to edit.')); return; }
    const name = requireText(form.elements.name, t('Escribe el nombre del ejercicio.', 'Enter the exercise name.'));
    const muscle = requireText(form.elements.muscle, t('Escribe el grupo muscular.', 'Enter the muscle group.'));
    if (!name || !muscle) return;
    if (name.length > 80 || muscle.length > 50) { app.toast(t('Usa hasta 80 caracteres para el nombre y 50 para el grupo muscular.', 'Use up to 80 characters for the name and 50 for the muscle group.')); return; }
    if (findExercise(name, custom.filter(item => item.id !== id))) { app.toast(t('Ya existe un ejercicio con ese nombre', 'An exercise with this name already exists')); return; }
    const pattern = data.get('pattern');
    if (!EXERCISE_PATTERNS.includes(pattern)) { app.toast(t('Selecciona un patrón de movimiento válido.', 'Choose a valid movement pattern.')); return; }
    const equipment = String(data.get('equipment') ?? '').trim();
    if (equipment.length > 60) { app.toast(t('Usa hasta 60 caracteres para el equipo.', 'Use up to 60 characters for equipment.')); return; }
    const record = { ...(existing ?? {}), id: existing?.id ?? app.id(), name, muscle, pattern, ...(data.has('equipment') ? { equipment } : {}) };
    const next = { ...app.state,
      customExercises: existing ? custom.map(item => item.id === id ? record : item) : [...custom, record],
      routines: existing ? app.state.routines.map(routine => ({ ...routine, exercises: routine.exercises.map(exercise => exercise && typeof exercise === 'object' && exercise.exerciseId === id ? { ...exercise, name } : exercise) })) : app.state.routines,
    };
    const message = existing ? t('Ejercicio actualizado', 'Exercise updated') : t('Ejercicio guardado', 'Exercise saved');
    if (app.commitState) {
      const ok = await app.commitState(next, message);
      if (ok) app.back();
      return;
    }
    // Older embedders use save(); the app uses atomic commitState above.
    app.state = next;
    app.back();
    app.save(message);
  });

  function setRow(index) {
    return `<div class="lm-gym-set" data-set-row>
      <span class="lm-gym-set-number" aria-label="${t('Serie', 'Set')} ${index}" data-set-number>${index}</span>
      <label class="field"><span>${t('Peso (kg)', 'Weight (kg)')}</span><input type="number" inputmode="decimal" step="any" min="0" name="kg" placeholder="0"></label>
      <label class="field"><span>${t('Reps.', 'Reps.')}</span><input type="number" inputmode="numeric" step="1" min="1" name="reps" placeholder="0"></label>
      ${index === 1 ? '' : `<button type="button" class="icon-btn lm-gn-remove" data-action="remove-set" aria-label="${t('Quitar serie', 'Remove set')} ${index}">${icon('trash', 18)}</button>`}
    </div>`;
  }

  function exerciseSection({ name, sets, exerciseId }) {
    const kg = lastWeight(name, exerciseId);
    return `<section class="card lm-gn-form-card lm-gym-exercise" data-exercise="${esc(name)}" data-exercise-id="${esc(exerciseId ?? '')}">
      <div><h2>${esc(name)}</h2><p class="lm-gn-muted">${kg === null ? t('Primer registro', 'First entry') : `${t('Último peso', 'Last weight')} · ${number(kg)} kg`}</p></div>
      <div class="lm-gn-repeat" data-sets>${Array.from({ length: sets }, (_, index) => setRow(index + 1)).join('')}</div>${addButton('add-set', t('Agregar serie', 'Add set'))}
    </section>`;
  }

  app.register('session-new', ({ id,day } = {}) => {
    const selected=validPastDay(day,app.today)?day:app.today;
    const routine = app.state.routines.find((item) => item.id === id);
    if (!routine) {
      return app.page({ title: t('Iniciar sesión', 'Start session'), back: true, body: `<div class="lm-gn-stack">
        ${app.heading(t('Elige una rutina', 'Choose a routine'))}
        ${app.state.routines.length ? `<div class="list-card">${app.state.routines.map((choice) => routineRow(choice, true,selected)).join('')}</div>` : app.empty('dumbbell', t('Aún no hay rutinas', 'No routines yet'), t('Crea tu primera rutina para empezar.', 'Create your first routine to get started.'), `<button class="btn btn-primary" type="button" ${app.nav('routine-new')}>${t('Nueva rutina', 'New routine')}</button>`)}
        </div>` });
    }
    return app.page({ title: routine.title, eyebrow: t('Sesión de gym', 'Gym session'), back: true, body: `<form data-form="gym-session" data-routine-id="${esc(routine.id)}" data-routine-title="${esc(routine.title)}" class="lm-gn-stack">
      <section class="card lm-gn-form-card"><label class="field"><span>${t('Fecha de la sesión','Workout date')}</span><input type="date" name="date" required max="${app.today}" value="${selected}"></label><p class="lm-gn-muted">${t('Anota lo que recuerdas. El último peso es una referencia, no un dato rellenado por ti.','Log what you remember. The last weight is a reference, not an automatically recorded value.')}</p></section>
      ${plannedExercises(routine).map(exerciseSection).join('')}
      ${controls(t('Finalizar sesión', 'Finish session'))}
    </form>` });
  });

  app.action('select-routine', ({ id,day }) => app.go('session-new', { id,day }, { replace: true }));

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

  app.form('gym-session', async (data, form) => {
    const date=data.has('date')?data.get('date'):app.today;
    if(!validPastDay(date,app.today)){app.toast(t('Elige una fecha válida hasta hoy.','Choose a valid date up to today.'));return;}
    const exercises = [];
    for (const section of form.querySelectorAll('[data-exercise]')) {
      const sets = [];
      for (const series of section.querySelectorAll('[data-set-row]')) {
        const kg = series.querySelector('[name="kg"]');
        const reps = series.querySelector('[name="reps"]');
        if (!kg.value && !reps.value) continue;
        if (!requireText(kg, t('Ingresa el peso en kg.', 'Enter the weight in kg.')) || !requireText(reps, t('Ingresa las repeticiones.', 'Enter the repetitions.'))) return;
        if(!Number.isFinite(kg.valueAsNumber)||kg.valueAsNumber<0||!Number.isInteger(reps.valueAsNumber)||reps.valueAsNumber<1){app.toast(t('Revisa el peso y las repeticiones.','Check weight and repetitions.'));return;}
        sets.push({ kg: kg.valueAsNumber, reps: reps.valueAsNumber });
      }
      if (sets.length) exercises.push({ name: section.dataset.exercise, sets, ...(section.dataset.exerciseId ? { exerciseId: section.dataset.exerciseId } : {}) });
    }
    if (!exercises.length) {
      app.toast(t('Registra al menos una serie para finalizar', 'Record at least one set to finish'));
      form.querySelector('[name="kg"]').focus();
      return;
    }
    const next={...app.state,sessions:[{id:app.id(),routineId:form.dataset.routineId,title:form.dataset.routineTitle,date,exercises},...app.state.sessions]};
    const message=t('Sesión guardada en el historial','Session saved in history');
    if(app.commitState){if(!await app.commitState(next,message))return;}else{app.state=next;app.save(message);}
    app.go('gym', { tab: 'history' }, { replace: true });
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
    const calculated = mealNutrition(meal, foodCatalog);
    const macros = nutrients.filter(({ id }) => calculated.nutrients[id] !== undefined)
      .map(({ id, label, en, unit }) => `${number(calculated.nutrients[id])} ${unit}${id === 'calories' ? '' : ` ${t(label, en).toLocaleLowerCase(app.locale ?? 'es')}`}`);
    return `<button type="button" class="card lm-meal-card" ${app.nav('meal-edit', { id: meal.id, day: meal.date })}>
      <span class="lm-meal-card-top"><span class="leading lm-meal-tint">${icon('utensils', 21)}</span>
        <span class="row-copy"><span class="row-title">${esc(meal.title)}</span><span class="row-meta">${esc(meal.time)}</span></span>
        ${meal.consumed ? `<span class="badge lm-meal-done">${icon('check', 15)}${t('Consumida', 'Consumed')}</span>` : `<span class="badge lm-meal-planned">${t('Planificada', 'Planned')}</span>`}${forward()}
      </span>
      <span class="lm-meal-foods">${food.map((line) => `<span>${line}</span>`).join('')}</span>
      ${macros.length ? `<span class="lm-meal-macros">${macros.join(' · ')}</span>` : ''}<span class="lm-gn-muted">${calculated.estimated ? `${t('Estimado', 'Estimated')} · ${calculated.known}/${calculated.total} ${t('alimentos calculados', 'foods calculated')}${calculated.complete ? '' : ` · ${t('Datos parciales', 'Partial data')}`}` : t('Valores manuales', 'Manual values')}</span>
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

  function diaryNutrition(consumed, day) {
    const totals = {};
    const entries = consumed.map((meal) => mealNutrition(meal, foodCatalog));
    for (const entry of entries) for (const { id } of nutrients) {
      const amount = entry.nutrients[id];
      if (Number.isFinite(amount)) totals[id] = (totals[id] ?? 0) + amount;
    }
    const insight = app.nutritionInsights(day);
    const partial = entries.length > 0 && !entries.every((item) => item.complete);
    return `<section class="card lm-nutrition-summary" aria-label="${t('Consumo registrado', 'Recorded consumption')}">
      <div class="lm-nutrition-summary-head"><span class="leading lm-meal-tint">${icon('utensils', 20)}</span><div><h2>${t('Consumo registrado', 'Recorded consumption')}</h2><p>${partial ? t('Datos parciales: faltan alimentos o calorías.', 'Partial data: some foods or calories are missing.') : t('Totales de los datos ingresados', 'Totals from your entries')}</p></div></div>
      <dl>${nutrients.map(({ id, label, en, unit }) => `<div><dt>${t(label, en)}</dt><dd>${totals[id] === undefined ? `<span aria-label="${t('Sin datos', 'No data')}">—</span>` : `<strong>${number(totals[id])}</strong> <span>${unit}${partial ? '*' : ''}</span>`}</dd></div>`).join('')}</dl>
      <div class="lm-v03-target"><strong>${t('Objetivo diario', 'Daily target')}: ${insight.targetCalories === null ? '—' : `${number(insight.targetCalories)} kcal`}</strong><span>${insight.consumedCalories === null ? t('Sin calorías registradas', 'No recorded calories') : `${number(insight.consumedCalories)} / ${insight.targetCalories === null ? '—' : number(insight.targetCalories)} kcal ${partial ? `· ${t('parcial', 'partial')}` : ''}`}</span>${insight.targetCalories && insight.consumedCalories !== null ? `<progress max="${insight.targetCalories}" value="${Math.min(insight.targetCalories, insight.consumedCalories)}" aria-label="${t('Calorías registradas frente al objetivo', 'Recorded calories versus target')}"></progress>` : ''}<button type="button" class="btn btn-text" ${app.nav('nutrition-profile')}>${t('Ajustar objetivo', 'Adjust target')}</button></div>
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
      ${diaryNutrition(consumed, day)}
      <button class="btn btn-primary lm-nutrition-create" type="button" ${app.nav('meal-quick', { day })}>${icon('plus', 18)}${t('Añadir comida', 'Add meal')}</button>
      ${diaryMeals(t('Planificadas', 'Planned'), planned, t('Sin comidas planificadas.', 'No planned meals.'))}
      ${diaryMeals(t('Consumidas', 'Consumed'), consumed, t('Sin comidas registradas.', 'No recorded meals.'))}`;
  }

  function recipes(day) {
    const create = `<button type="button" class="btn btn-primary" ${app.nav('recipe-edit')}>${icon('plus', 18)}${t('Nueva receta', 'New recipe')}</button>`;
    return `<section class="lm-gn-repeat">
      ${app.heading(t('Sabores de aquí','Flavors from Ecuador'),t('Porciones caseras orientativas: ajusta ingredientes, preparación y cantidades antes de registrar.','Indicative home-style portions: adjust ingredients, preparation and amounts before logging.'))}
      ${ECUADORIAN_RECIPES.map(recipe=>`<article class="card lm-recipe-card"><div class="lm-recipe-content"><span class="leading lm-meal-tint">${icon('utensils',22)}</span><div><h3>${esc(recipe.title)}</h3>${recipeNutritionSummary(recipe)}</div></div><button type="button" class="btn btn-secondary" ${app.nav('meal-quick',{day,templateId:recipe.id})}>${t('Ajustar y usar','Adjust and use')}</button></article>`).join('')}
      ${app.heading(t('Recetas guardadas', 'Saved recipes'), '', create)}
      ${app.state.mealTemplates.length ? app.state.mealTemplates.map((recipe) => `
        <article class="card lm-recipe-card">
          <div class="lm-recipe-content"><span class="leading lm-meal-tint">${icon('utensils', 20)}</span>
            <div><h3>${esc(recipe.title)}</h3><p>${recipe.foods.map(({ name, portion }) => esc(`${name} · ${portion}`)).join(' / ')}</p>${recipeNutritionSummary(recipe)}</div>
          </div>
          <div class="lm-recipe-actions">
            <button type="button" class="btn btn-text" ${app.nav('recipe-edit', { id: recipe.id })}>${t('Ver receta', 'View recipe')}<span class="lm-nutrition-sr"> ${esc(recipe.title)}</span></button>
            <button type="button" class="btn btn-secondary" ${app.nav('meal-quick', { day, templateId: recipe.id })}>${t('Usar receta', 'Use recipe')}<span class="lm-nutrition-sr"> ${esc(recipe.title)}</span></button>
          </div>
        </article>`).join('') : app.empty('utensils', t('Sin recetas guardadas', 'No saved recipes'), t('Cuando guardes una receta, podrás usarla para planificar o registrar comidas.', 'Save a recipe to use it for planning or recording meals.'))}
    </section>`;
  }

  function recipeNutritionSummary(recipe) {
    const calculated = mealNutrition(recipe, foodCatalog);
    const macros = nutrients.filter(({ id }) => calculated.nutrients[id] !== undefined).map(({ id, label, en, unit }) => `${number(calculated.nutrients[id])} ${unit} ${t(label, en).toLocaleLowerCase(app.locale ?? 'es')}`);
    return `<p class="lm-gn-muted">${calculated.estimated ? `${t('Estimado', 'Estimated')} · ${calculated.known}/${calculated.total} ${t('alimentos', 'foods')}${calculated.complete ? '' : ` · ${t('parcial', 'partial')}`}` : t('Valores manuales', 'Manual values')}${macros.length ? `<br>${macros.join(' · ')}` : ''}</p>`;
  }

  app.register('nutrition', ({ day = app.today, view = 'diary' } = {}) => {
    const showRecipes = view === 'recipes';
    const tabs = `<div class="segment lm-nutrition-tabs" role="group" aria-label="${t('Vistas de Nutrición', 'Nutrition views')}">
      <button type="button" data-action="nutrition-tab" data-day="${esc(day)}" data-view="diary" aria-pressed="${!showRecipes}">${t('Diario', 'Diary')}</button>
      <button type="button" data-action="nutrition-tab" data-day="${esc(day)}" data-view="recipes" aria-pressed="${showRecipes}">${t('Recetas', 'Recipes')}</button><button type="button" ${app.nav('nutrition-profile')}>${t('Objetivo', 'Target')}</button>
    </div>`;
    return app.page({ title: t('Nutrición', 'Nutrition'), body: `<div class="lm-gn-stack">${tabs}${showRecipes ? recipes(day) : diary(day)}</div>` });
  });

  app.action('meal-day', ({ day }) => app.go('nutrition', { day }, { replace: true }));
  app.action('nutrition-tab', ({ day, view }) => app.go('nutrition', { day, view }, { replace: true }));
  app.form('meal-date', (data) => app.go('nutrition', { day: data.get('day') }, { replace: true }));

  function foodRow(food, index, only = false) {
    return `<div class="lm-gn-edit-row lm-meal-food-row lm-v03-food-row" data-repeat-row>
      <label class="field lm-v03-food-catalog"><span>${t('Alimento de referencia', 'Reference food')}</span><select name="foodId" data-food-choice><option value="">${t('Manual / sin referencia', 'Manual / no reference')}</option>${foodCatalog.map((item) => `<option value="${esc(item.id)}" ${food.foodId === item.id ? 'selected' : ''}>${esc(t(item.name, item.nameEn || item.name))}</option>`).join('')}</select></label>
      <label class="field"><span>${t('Gramos para estimar', 'Grams to estimate')}</span><input name="grams" type="number" min="0.1" step="any" inputmode="decimal" value="${esc(food.grams ?? '')}" data-food-grams placeholder="150"></label>
      <label class="field"><span>${t('Alimento', 'Food')}</span><input name="food" required maxlength="80" placeholder="${t('Ej. Pollo a la plancha', 'E.g. Grilled chicken')}" value="${esc(food.name)}"></label>
      <label class="field"><span>${t('Porción', 'Portion')}</span><input name="portion" required maxlength="36" placeholder="${t('Ej. 150 g', 'E.g. 150 g')}" value="${esc(food.portion)}"></label>
      <button type="button" class="icon-btn lm-gn-remove" data-action="remove-food" aria-label="${t('Quitar alimento', 'Remove food')} ${index}"${only ? ' hidden' : ''}>${icon('trash', 18)}</button>
    </div>`;
  }

  function estimateSummary(foods) {
    const estimate = estimateFoods(foods, foodCatalog);
    const references = [...new Set(foods.map(({ foodId }) => foodId))].map((id) => foodCatalog.find((item) => item.id === id)).filter(Boolean);
    return `<strong>${t('Estimación por alimentos', 'Food estimate')}</strong><p>${estimate.known}/${estimate.total} ${t('alimentos con referencia y gramos', 'foods with reference and grams')} · ${estimate.complete ? t('Cobertura completa', 'Complete coverage') : t('Cobertura parcial; lo desconocido no está incluido.', 'Partial coverage; unknown foods are not included.')}</p><p>${estimate.known ? nutrients.map(({ id, unit, label, en }) => `${number(estimate.nutrients[id])} ${unit} ${t(label, en).toLocaleLowerCase(app.locale ?? 'es')}`).join(' · ') : t('Selecciona alimentos de referencia e ingresa sus gramos.', 'Select reference foods and enter grams.')}</p>${references.length ? `<p class="lm-v03-sources">USDA FoodData Central: ${references.map((item) => `<a href="${esc(item.sourceUrl)}" target="_blank" rel="noopener noreferrer">${esc(t(item.name, item.nameEn || item.name))}</a>`).join(' · ')}</p>` : ''}`;
  }

  function refreshFoodEstimate(form) {
    if (!form) return;
    const target = form.querySelector('[data-food-estimate]');
    if (!target) return;
    const foods = [...form.querySelectorAll('.lm-meal-food-row')].map((row) => ({ foodId: row.querySelector('[name="foodId"]').value, grams: row.querySelector('[name="grams"]').value }));
    target.innerHTML = estimateSummary(foods);
  }

  if (typeof document !== 'undefined') {
    document.addEventListener('change', (event) => {
      const field = event.target;
      if (field.matches?.('[data-exercise-choice]')) {
        const row = field.closest('[data-repeat-row]');
        const selected = catalog().find(({ id }) => id === field.value);
        row.querySelector('[name="exerciseId"]').value = selected?.id ?? '';
        if (selected) row.querySelector('[name="exercise"]').value = builtinName(selected);
        row.querySelector('[data-plan-visual]').innerHTML = exerciseVisual(selected?.pattern, selected ? builtinName(selected) : t('Ejercicio personalizado', 'Custom exercise'), esc);
      }
      if (field.matches?.('[data-food-choice]')) {
        const row = field.closest('[data-repeat-row]');
        const selected = foodCatalog.find(({ id }) => id === field.value);
        if (selected) {
          row.querySelector('[name="food"]').value = t(selected.name, selected.nameEn || selected.name);
          const grams = row.querySelector('[name="grams"]');
          if (!grams.value) grams.value = 100;
          row.querySelector('[name="portion"]').value = `${grams.value} g`;
        }
        refreshFoodEstimate(field.closest('form'));
      }
    });
    document.addEventListener('input', (event) => {
      const field = event.target;
      if (field.matches?.('[data-food-grams]')) {
        const row = field.closest('[data-repeat-row]');
        if (row.querySelector('[name="foodId"]').value && field.value) row.querySelector('[name="portion"]').value = `${field.value} g`;
        refreshFoodEstimate(field.closest('form'));
      }
      if (field.matches?.('[name="exercise"]')) {
        const row = field.closest('[data-repeat-row]');
        const matched = findExercise(field.value, app.state.customExercises);
        row.querySelector('[name="exerciseId"]').value = matched?.id ?? '';
        row.querySelector('[name="exerciseChoice"]').value = matched?.id ?? '';
        row.querySelector('[data-plan-visual]').innerHTML = exerciseVisual(matched?.pattern, field.value, esc);
      }
    });
  }

  function targetMessage(result) {
    if (result.valid) return `${result.estimated ? t('Objetivo estimado ajustable', 'Adjustable estimated target') : t('Objetivo manual', 'Manual target')}: ${number(result.calories)} kcal`;
    return {
      'manual-required': t('El estimador es solo para adultos de 18 a 100 años, fuera de embarazo y lactancia. Usa un objetivo manual acordado con un profesional.', 'The estimator is for adults aged 18 to 100, outside pregnancy and breastfeeding. Use a manual target agreed with a professional.'),
      'review-manual': t('El resultado es demasiado bajo para este estimador. Revisa los datos y define un objetivo manual con orientación profesional.', 'The result is too low for this estimator. Review the inputs and set a manual target with professional guidance.'),
      profile: t('Revisa edad, peso, altura, sexo, actividad y déficit (0–20 %).', 'Review age, weight, height, sex, activity and deficit (0–20%).'),
      manual: t('Escribe un objetivo manual positivo si deseas comparar tu consumo.', 'Enter a positive manual target to compare your consumption.'),
    }[result.reason];
  }

  app.register('nutrition-profile', () => {
    const profile = app.state.nutritionProfile ?? { mode: 'manual' };
    const result = calculateNutritionTarget(profile);
    const field = (name, label, { min = 0, max = '', placeholder = '', step = 'any' } = {}) => `<label class="field"><span>${label}</span><input type="number" inputmode="decimal" name="${name}" min="${min}" ${max ? `max="${max}"` : ''} step="${step}" placeholder="${placeholder}" value="${esc(profile[name] ?? '')}"></label>`;
    return app.page({ title: t('Objetivo de nutrición', 'Nutrition target'), back: true, body: `<form data-form="nutrition-profile-save" class="lm-gn-stack">
      <section class="card lm-gn-form-card"><h2>${t('Un objetivo que puedes ajustar', 'A target you can adjust')}</h2><p class="lm-gn-muted">${t('Estimación orientativa, no diagnóstica. Tu consumo se compara solo con el objetivo que guardes.', 'An indicative estimate, not a diagnosis. Your consumption is compared only with the target you save.')}</p><label class="field"><span>${t('Método', 'Method')}</span><select name="mode"><option value="manual" ${profile.mode !== 'estimate' ? 'selected' : ''}>${t('Objetivo manual', 'Manual target')}</option><option value="estimate" ${profile.mode === 'estimate' ? 'selected' : ''}>${t('Estimar con mis datos', 'Estimate from my details')}</option></select></label>${field('manualCalories', t('Objetivo manual (kcal/día)', 'Manual target (kcal/day)'), { min: 0.1 })}<p class="lm-gn-muted">${t('Puedes personalizar tu objetivo. Los valores inferiores a 1000 kcal requieren revisión y no se guardan como meta válida.', 'You can customize your target. Values below 1000 kcal require review and are not saved as a valid target.')}</p></section>
      <section class="card lm-gn-form-card"><h2>${t('Datos para la estimación', 'Details for the estimate')}</h2><div class="lm-gn-two">${field('age', t('Edad (años)', 'Age (years)'), { max: 100, step: 1 })}${field('weightKg', t('Peso (kg)', 'Weight (kg)'), { min: 0.1 })}${field('heightCm', t('Altura (cm)', 'Height (cm)'), { min: 0.1 })}<label class="field"><span>${t('Sexo para la fórmula', 'Sex for the formula')}</span><select name="sex"><option value="">${t('Seleccionar', 'Select')}</option><option value="male" ${profile.sex === 'male' ? 'selected' : ''}>${t('Masculino', 'Male')}</option><option value="female" ${profile.sex === 'female' ? 'selected' : ''}>${t('Femenino', 'Female')}</option></select></label><label class="field"><span>${t('Factor de actividad', 'Activity factor')}</span><select name="activity">${ACTIVITY_FACTORS.map((activity, i) => `<option value="${activity}" ${Number(profile.activity ?? 1.4) === activity ? 'selected' : ''}>${activity} · ${[t('Baja', 'Low'), t('Moderada', 'Moderate'), t('Alta', 'High'), t('Muy alta', 'Very high')][i]}</option>`).join('')}</select></label>${field('deficitPercent', t('Déficit ajustable (%)', 'Adjustable deficit (%)'), { max: 20, placeholder: '0' })}</div><label class="lm-v03-checkbox"><input type="checkbox" name="pregnant" ${profile.pregnant ? 'checked' : ''}><span>${t('Embarazo', 'Pregnant')}</span></label><label class="lm-v03-checkbox"><input type="checkbox" name="breastfeeding" ${profile.breastfeeding ? 'checked' : ''}><span>${t('Lactancia', 'Breastfeeding')}</span></label><p class="lm-gn-muted">${t('Estimador solo para adultos de 18–100 años; durante embarazo o lactancia, usa el modo manual.', 'Estimator for adults aged 18–100 only; during pregnancy or breastfeeding, use manual mode.')}</p></section>
      <section class="card lm-gn-form-card"><p class="lm-v03-profile-result" data-profile-result role="status">${esc(targetMessage(result))}</p><button type="button" class="btn btn-secondary" data-action="nutrition-target-preview">${t('Calcular vista previa', 'Calculate preview')}</button><p class="lm-gn-muted">${t('Mifflin–St Jeor: 10 × kg + 6,25 × cm − 5 × edad + 5 (masculino) o −161 (femenino); luego actividad y déficit.', 'Mifflin–St Jeor: 10 × kg + 6.25 × cm − 5 × age + 5 (male) or −161 (female); then activity and deficit.')}</p><p class="lm-v03-sources"><a href="${NUTRITION_REFERENCES.mifflin}" target="_blank" rel="noopener noreferrer">Mifflin–St Jeor</a> · <a href="${NUTRITION_REFERENCES.planner}" target="_blank" rel="noopener noreferrer">NIDDK Body Weight Planner</a></p></section>${controls(t('Guardar objetivo', 'Save target'))}</form>` });
  });

  function profileValues(data) {
    const profile = { mode: data.get('mode') === 'estimate' ? 'estimate' : 'manual', sex: data.get('sex'), pregnant: data.has('pregnant'), breastfeeding: data.has('breastfeeding') };
    for (const key of ['age', 'weightKg', 'heightCm', 'activity', 'deficitPercent', 'manualCalories']) {
      const value = data.get(key);
      if (value !== null && value !== '') profile[key] = Number(value);
    }
    if (profile.deficitPercent === undefined) profile.deficitPercent = 0;
    return profile;
  }
  app.action('nutrition-target-preview', (_, button) => {
    const form = button.closest('form');
    form.querySelector('[data-profile-result]').textContent = targetMessage(calculateNutritionTarget(profileValues(new FormData(form))));
  });
  app.form('nutrition-profile-save', (data, form) => {
    const profile = profileValues(data);
    const result = calculateNutritionTarget(profile);
    if (!result.valid) {
      const message = targetMessage(result);
      const target = form.querySelector('[data-profile-result]');
      if (target) target.textContent = message;
      app.toast(message);
      return;
    }
    app.state.nutritionProfile = profile;
    app.back();
    app.save(t('Objetivo guardado', 'Target saved'));
  });

  function mealForm(meal, { recipe = false, day = '', fromRecipes = false } = {}) {
    const manualValues = meal.nutrientMode === 'estimate' ? meal.manualNutrients ?? {} : meal.nutrients ?? {};
    const hasNutrients = Object.keys(manualValues).length !== 0;
    const nutrientMode = meal.nutrientMode || (hasNutrients ? 'manual' : 'estimate');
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
      <section class="card lm-gn-form-card"><label class="field"><span>${t('Fuente de calorías y macros', 'Calories and macros source')}</span><select name="nutrientMode" data-nutrient-mode><option value="estimate" ${nutrientMode === 'estimate' ? 'selected' : ''}>${t('Estimar por alimentos y gramos', 'Estimate from foods and grams')}</option><option value="manual" ${nutrientMode === 'manual' ? 'selected' : ''}>${t('Usar valores manuales', 'Use manual values')}</option></select></label><div class="lm-v03-estimate" data-food-estimate aria-live="polite">${estimateSummary(meal.foods)}</div><p class="lm-gn-muted">${t('Los valores son aproximados y dependen del alimento y su preparación. Elige una referencia equivalente.', 'Values are approximate and depend on the food and its preparation. Choose a matching reference.')}</p></section>
      <details class="card lm-gn-form-card lm-meal-nutrients"${hasNutrients ? ' open' : ''}>
        <summary><span><strong>${t('Calorías y macros', 'Calories and macros')}</strong><small>${t('Opcional', 'Optional')}</small></span>${icon('chevron-right', 18)}</summary>
        <div class="form-grid lm-gn-two">${nutrients.map(({ id, label, en, unit }) => `<label class="field"><span>${t(label, en)} (${unit})</span>
          <input type="number" inputmode="decimal" min="0" step="any" name="${id}" value="${esc(manualValues[id] ?? '')}" placeholder="—"></label>`).join('')}</div>
        <p class="lm-nutrition-manual">${t('Estos valores solo se usan al elegir valores manuales. Cambiar alimentos no los modifica.', 'These values are used only when manual values are selected. Changing foods does not change them.')}</p>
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
    const template = app.state.mealTemplates.find((item) => item.id === templateId)??ECUADORIAN_RECIPES.find(item=>item.id===templateId);
    const food = template ? { title: template.title, foods: template.foods.map((item) => ({ ...item })), nutrients: { ...template.nutrients }, nutrientMode: template.nutrientMode, manualNutrients: template.manualNutrients ? { ...template.manualNutrients } : undefined } : emptyMeal();
    const selected=day??app.today;
    const meal = { ...food, date: selected, time: selected<app.today?'':app.now?.slice(11, 16)||'13:00' };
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
    list.lastElementChild.querySelector('[name="foodId"]').focus();
    refreshFoodEstimate(button.closest('form'));
  });

  app.action('remove-food', (_, button) => {
    const form = button.closest('form');
    const row = button.closest('[data-repeat-row]');
    const list = row.parentElement;
    row.remove();
    [...list.children].forEach((item, index) => {
      const removeButton = item.querySelector('button');
      removeButton.setAttribute('aria-label', `${t('Quitar alimento', 'Remove food')} ${index + 1}`);
      removeButton.hidden = list.children.length === 1;
    });
    list.parentElement.querySelector('[data-action="add-food"]').focus();
    refreshFoodEstimate(form);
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
      const selectedId = row.querySelector('[name="foodId"]')?.value;
      const grams = Number(row.querySelector('[name="grams"]')?.value);
      const reference = foodCatalog.find(({ id }) => id === selectedId);
      if (reference && (!Number.isFinite(grams) || grams <= 0)) {
        const field = row.querySelector('[name="grams"]');
        field?.setCustomValidity(t('Ingresa una cantidad de gramos positiva.', 'Enter a positive gram amount.')); field?.reportValidity(); field?.addEventListener('input', () => field.setCustomValidity(''), { once: true }); return;
      }
      const food = { name, portion, ...(reference ? { foodId: reference.id, grams } : {}) };
      const estimatedNutrients = estimateFood(food, foodCatalog);
      if (estimatedNutrients) food.estimatedNutrients = estimatedNutrients;
      foods.push(food);
    }
    const values = {};
    for (const { id } of nutrients) {
      const input = data.get(id);
      const amount = Number(input);
      if (input && Number.isFinite(amount) && amount >= 0) values[id] = amount;
    }
    const nutrientMode = data.get('nutrientMode') === 'estimate' ? 'estimate' : 'manual';
    const estimate = nutrientMode === 'estimate' ? estimateFoods(foods, foodCatalog) : null;
    return { title, foods, nutrientMode, nutrients: estimate ? estimate.nutrients : values, ...(estimate ? { manualNutrients: values, nutrientComplete: estimate.complete, nutrientCoverage: estimate.coverage } : {}) };
  }

  function addRecipe({ title, foods, nutrients: values, nutrientMode = 'manual', manualNutrients, nutrientComplete, nutrientCoverage }) {
    app.state.mealTemplates.push({ id: app.id(), title, foods: foods.map((food) => ({ ...food })), nutrients: { ...values }, nutrientMode, ...(manualNutrients ? { manualNutrients: { ...manualNutrients } } : {}), ...(nutrientMode === 'estimate' ? { nutrientComplete, nutrientCoverage } : {}) });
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
