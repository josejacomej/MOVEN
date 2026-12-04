import test from 'node:test';
import assert from 'node:assert/strict';
import { emptyState, validateState } from '../src/runtime.js';
import { financeSnapshot } from '../src/finance-ledger.js';
import { habitStatus, habitWeekStats } from '../src/habit-progress.js';
import { renderHome, registerHomeActions } from '../src/home.js';
import { renderProgress } from '../src/progress.js';
import { buildRecommendations } from '../src/recommendations.js';
import { nutritionInsights, refreshNutritionSnapshots } from '../src/nutrition-model.js';
import { remainingSplashTime, finishSplash } from '../src/startup.js';
import { medicationPresentation, medicationIcon } from '../src/medication-types.js';
import catalog from '../src/food-catalog.json' with { type: 'json' };

const day = '2026-12-03';
const shift = (date, count) => new Date(new Date(`${date}T12:00:00Z`).getTime()+count*86400000).toISOString().slice(0,10);
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function harness() {
  const actions = new Map();
  const app = {
    state:validateState(emptyState()), today:day, now:`${day}T12:00`,locale:'es-EC',
    get settings(){return this.state.settings;},
    t:es=>es,esc,icon:name=>`<svg data-glyph="${name}"></svg>`,
    nav:(name,params={})=>`data-route="${name}" data-params="${esc(JSON.stringify(params))}"`,
    heading:title=>`<h2>${title}</h2>`,empty:(_,title)=>title,
    currency:cents=>`$${(cents/100).toFixed(2)}`,date:value=>value,periodLabel:()=> 'diciembre de 2026',
    pendingMedicationDoses:()=>[],calendarEntries:()=>[],nextRoutine:()=>null,nextMeal:()=>null,
    gymInsights:()=>({weeklySessions:0,totalVolumeKg:0,days:[]}),
    action:(name,fn)=>actions.set(name,fn),save:()=>{},render:()=>{},
    medicationPresentation:type=>medicationPresentation(type,'es'),medicationIcon,
  };
  app.moneyInsights=()=>financeSnapshot(app.state,day);
  app.moneyTotals=()=>app.moneyInsights();
  app.habitInsights=()=>habitWeekStats(app.state.habits,day);
  app.nutritionInsights=()=>nutritionInsights(app.state.meals,app.state.nutritionProfile,day,shift,catalog);
  registerHomeActions(app);
  return {app,actions};
}

test('Hoy y gráfica separan saldo real, neto del período y transferencias',()=>{
  const {app}=harness();
  const account=app.state.accounts[0];account.openingBalanceCents=50000;
  app.state.accounts.push({id:'savings',name:'Ahorro',currency:'USD',openingBalanceCents:0});
  app.state.movements.push({id:'spend',accountId:account.id,type:'expense',cents:5000,currency:'USD',date:day,category:'Comida'});
  app.state.balanceAdjustments.push({id:'reconcile',accountId:account.id,deltaCents:15000,date:day});
  app.state.moneyTransfers.push({id:'transfer',fromAccountId:account.id,toAccountId:'savings',fromCents:10000,toCents:10000,date:day});
  assert.equal(app.moneyInsights().accountBalance,60000);
  const html=renderHome(app);
  assert.match(html,/Dinero disponible: \$600\.00/);
  assert.match(html,/Neto del período: \$-50\.00/);
  app.progressTab='money';
  const chart=renderProgress(app);
  assert.match(chart,/\$50\.00/);
  assert.match(chart,/2026-12-03: \$50\.00/);
  assert.match(chart,/statistics/);
});

test('avance desde Hoy actualiza hábitos, recomendación y gráfica sin completar prematuramente',()=>{
  const {app,actions}=harness();
  app.state.habits.push({id:'water',title:'Agua',target:2,unit:'L',step:.5,history:[],logs:{}});
  actions.get('home-habit-add')({id:'water'});actions.get('home-habit-add')({id:'water'});
  assert.equal(habitStatus(app.state.habits[0],day).percent,50);
  assert.equal(app.habitInsights().completionRate,50);
  assert.match(renderHome(app),/1 \/ 2 L · 50%/);
  assert.equal(buildRecommendations(app).find(item=>item.id==='habit').percent,50);
  assert.deepEqual(app.state.habits[0].history,[]);
  actions.get('home-habit-add')({id:'water'});actions.get('home-habit-add')({id:'water'});
  assert.equal(app.habitInsights().completed,1);
  assert.match(renderHome(app),/Desmarcar hábito: Agua/);
  app.state.habits[0].step=.001;
  app.state.habits[0].logs={};app.state.habits[0].history=[];
  assert.match(renderHome(app),/Añadir 0,001 L/);
});

test('Hoy conserva tipo crema y utiliza confirmación de aplicación',()=>{
  const {app}=harness();
  app.pendingMedicationDoses=()=>[{id:'care',name:'Crema facial',medicationType:'cream',date:day,time:'09:00',dose:'Una aplicación'}];
  const html=renderHome(app);
  assert.match(html,/Confirmar aplicación: Crema facial/);
  assert.match(html,/Crema/);
  assert.equal(buildRecommendations(app)[0].medicationType,'cream');
});

test('nutrición parcial no presenta un total desconocido como cero y conserva snapshot para widget',()=>{
  const {app}=harness();
  app.state.meals.push({id:'meal',title:'Receta',date:day,consumed:true,nutrientMode:'estimate',foods:[{name:'Personalizado',foodId:'unknown',grams:100}],nutrients:{}});
  refreshNutritionSnapshots(app.state,catalog);
  assert.equal(app.state.meals[0].nutrientComplete,false);
  assert.equal(app.state.meals[0].nutrientCoverage,0);
  assert.equal(app.nutritionInsights().consumedCalories,null);
  assert.equal(buildRecommendations(app).find(item=>item.id==='nutrition-data').route,'nutrition');
  app.progressTab='nutrition';
  assert.match(renderProgress(app),/Sin datos/);
  assert.doesNotMatch(renderProgress(app),/>0 kcal</);
  assert.equal(catalog.length,38);
});

test('splash no añade 5 segundos de espera y se retira incluso si la carga ya fue lenta',()=>{
  assert.equal(remainingSplashTime(0,200),500);
  assert.equal(remainingSplashTime(0,9000),0);
  assert.equal(remainingSplashTime(200,0),700);
  const timers=[];let removed=false;
  globalThis.document={getElementById:()=>({dataset:{startedAt:'0'},classList:{add(){}},remove(){removed=true;}})};
  globalThis.window={setTimeout(fn,ms){timers.push(ms);fn();}};
  finishSplash();
  assert.ok(timers[0]<=700);assert.equal(timers[1],160);assert.equal(removed,true);
});
