import test from 'node:test';
import assert from 'node:assert/strict';
import {planDeletion} from '../src/record-deletion.js';
import {registerRecordActions} from '../src/record-actions.js';
import {emptyState,validateState} from '../src/runtime.js';
import {seedMoneyNotes} from '../src/money-notes.js';
import {seedGymNutrition} from '../src/gym-nutrition.js';
import {seedDayModules} from '../src/day-modules.js';
import {seedPlanning} from '../src/planning.js';
import {validateBackupState} from '../src/data-transfer.js';
import {balancesByCurrency} from '../src/finance-ledger.js';
const day='2026-12-03';
const shift=(date,count)=>new Date(new Date(`${date}T12:00Z`).getTime()+count*86400000).toISOString().slice(0,10);
const base=()=>validateState({...emptyState(),...seedMoneyNotes({today:day,shift}),...seedGymNutrition(day),...seedDayModules(day),...seedPlanning(day)});
test('borrar medicación retira pautas y todos sus logs sin mutar original ni otra medicación',()=>{
  const state=base();const before=structuredClone(state);const id=state.medication[0].id;
  const result=planDeletion(state,{collection:'medication',id});
  assert.equal(result.state.medication.length,0);assert.equal(Object.keys(result.state.medicationLog).length,0);
  assert.equal(result.counts.medicationLogs,3);assert.deepEqual(state,before);validateBackupState(result.state);
});
test('cuenta elimina solo operaciones vinculadas y transferencias de ambos lados, recalculando saldos',()=>{
  const state=base();const id=state.accounts[0].id;
  state.accounts.push({id:'savings',name:'Ahorro',currency:'USD',type:'savings',openingBalanceCents:50000,archived:false});
  state.moneyTransfers.push({id:'transfer',fromAccountId:id,toAccountId:'savings',fromCents:10000,toCents:10000,date:day,memo:''});
  state.balanceAdjustments.push({id:'adjust',accountId:id,deltaCents:700,date:day,memo:''});
  const result=planDeletion(state,{collection:'accounts',id});
  assert.equal(result.state.movements.length,0);assert.equal(result.state.balanceAdjustments.length,0);assert.equal(result.state.moneyTransfers.length,0);
  assert.deepEqual(balancesByCurrency(result.state),{USD:50000});assert.match(result.description,/otras cuentas/);validateBackupState(result.state);
});
test('categoría borrada conserva importes y saldos, reasigna movimientos y elimina presupuestos relacionados',()=>{
  const state=base();const movement=state.movements.find(item=>item.type==='expense');const id=movement.categoryId;
  const before=balancesByCurrency(state);const result=planDeletion(state,{collection:'moneyCategories',id});
  assert.ok(!result.state.moneyCategories.some(item=>item.id===id));
  assert.equal(result.state.movements.find(item=>item.id===movement.id).cents,movement.cents);
  assert.equal(result.state.movements.find(item=>item.id===movement.id).category,'Sin categoría');
  assert.deepEqual(balancesByCurrency(result.state),before);assert.equal(result.counts.budgets,1);validateBackupState(result.state);
  const fallback=result.state.moneyCategories.find(item=>item.name==='Sin categoría');
  const again=planDeletion(result.state,{collection:'moneyCategories',id:fallback.id});
  assert.ok(!again.state.moneyCategories.some(item=>item.id===fallback.id));validateBackupState(again.state);
});
test('subcategoría mantiene la categoría y el importe, sin referencias rotas en copias',()=>{
  const state=base();const movement=state.movements.find(item=>item.type==='expense');const parent=state.moneyCategories.find(item=>item.id===movement.categoryId);
  parent.subcategories.push({id:'market',name:'Mercado',archived:false});movement.subcategoryId='market';movement.subcategory='Mercado';
  state.budgets.find(item=>item.categoryId===parent.id).subcategoryId='market';
  const result=planDeletion(state,{collection:'moneySubcategories',id:'market',parentId:parent.id});
  const updated=result.state.movements.find(item=>item.id===movement.id);
  assert.equal(updated.categoryId,parent.id);assert.equal(updated.cents,movement.cents);assert.equal('subcategoryId'in updated,false);validateBackupState(result.state);
});
test('rutina elimina sesiones vinculadas explícitamente, ejercicio propio conserva snapshots manuales',()=>{
  const state=base();const session=state.sessions[0];const routine=state.routines.find(item=>item.id===session.routineId);
  state.customExercises.push({id:'custom',name:'Ejercicio propio',muscle:'Piernas',pattern:'squat'});
  routine.exercises.push({exerciseId:'custom',name:'Ejercicio propio',sets:2});session.exercises.push({exerciseId:'custom',name:'Ejercicio propio',sets:[{kg:20,reps:10}]});
  const exercise=planDeletion(state,{collection:'customExercises',id:'custom'});
  assert.equal(exercise.counts.references,2);assert.equal(exercise.state.sessions[0].exercises.at(-1).name,'Ejercicio propio');
  assert.equal('exerciseId'in exercise.state.sessions[0].exercises.at(-1),false);validateBackupState(exercise.state);
  const deleted=planDeletion(state,{collection:'routines',id:routine.id});
  assert.equal(deleted.counts.sessions,1);assert.ok(!deleted.state.sessions.some(item=>item.routineId===routine.id));validateBackupState(deleted.state);
});
test('otros módulos permiten borrar un registro y mantienen el respaldo completo válido',()=>{
  for(const collection of ['movements','budgets','moneyTransfers','balanceAdjustments','notes','sessions','meals','mealTemplates','habits','reminders','calendarEvents']){
    const state=base();
    if(collection==='moneyTransfers')continue;
    if(collection==='balanceAdjustments')state.balanceAdjustments.push({id:'adjust',accountId:state.accounts[0].id,date:day,deltaCents:100,memo:''});
    const before=structuredClone(state);const id=state[collection][0].id;
    const result=planDeletion(state,{collection,id});assert.ok(!result.state[collection].some(item=>item.id===id));assert.deepEqual(state,before);validateBackupState(result.state);
  }
});
test('cancelar o fallar al guardar no muta registros; éxito persiste antes de navegar',async()=>{
  const state=base();const before=structuredClone(state);const actions=new Map();const routes=new Map();const calls=[];
  const app={state,t:es=>es,esc:String,icon:()=>'',nav:()=>'',action:(name,fn)=>actions.set(name,fn),register:(name,fn)=>routes.set(name,fn),page:value=>value.body,toast:()=>{},go:(...args)=>calls.push(args),commitState:async()=>false};
  registerRecordActions(app);const input={collection:'medication',id:state.medication[0].id};
  app.confirmDeletion=async()=>false;assert.equal(await app.deleteRecord(input),false);assert.deepEqual(app.state,before);
  app.confirmDeletion=({onConfirm})=>onConfirm();assert.equal(await app.deleteRecord(input),false);assert.deepEqual(app.state,before);assert.equal(calls.length,0);
  app.commitState=async next=>{app.state=next;return true;};
  assert.equal(await app.deleteRecord(input),true);assert.equal(app.state.medication.length,0);assert.equal(calls[0][0],'manage-records');
  assert.match(routes.get('manage-records')({module:'money'}),/Cuentas/);
});
