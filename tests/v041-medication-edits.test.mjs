import test from 'node:test';
import assert from 'node:assert/strict';
import { emptyState, validateState } from '../src/runtime.js';
import { registerPlanning, medicationDoseList } from '../src/planning.js';
import { createMedicationTiming, medicationOccurrencesForDay } from '../src/medication-schedule.js';
import { applyMedicationSchedule, timingForMedicationEdit } from '../src/medication-history.js';
import { exportMarkdown, parseBackup, prepareImport, BackupError } from '../src/data-transfer.js';
import { buildNotificationPlan, shouldDismissDelivered } from '../src/notification-schedule.js';
import { planDeletion } from '../src/record-deletion.js';

const today='2026-12-04';
const previous={start:'2026-12-01',name:'Nombre anterior',dose:'Texto anterior',medicationType:'pill',...createMedicationTiming('custom',{},['09:00','18:00'])};
const settings={language:'es',notifications:{enabled:true,reminders:false,medication:true,capture:false}};
function state(){const state=validateState(emptyState());state.medication=[{id:'med',schedules:[structuredClone(previous)]}];return state;}
function harness(initial=state(),commit){
  const forms=new Map(),routes=new Map(),actions=new Map(),messages=[],navigation=[];
  const app={state:initial,today,now:`${today}T12:00`,locale:'es-EC',t:es=>es,esc:value=>String(value??''),icon:()=>'',nav:(name,params)=>`data-route="${name}" data-params='${JSON.stringify(params??{})}'`,date:value=>value,heading:title=>title,page:({body})=>body,empty:(_,title)=>title,id:()=> 'new-med',back(){},render(){},toast:msg=>messages.push(msg),register:(name,fn)=>routes.set(name,fn),form:(name,fn)=>forms.set(name,fn),action:(name,fn)=>actions.set(name,fn),go:(...args)=>navigation.push(args)};
  app.commitState=async(next,message)=>{const saved=commit?await commit(next):true;if(saved){app.state=validateState(next);messages.push(message);}return saved;};
  registerPlanning(app);
  const submit=values=>{const data=new FormData();for(const[key,value]of Object.entries({id:'med',name:'Nombre nuevo',dose:'Texto nuevo',medicationType:'cream',start:today,frequency:'custom',times:['10:00','20:00'],...values}))for(const item of Array.isArray(value)?value:[value])data.append(key,item);return forms.get('planning-medication')(data);};
  return{app,forms,routes,actions,messages,navigation,submit};
}

test('editar hoy cambia horas, nombre, indicaciones y presentación en Hoy y avisos, conservando la toma anterior',async()=>{
  const initial=state();initial.medicationLog={'med|2026-12-03|09:00':'taken','med|2026-12-04|09:00':'taken'};
  const h=harness(initial);
  const before=structuredClone(initial);
  assert.match(h.routes.get('medication-edit')({id:'med'}),/min="2026-12-04"/);
  const oldPlan=buildNotificationPlan(initial,settings,new Date(`${today}T12:00:00`),{permission:'granted',horizonDays:1});
  assert.equal(await h.submit({}),true);
  assert.deepEqual(initial,before,'publishes a new state rather than mutating the current object');
  const rows=h.app.medicationDoses(today);
  assert.deepEqual(rows.map(row=>[row.time,row.name,row.status]),[['09:00','Nombre anterior','taken'],['10:00','Nombre nuevo','pending'],['20:00','Nombre nuevo','pending']]);
  assert.deepEqual(h.app.pendingMedicationDoses().map(row=>row.medicationType),['cream','cream']);
  assert.deepEqual(medicationDoseList(h.app.state,'2026-12-03').map(row=>[row.time,row.name]),[['09:00','Nombre anterior'],['18:00','Nombre anterior']]);
  const newPlan=buildNotificationPlan(h.app.state,settings,new Date(`${today}T12:00:00`),{permission:'granted',horizonDays:1});
  assert.deepEqual(newPlan.notifications.map(row=>row.extra.time),['20:00']);
  assert.equal(newPlan.notifications[0].title,'Nombre nuevo');
  assert.match(newPlan.notifications[0].body,/Texto nuevo/);
  assert.ok(newPlan.notifications.every(row=>row.id!==oldPlan.notifications[0].id));
  assert.equal(shouldDismissDelivered(oldPlan.notifications[0],h.app.state,settings),true);
  const editor=h.routes.get('medication-edit')({id:'med'});
  assert.match(editor,/value="Nombre nuevo"/);assert.match(editor,/value="20:00"/);
});

test('repetir cambios el mismo día no duplica versiones ni elimina tomas registradas u omitidas',async()=>{
  const h=harness();
  await h.actions.get('medication-status')({id:'med',day:today,time:'09:00',status:'omitted'});
  await h.submit({});
  await h.actions.get('medication-status')({id:'med',day:today,time:'10:00',status:'taken'});
  await h.submit({name:'Tercero',times:['21:00']});
  assert.deepEqual(h.app.state.medication[0].schedules.map(row=>row.start),['2026-12-01',today]);
  assert.deepEqual(h.app.medicationDoses(today).map(row=>[row.time,row.name,row.status]),[['09:00','Nombre anterior','omitted'],['10:00','Nombre nuevo','taken'],['21:00','Tercero','pending']]);
  await h.actions.get('medication-status')({id:'med',day:today,time:'09:00',status:'pending'});
  assert.equal(h.app.medicationDoses(today).some(row=>row.time==='09:00'),false);
  assert.equal(h.app.state.medicationLog[`med|${today}|10:00`],'taken');
});

test('aplicar desde una fecha futura conserva hoy; mover un cambio futuro conserva los otros cambios',async()=>{
  const h=harness();
  await h.submit({start:'2026-12-08',times:['15:00']});
  await h.submit({start:'2026-12-10',times:['16:00']});
  assert.deepEqual(h.app.medicationDoses(today).map(row=>row.time),['09:00','18:00']);
  await h.submit({start:'2026-12-09',originalStart:'2026-12-08',times:['17:00']});
  assert.deepEqual(h.app.state.medication[0].schedules.map(row=>row.start),['2026-12-01','2026-12-09','2026-12-10']);
  await h.submit({times:['19:00']});
  assert.deepEqual(h.app.medicationDoses(today).map(row=>row.time),['19:00']);
  assert.deepEqual(medicationDoseList(h.app.state,'2026-12-09').map(row=>row.time),['17:00']);
  assert.deepEqual(medicationDoseList(h.app.state,'2026-12-10').map(row=>row.time),['16:00']);
  const html=h.routes.get('medication')({});assert.match(html,/2026-12-09/);assert.match(html,/2026-12-10/);
});

test('fallo o doble envío pendiente no afirma guardado ni modifica el horario actual',async()=>{
  let resolve,calls=0;
  const h=harness(state(),async()=>{calls++;return new Promise(done=>{resolve=done;});});
  const before=structuredClone(h.app.state);
  const pending=h.submit({});
  assert.equal(await h.submit({}),false);assert.equal(calls,1);assert.deepEqual(h.app.state,before);assert.equal(h.navigation.length,0);
  resolve(false);assert.equal(await pending,false);assert.deepEqual(h.app.state,before);assert.equal(h.navigation.length,0);assert.equal(h.messages.length,0);
});

test('los intervalos nuevos se guardan desde el formulario y se vuelven a abrir con la frecuencia correcta',async()=>{
  for(const hours of [4,6,8,10,12]){
    const h=harness();await h.submit({frequency:`every${hours}h`,anchorTime:'13:00'});
    const schedule=h.app.state.medication[0].schedules.at(-1);
    assert.equal(schedule.frequency,`every${hours}h`);assert.ok(schedule.timing.anchorAt);
    const html=h.routes.get('medication-edit')({id:'med'});
    assert.match(html,new RegExp(`value="every${hours}h" selected`));
    assert.match(html,/data-medication-frequency-fields="interval"/);
    assert.deepEqual(h.app.pendingMedicationDoses().map(row=>row.time),medicationOccurrencesForDay(schedule,today).map(row=>row.time));
  }
});

test('cambiar solo el nombre o las indicaciones conserva el intervalo de diez horas en curso',()=>{
  const original={...previous,...createMedicationTiming('every10h',{anchorTime:'09:00',anchorAt:'2026-12-01T14:00:00.000Z'})};
  for(const start of [today,'2026-12-05']){
    const timing=timingForMedicationEdit(start,createMedicationTiming('every10h',{anchorTime:'09:00'}),original,today);
    const updated={...original,start,...timing,name:'Nuevo'};
    for(const day of [start,'2026-12-06','2026-12-07'])assert.deepEqual(medicationOccurrencesForDay(updated,day).map(row=>row.at.toISOString()),medicationOccurrencesForDay(original,day).map(row=>row.at.toISOString()));
  }
});

test('editar retira pendientes explícitos de horarios reemplazados y permite exportar sin perder registros reales',async()=>{
  const initial=state();initial.medicationLog={'med|2026-12-04|09:00':'pending','med|2026-12-03|18:00':'pending','med|2026-12-04|18:00':'omitted'};
  const h=harness(initial);await h.submit({times:['20:00']});
  assert.equal(h.app.state.medicationLog[`med|${today}|09:00`],undefined);
  assert.equal(h.app.state.medicationLog['med|2026-12-03|18:00'],'pending');
  assert.equal(h.app.state.medicationLog[`med|${today}|18:00`],'omitted');
  assert.deepEqual(parseBackup(exportMarkdown(h.app.state)).state,h.app.state);
});

test('metadatos adicionales de una instantánea importada nunca cambian la identidad, hora o estado de la toma',async()=>{
  const h=harness();await h.actions.get('medication-status')({id:'med',day:today,time:'09:00',status:'taken'});await h.submit({times:['20:00']});
  Object.assign(h.app.state.medication[0].doseSnapshots[`${today}|09:00`],{id:'otra',time:'22:00',status:'pending',historical:false});
  const restored=parseBackup(exportMarkdown(h.app.state)).state;
  const entry=medicationDoseList(restored,today).find(row=>row.time==='09:00');
  assert.equal(entry.id,'med');assert.equal(entry.status,'taken');assert.equal(entry.historical,true);
});

test('el Markdown recupera el historial separado y se rechazan instantáneas huérfanas sin alterar los datos',async()=>{
  const h=harness();await h.actions.get('medication-status')({id:'med',day:today,time:'09:00',status:'taken'});await h.submit({times:['20:00']});
  const source=exportMarkdown(h.app.state);
  assert.deepEqual(parseBackup(source).state,h.app.state);
  const imported=validateState(prepareImport(source,emptyState(),'replace').state);
  assert.deepEqual(medicationDoseList(imported,today),h.app.medicationDoses(today));
  const invalid=structuredClone(h.app.state);delete invalid.medicationLog[`med|${today}|09:00`];
  assert.throws(()=>exportMarkdown(invalid),error=>error instanceof BackupError);
  assert.equal(h.app.state.medicationLog[`med|${today}|09:00`],'taken');
  const removed=planDeletion(h.app.state,{collection:'medication',id:'med'});
  assert.equal(removed.state.medication.length,0);assert.equal(Object.keys(removed.state.medicationLog).length,0);
});
