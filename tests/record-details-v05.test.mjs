import test from 'node:test';
import assert from 'node:assert/strict';
import {recordNavigation,registerRecordActions} from '../src/record-actions.js';
import {emptyState,validateState} from '../src/runtime.js';
import {seedMoneyNotes} from '../src/money-notes.js';
import {seedGymNutrition} from '../src/gym-nutrition.js';
import {seedDayModules} from '../src/day-modules.js';
import {seedPlanning} from '../src/planning.js';

const today='2026-12-07';
const shift=(day,count)=>new Date(Date.parse(`${day}T12:00Z`)+count*86400000).toISOString().slice(0,10);
const escape=value=>String(value??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
function fixture(){
  const state=validateState({...emptyState(),...seedMoneyNotes({today,shift}),...seedGymNutrition(today),...seedDayModules(today),...seedPlanning(today)});
  const category=state.moneyCategories[0];category.subcategories.push({id:'sub-detail',name:'Subcategoría personal',archived:false});
  state.customExercises.push({id:'own-exercise',name:'Ejercicio personal',muscle:'Piernas',pattern:'squat'});
  state.balanceAdjustments.push({id:'own-adjustment',accountId:state.accounts[0].id,date:today,deltaCents:500,memo:'Corrección'});
  state.moneyTransfers.push({id:'own-transfer',fromAccountId:state.accounts[0].id,toAccountId:state.accounts[0].id,date:today,fromCents:100,toCents:100,memo:'Ejemplo'});
  const routes=new Map(),actions=new Map(),navigation=[];
  const app={state,t:es=>es,esc:escape,icon:name=>`<svg data-icon="${name}"></svg>`,locale:'es-EC',today,get settings(){return this.state.settings;},currency:(cents,currency='USD')=>`${(cents/100).toFixed(2)} ${currency}`,nav:(name,params={})=>{const target=recordNavigation(name,params);return `data-route="${target.name}" data-params="${escape(JSON.stringify(target.params))}"`;},action:(name,handler)=>actions.set(name,handler),register:(name,handler)=>routes.set(name,handler),page:({title,body})=>`<h1>${escape(title)}</h1>${body}`,toast:()=>{},go:(...args)=>navigation.push(args),commitState:async next=>{app.state=next;return true;}};
  registerRecordActions(app);return {app,routes,actions,navigation};
}
test('existing listing links open details, explicit Edit opens editor, creation remains direct',()=>{
  const normal=recordNavigation('medication-edit',{id:'med',day:today});
  assert.equal(normal.name,'record-detail');assert.equal(normal.params.collection,'medication');assert.deepEqual(normal.params.editorParams,{id:'med',day:today});
  assert.deepEqual(recordNavigation('medication-edit',{id:'med',_recordEdit:true}),{name:'medication-edit',params:{id:'med'}});
  assert.deepEqual(recordNavigation('movement-new',{type:'expense'}),{name:'movement-new',params:{type:'expense'}});
  assert.deepEqual(recordNavigation('recipe-edit',{}),{name:'recipe-edit',params:{}});
  const sub=recordNavigation('money-subcategory-edit',{id:'sub',categoryId:'parent'});assert.equal(sub.params.parentId,'parent');
});
test('all module records have an individual read-only detail and contextual delete action',()=>{
  const {app,routes}=fixture();const original=structuredClone(app.state);
  for(const collection of ['accounts','movements','moneyTransfers','balanceAdjustments','moneyCategories','budgets','routines','customExercises','sessions','meals','mealTemplates','medication','habits','reminders','notes','calendarEvents']){
    const item=app.state[collection][0];assert.ok(item,collection);
    const html=routes.get('record-detail')({collection,id:item.id});
    assert.match(html,new RegExp(`data-collection="${collection}"`),collection);
    assert.match(html,/data-action="record-delete"/);
    assert.doesNotMatch(html,/<form\b/);
    assert.doesNotMatch(html,/\[object Object\]/);
    if(!['sessions','balanceAdjustments'].includes(collection))assert.match(html,/> Editar<\/button>/);
  }
  const parent=app.state.moneyCategories[0];
  assert.match(routes.get('record-detail')({collection:'moneySubcategories',id:'sub-detail',parentId:parent.id}),/Subcategoría personal/);
  assert.deepEqual(app.state,original);
});
test('module toolbar is empty and record chooser exposes only View, never edit or delete',()=>{
  const {app,routes}=fixture();
  assert.equal(app.recordToolbar({name:'money'}),'');
  assert.match(app.recordFooter({name:'money'}),/Ver todos los registros/);
  const html=routes.get('manage-records')({module:'money'});
  assert.match(html,/data-route="record-detail"/);assert.doesNotMatch(html,/record-delete|>Editar<|>Eliminar</);
  assert.doesNotMatch(app.recordFooter({name:'record-detail',params:{}}),/Ver todos/);
});
test('record details preserve escaped content and unknown/stale IDs are non-destructive',()=>{
  const {app,routes}=fixture();const note=app.state.notes[0];note.content='<img src=x onerror=alert(1)>\nSegunda línea';note.title='<Título>';
  const html=routes.get('record-detail')({collection:'notes',id:note.id});
  assert.match(html,/&lt;Título&gt;/);assert.match(html,/&lt;img/);assert.doesNotMatch(html,/<img src=x/);
  assert.match(routes.get('record-detail')({collection:'settings',id:'oops'}),/Registro no disponible/);
  assert.match(routes.get('record-detail')({collection:'notes',id:'deleted'}),/Registro no disponible/);
});
test('routine, meal and medication actions stay inside their own details',()=>{
  const {app,routes}=fixture();
  assert.match(routes.get('record-detail')({collection:'routines',id:app.state.routines[0].id}),/data-route="session-new"/);
  const meal=app.state.meals.find(entry=>!entry.consumed);assert.ok(meal);
  const html=routes.get('record-detail')({collection:'meals',id:meal.id});assert.match(html,/Registrar consumo/);assert.match(html,/data-route="meal-edit"/);
  assert.match(routes.get('record-detail')({collection:'medication',id:app.state.medication[0].id}),/Ver tomas e historial/);
});
test('budget detail shows its real period limit in cents rather than a transaction amount',()=>{
  const {app,routes}=fixture();const budget=app.state.budgets[0];budget.limit=12345;
  const html=routes.get('record-detail')({collection:'budgets',id:budget.id});
  assert.match(html,/Límite del período/);assert.match(html,/123\.45 USD/);
});
test('credit detail separates debt and credit balance, and routine detail supports legacy strings and own exercises',()=>{
  const {app,routes}=fixture();
  const card={id:'credit-detail',name:'Mi tarjeta',type:'credit',currency:'USD',openingBalanceCents:-50000,archived:false,creditLimitCents:120000,statementDay:15,paymentDay:30};app.state.accounts.push(card);
  let html=routes.get('record-detail')({collection:'accounts',id:card.id});
  assert.match(html,/Deuda actual<\/dt><dd>500\.00 USD/);assert.match(html,/Límite de crédito<\/dt><dd>1200\.00 USD/);assert.match(html,/Saldo a favor<\/dt><dd>0\.00 USD/);
  card.openingBalanceCents=7500;html=routes.get('record-detail')({collection:'accounts',id:card.id});
  assert.match(html,/Deuda actual<\/dt><dd>0\.00 USD/);assert.match(html,/Saldo a favor<\/dt><dd>75\.00 USD/);
  const routine=app.state.routines[0];routine.exercises=['Press de banca',{name:'Ejercicio propio',sets:4,exerciseId:'own-exercise'}];
  html=routes.get('record-detail')({collection:'routines',id:routine.id});
  assert.match(html,/Press de banca/);assert.match(html,/Ejercicio propio/);assert.match(html,/4 series/);assert.doesNotMatch(html,/\[object Object\]/);
});
