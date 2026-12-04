import test from 'node:test';
import assert from 'node:assert/strict';
import { EXERCISE_CATALOG, ROUTINE_TEMPLATES, plannedExercises, previousWeight, gymInsights } from '../src/exercise-catalog.js';
import { exerciseVisual, EXERCISE_PATTERNS } from '../src/exercise-visuals.js';
import { estimateFood, estimateFoods, mealNutrition, calculateNutritionTarget, nutritionInsights, refreshNutritionSnapshots } from '../src/nutrition-model.js';
import { registerGymNutrition } from '../src/gym-nutrition.js';
import foodCatalog from '../src/food-catalog.json' with { type: 'json' };

const today = '2026-12-03';
const shift = (day, amount) => new Date(new Date(`${day}T12:00:00Z`).getTime() + amount * 86400000).toISOString().slice(0, 10);
const fixture = [{ id: 'known', per100g: { calories: 200, protein: 10, carbs: 20, fat: 8 } }];
const field = (value = '') => ({ value: String(value), get valueAsNumber() { return Number(this.value); }, setCustomValidity() {}, reportValidity() {}, addEventListener() {}, focus() {} });
const data = (values) => { const result = new FormData(); Object.entries(values).forEach(([key, value]) => result.set(key, value)); return result; };

function harness(lang = 'es') {
  const routes = new Map(), actions = new Map(), forms = new Map();
  let serial = 0;
  const app = { today, shift, locale: lang, t: (es, en) => lang === 'en' ? en : es, state: { routines: [], sessions: [], meals: [], mealTemplates: [], customExercises: [] },
    esc: (value = '') => String(value ?? '').replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char])), icon: () => '',
    register: (key, handler) => routes.set(key, handler), action: (key, handler) => actions.set(key, handler), form: (key, handler) => forms.set(key, handler),
    nav: (key, params = {}) => `data-route="${key}" data-params="${JSON.stringify(params).replaceAll('"', '&quot;')}"`, page: ({ body }) => body,
    heading: (title, subtitle = '', action = '') => `${title}${subtitle}${action}`, empty: () => '', date: (date) => date,
    id: () => `id-${++serial}`, go() {}, back() {}, save() {}, toast(message) { this.message = message; },
  };
  registerGymNutrition(app);
  return { app, routes, forms, actions };
}

test('15 ejercicios con SVG propios distintos, seis plantillas y nombres legacy compatibles', () => {
  assert.ok(EXERCISE_CATALOG.length >= 12);
  assert.deepEqual(ROUTINE_TEMPLATES.map(({ label }) => label), ['Upper', 'Lower', 'Push', 'Pull', 'Legs', 'Full Body']);
  assert.ok(EXERCISE_CATALOG.every((exercise) => EXERCISE_PATTERNS.includes(exercise.pattern)));
  const visuals = EXERCISE_CATALOG.map((exercise) => exerciseVisual(exercise.pattern, exercise.name));
  assert.equal(new Set(visuals).size, EXERCISE_CATALOG.length);
  assert.ok(visuals.every((svg) => svg.includes('<svg') && !svg.includes('<image') && !svg.includes('http')));
  assert.deepEqual(plannedExercises({ exercises: ['Press propio', { name: 'Otro', sets: 4 }] }), [{ name: 'Press propio', sets: 1 }, { name: 'Otro', sets: 4 }]);
});

test('abrir una plantilla permite editar antes de guardarla y registrar ejercicios propios', () => {
  const h = harness();
  const html = h.routes.get('routine-new')({ templateId: 'upper' });
  assert.match(html, /data-form="routine-save"/);
  assert.match(html, /name="title"/);
  assert.match(html, /name="setCount"/);
  assert.match(html, /name="exerciseChoice"/);
  assert.equal(h.app.state.routines.length, 0);
  h.forms.get('routine-save')(data({}), { dataset: {}, elements: { title: field('Mi Upper'), date: field(''), time: field('') }, querySelectorAll: () => [{ querySelector: (selector) => selector.includes('setCount') ? field('2') : field('Press propio') }] });
  assert.equal(h.app.state.routines[0].title, 'Mi Upper');
  assert.deepEqual(h.app.state.routines[0].exercises, [{ name: 'Press propio', sets: 2 }]);
  h.forms.get('exercise-save')(data({ pattern: 'row' }), { elements: { name: field('Remo de José'), muscle: field('Espalda') } });
  assert.deepEqual(h.app.state.customExercises[0], { id: 'id-2', name: 'Remo de José', muscle: 'Espalda', pattern: 'row' });
  assert.match(h.routes.get('gym')({ tab: 'catalog' }), /Remo de José/);
  const english = harness('en');
  english.app.state.customExercises.push({ id: 'mine', name: 'Mi ejercicio', muscle: 'Espalda', pattern: 'row' });
  assert.match(english.routes.get('gym')({ tab: 'catalog' }), /Bench press/);
  assert.match(english.routes.get('gym')({ tab: 'catalog' }), /Mi ejercicio/);
});

test('último peso usa sesiones por fecha, reconoce ID y conserva historial al editar rutina', () => {
  const sessions = [
    { date: '2026-11-20', exercises: [{ name: 'Press de banca', exerciseId: 'bench-press', sets: [{ kg: 20, reps: 8 }] }] },
    { date: today, exercises: [{ name: 'Press de banca', exerciseId: 'bench-press', sets: [{ kg: 30, reps: 10 }, { kg: 32.5, reps: 8 }] }] },
  ];
  assert.equal(previousWeight(sessions, 'Bench press', 'bench-press'), 32.5);
  assert.equal(previousWeight(sessions, '  PRESS DE BANCA '), 32.5);
  assert.equal(previousWeight([{ date: today, exercises: [{ name: 'Press de banca', sets: [{ kg: 37.5, reps: 8 }] }] }], 'Bench press', 'bench-press'), 37.5);
  const h = harness(); h.app.state.sessions = sessions;
  const original = structuredClone(sessions);
  h.app.state.routines.push({ id: 'routine', title: 'Editable', exercises: ['Press de banca'] });
  h.forms.get('routine-save')(data({}), { dataset: { id: 'routine' }, elements: { title: field('Cambiada'), date: field(''), time: field('') }, querySelectorAll: () => [{ querySelector: (selector) => selector.includes('setCount') ? field('1') : field('Sentadilla') }] });
  assert.deepEqual(h.app.state.sessions, original);
});

test('estadísticas cuentan sesiones y kg × repeticiones y no inventan mejora con una sola sesión', () => {
  const one = { date: today, exercises: [{ name: 'Press', sets: [{ kg: 20, reps: 10 }, { kg: 25, reps: 8 }] }] };
  const first = gymInsights([one], today, shift);
  assert.equal(first.weeklySessions, 1); assert.equal(first.totalVolumeKg, 400);
  assert.equal(first.records[0].previousKg, null); assert.equal(first.records[0].improved, null);
  const repeated = gymInsights([{ ...one, exercises: [...one.exercises, { name: 'Press', sets: [{ kg: 30, reps: 5 }] }] }], today, shift);
  assert.equal(repeated.records[0].kg, 30); assert.equal(repeated.records[0].previousKg, null); assert.equal(repeated.records[0].improved, null);
  const next = gymInsights([{ date: '2026-12-02', exercises: [{ name: 'Press', sets: [{ kg: 15, reps: 10 }] }] }, one], today, shift);
  assert.equal(next.totalVolumeKg, 550); assert.equal(next.records[0].previousKg, 15); assert.equal(next.records[0].improved, true);
  assert.equal(next.days.length, 7);
});

test('gramos escalan macros y cobertura parcial nunca presenta alimentos desconocidos como cero completo', () => {
  assert.deepEqual(estimateFood({ foodId: 'known', grams: 150 }, fixture), { calories: 300, protein: 15, carbs: 30, fat: 12 });
  assert.equal(estimateFood({ foodId: 'known', grams: -2 }, fixture), null);
  const estimate = estimateFoods([{ foodId: 'known', grams: 150 }, { name: 'Receta desconocida', portion: '1 plato' }], fixture);
  assert.equal(estimate.nutrients.calories, 300); assert.equal(estimate.coverage, 0.5); assert.equal(estimate.complete, false);
  assert.deepEqual(estimateFoods([{ name: 'Desconocido' }], fixture).nutrients, {});
  const insight = nutritionInsights([{ date: today, consumed: true, nutrientMode: 'estimate', foods: [{ foodId: 'known', grams: 150 }, { name: 'Otro' }] }], { mode: 'manual', manualCalories: 2100 }, today, shift, fixture);
  assert.equal(insight.consumedCalories, 300); assert.equal(insight.targetCalories, 2100); assert.equal(insight.coverage, 0.5); assert.equal(insight.complete, false);
  assert.equal(insight.days[0].value, null);
});

test('Mifflin, déficit y actividad ajustables; menores, embarazo y resultados demasiado bajos requieren manual', () => {
  const profile = { mode: 'estimate', age: 30, weightKg: 70, heightCm: 175, sex: 'male', activity: 1.6, deficitPercent: 10 };
  const result = calculateNutritionTarget(profile);
  assert.equal(result.calories, 2374); assert.equal(result.maintenanceCalories, 2638);
  assert.equal(calculateNutritionTarget({ ...profile, sex: 'female' }).calories, 2135);
  assert.equal(calculateNutritionTarget({ ...profile, deficitPercent: 20 }).calories, 2110);
  for (const bad of [{ age: 17 }, { age: 101 }, { pregnant: true }, { breastfeeding: true }]) {
    assert.equal(calculateNutritionTarget({ ...profile, ...bad }).reason, 'manual-required');
  }
  for (const bad of [{ weightKg: -1 }, { heightCm: 0 }, { age: NaN }, { activity: 3 }, { deficitPercent: 21 }]) assert.equal(calculateNutritionTarget({ ...profile, ...bad }).valid, false);
  const low = calculateNutritionTarget({ ...profile, sex: 'female', age: 100, weightKg: 25, heightCm: 120, activity: 1.4, deficitPercent: 20 });
  assert.equal(low.reason, 'review-manual'); assert.equal(low.calories, null);
  const manualLow = calculateNutritionTarget({ mode: 'manual', manualCalories: 900 });
  assert.equal(manualLow.valid, false); assert.equal(manualLow.calories, null); assert.equal(manualLow.reason, 'review-manual');
  assert.equal(calculateNutritionTarget({ mode: 'manual', manualCalories: 1800 }).calories, 1800);
  assert.equal(calculateNutritionTarget({ mode: 'manual', manualCalories: 1000 }).valid, true);
  assert.equal(mealNutrition({ foods: [{ name: 'Porción' }], nutrients: { calories: 100 }, nutrientMode: 'manual' }, fixture).nutrients.calories, 100);
  const h = harness();
  h.app.state.nutritionProfile = { mode: 'manual', manualCalories: 1800 };
  h.forms.get('nutrition-profile-save')(data({ mode: 'manual', manualCalories: 900 }), { querySelector: () => ({ textContent: '' }) });
  assert.equal(h.app.state.nutritionProfile.manualCalories, 1800);
  assert.match(h.app.message, /demasiado bajo/);
  h.app.state.nutritionProfile = { mode: 'manual', manualCalories: 900 };
  assert.equal(h.app.nutritionInsights(today).targetCalories, null);
});

test('macros manuales guardadas no se sobreescriben al elegir referencias o cambiar gramos', () => {
  const meal = { foods: [{ foodId: 'known', grams: 150 }], nutrients: { calories: 800, protein: 42 } };
  assert.deepEqual(mealNutrition(meal, fixture).nutrients, { calories: 800, protein: 42 });
  meal.foods[0].grams = 250;
  assert.equal(mealNutrition(meal, fixture).nutrients.calories, 800);
  const h = harness(), reference = foodCatalog[0];
  const rows = [{ querySelector: (selector) => field({ '[name="food"]': 'Comida propia', '[name="portion"]': '150 g', '[name="foodId"]': reference.id, '[name="grams"]': 150 }[selector]) }];
  const form = { dataset: {}, elements: { title: field('Almuerzo propio') }, querySelectorAll: () => rows };
  h.forms.get('meal-save')(data({ date: today, time: '13:00', calories: 801, protein: 43, nutrientMode: 'manual' }), form, {});
  assert.equal(h.app.state.meals[0].nutrients.calories, 801);
  assert.equal(h.app.state.meals[0].foods[0].grams, 150);
  h.forms.get('meal-save')(data({ date: today, time: '13:00', calories: 801, protein: 43, nutrientMode: 'estimate', saveRecipe: 'yes' }), form, {});
  const estimated = h.app.state.meals[1];
  assert.equal(estimated.nutrients.calories, reference.per100g.calories * 1.5);
  assert.equal(estimated.manualNutrients.calories, 801);
  assert.equal(estimated.nutrientComplete, true);
  assert.equal(estimated.nutrientCoverage, 1);
  assert.equal(h.app.state.mealTemplates[0].nutrientMode, 'estimate');
  assert.equal(h.app.state.mealTemplates[0].manualNutrients.calories, 801);
  assert.equal(h.app.state.mealTemplates[0].nutrientComplete, true);
  assert.equal(h.app.state.mealTemplates[0].nutrientCoverage, 1);
});

test('snapshot nativo marca IDs desconocidos como parciales sin cambiar nutrientes manuales', () => {
  const manual = { nutrientMode: 'manual', nutrients: { calories: 100 }, foods: [{ name: 'Propia', portion: '1 taza' }] };
  const original = structuredClone(manual);
  const partial = { nutrientMode: 'estimate', nutrients: { calories: 9999 }, manualNutrients: { calories: 700 }, foods: [{ foodId: 'known', grams: 100 }, { foodId: 'nonexistent-id', grams: 100 }] };
  const unknown = { nutrientMode: 'estimate', nutrients: { calories: 8888 }, foods: [{ foodId: 'nonexistent-id', grams: 150 }] };
  refreshNutritionSnapshots({ meals: [manual, partial], mealTemplates: [unknown] }, fixture);
  assert.deepEqual(manual, original);
  assert.equal(partial.nutrients.calories, 200); assert.equal(partial.nutrientComplete, false); assert.equal(partial.nutrientCoverage, 0.5);
  assert.equal(partial.manualNutrients.calories, 700);
  assert.deepEqual(unknown.nutrients, {}); assert.equal(unknown.nutrientComplete, false); assert.equal(unknown.nutrientCoverage, 0);
});
