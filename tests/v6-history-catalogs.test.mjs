import test from 'node:test';
import assert from 'node:assert/strict';
import * as gym from '../src/gym-nutrition.js';
import { registerDayModules } from '../src/day-modules.js';
import { EXERCISE_CATALOG } from '../src/exercise-catalog.js';
import { EXERCISE_PATTERNS, exerciseVisual } from '../src/exercise-visuals.js';
import { mealNutrition } from '../src/nutrition-model.js';
import foodCatalog from '../src/food-catalog.json' with { type: 'json' };

const today = '2026-12-26';
const past = '2026-12-22';
const values = (entries) => { const data = new FormData(); for (const [key, value] of Object.entries(entries)) data.set(key, value); return data; };
function field(value = '') {
  return { value: String(value), get valueAsNumber() { return Number(this.value); }, focus() {}, reportValidity() {}, addEventListener() {}, setCustomValidity() {} };
}
function harness(state = {}, success = true) {
  const routes = new Map(), forms = new Map(), actions = new Map(), messages = [], navigation = [];
  let serial = 0;
  const esc = (value = '') => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const app = {
    today, now: `${today}T10:30`, locale:'es-EC', state: { routines:[], sessions:[], customExercises:[], meals:[], mealTemplates:[], nutritionProfile:{}, habits:[], reminders:[], ...structuredClone(state) },
    esc, icon: () => '', t: es => es, nav: (route, params = {}) => `data-route="${route}" data-params="${esc(JSON.stringify(params))}"`,
    register: (name, fn) => routes.set(name, fn), form: (name, fn) => forms.set(name, fn), action: (name, fn) => actions.set(name, fn),
    page: ({title='',body=''}) => `<h1>${title}</h1>${body}`, heading: title => `<h2>${title}</h2>`, empty: (_,title,copy) => `${title}${copy}`,
    date: value => value, shift: (day,n) => new Date(new Date(`${day}T12:00:00Z`).getTime() + n*86400000).toISOString().slice(0,10),
    id: () => `new-${++serial}`, go: (route,params) => navigation.push({route,params}), back() {}, render() {}, toast: message => messages.push(message),
    save: message => messages.push(message), commitState: async (next,message) => { if (!success) return false; app.state=next; messages.push(message); return true; },
  };
  gym.registerGymNutrition(app); registerDayModules(app);
  return {app,routes,forms,actions,messages,navigation};
}
const routine = { id:'r', title:'Mi rutina', exercises:[{ exerciseId:'bench-press', name:'Press de banca', sets:1 }] };
function sessionForm(day = past) {
  return { dataset:{routineId:'r',routineTitle:'Mi rutina'}, elements:{date:field(day)}, querySelector:()=>field(), querySelectorAll:()=>[{
    dataset:{exercise:'Press de banca',exerciseId:'bench-press'}, querySelectorAll:()=>[{querySelector: selector => field(selector.includes('kg') ? '20' : '8')}],
  }] };
}

test('el catálogo amplía movimientos visuales sin cambiar las identidades conocidas', () => {
  assert.ok(EXERCISE_CATALOG.length >= 30);
  assert.equal(new Set(EXERCISE_CATALOG.map(item=>item.id)).size,EXERCISE_CATALOG.length);
  assert.equal(EXERCISE_CATALOG.find(item=>item.id==='bench-press').name,'Press de banca');
  for (const item of EXERCISE_CATALOG) {
    assert.ok(item.name && item.nameEn && EXERCISE_PATTERNS.includes(item.pattern), item.id);
    assert.match(exerciseVisual(item.pattern,item.name),/role="img"/);
  }
});

test('las recetas ecuatorianas son plantillas orientativas y calculan desde referencias válidas', () => {
  assert.ok(gym.ECUADORIAN_RECIPES?.length >= 4);
  const base = harness();
  assert.deepEqual(base.app.state.mealTemplates, []);
  assert.deepEqual(base.app.state.meals, []);
  for (const recipe of gym.ECUADORIAN_RECIPES) {
    assert.equal(recipe.consumed,undefined);
    assert.equal(recipe.nutrientMode,'estimate');
    assert.equal(mealNutrition(recipe,foodCatalog).complete,true,recipe.title);
    assert.ok(mealNutrition(recipe,foodCatalog).nutrients.calories>0,recipe.title);
    assert.ok(recipe.foods.every(food=>food.grams>0 && foodCatalog.some(ref=>ref.id===food.foodId)));
  }
  assert.match(base.routes.get('nutrition')({view:'recipes'}),/Sabores de aquí/);
  const html=base.routes.get('meal-quick')({day:past,templateId:gym.ECUADORIAN_RECIPES[0].id});
  assert.match(html,/Locro/);
  assert.doesNotMatch(html,/lm-meal-done/);
  assert.deepEqual(base.app.state.meals,[]);
});

test('una sesión pasada conserva su fecha y no aparece como entrenamiento de hoy', async () => {
  const h = harness({routines:[routine]});
  assert.match(h.routes.get('session-new')({id:'r',day:past}),/name="date"[^>]*value="2026-12-22"/);
  await h.forms.get('gym-session')(values({date:past}),sessionForm());
  assert.equal(h.app.state.sessions[0].date,past);
  assert.equal(h.app.gymInsights().days.at(-1).value,0);
  assert.equal(h.app.state.sessions[0].exercises[0].sets[0].kg,20);
  assert.deepEqual(h.navigation.at(-1),{route:'gym',params:{tab:'history'}});
});

test('la captura de sesión rechaza fechas futuras e imposibles sin modificar el historial', async () => {
  const h=harness({routines:[routine]});
  for (const date of ['2026-12-27','2026-02-30','']) await h.forms.get('gym-session')(values({date}),sessionForm(date));
  assert.deepEqual(h.app.state.sessions,[]);
  assert.equal(h.navigation.length,0);
});

test('fallar el guardado de una sesión no publica datos ni sale del formulario', async () => {
  const h=harness({routines:[routine]},false);
  await h.forms.get('gym-session')(values({date:past}),sessionForm());
  assert.deepEqual(h.app.state.sessions,[]);
  assert.equal(h.navigation.length,0);
});

test('el historial de hábitos corrige el día elegido conservando su meta y unidad originales', async () => {
  const habit={id:'water',title:'Agua',target:2000,unit:'ml',step:250,history:[],logs:{[past]:{value:1,target:2,unit:'L'},[today]:{value:500,target:2000,unit:'ml'}}};
  const h=harness({habits:[habit]});
  assert.ok(h.routes.has('habit-history'));
  await h.forms.get('habit-progress')(values({id:'water',day:past,value:'1.5',target:'999',unit:'inventada'}));
  assert.deepEqual(h.app.state.habits[0].logs[past],{value:1.5,target:2,unit:'L'});
  assert.deepEqual(h.app.state.habits[0].logs[today],habit.logs[today]);
});

test('un día de hábito sin registro exige la meta histórica y no supone incumplimiento', async () => {
  const h=harness({habits:[{id:'water',title:'Agua',target:2000,unit:'ml',step:250,history:[],logs:{}}]});
  await h.forms.get('habit-progress')(values({id:'water',day:past,value:'1'}));
  assert.equal(h.app.state.habits[0].logs[past],undefined);
  await h.forms.get('habit-progress')(values({id:'water',day:past,value:'1',target:'2',unit:'L'}));
  assert.deepEqual(h.app.state.habits[0].logs[past],{value:1,target:2,unit:'L'});
  assert.match(h.routes.get('habits')(),/Sin registro/);
  await h.forms.get('habit-progress')(values({id:'water',day:'2026-12-27',value:'1',target:'2',unit:'L'}));
  assert.equal(h.app.state.habits[0].logs['2026-12-27'],undefined);
});

test('fallar el guardado de un hábito anterior conserva el dato previo', async () => {
  const h=harness({habits:[{id:'water',title:'Agua',target:2,unit:'L',step:0.25,history:[],logs:{}}]},false);
  await h.forms.get('habit-progress')(values({id:'water',day:past,value:'1',target:'2',unit:'L'}));
  assert.equal(h.app.state.habits[0].logs[past],undefined);
});

test('una comida anterior exige elegir su hora en lugar de asumir la hora actual', () => {
  const h=harness();
  assert.match(h.routes.get('meal-quick')({day:past}),/name="time" required value=""/);
  assert.match(h.routes.get('meal-quick')({day:today}),/name="time" required value="10:30"/);
});
