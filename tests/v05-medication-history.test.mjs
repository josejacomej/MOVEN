import test from 'node:test';
import assert from 'node:assert/strict';
import {emptyState,validateState} from '../src/runtime.js';
import {createMedicationTiming,medicationOccurrencesForDay} from '../src/medication-schedule.js';
import {medicationDosesForDay,previousPendingMedicationDoses,changeMedicationDoseStatus,applyMedicationSchedule,validateMedicationActualTime} from '../src/medication-history.js';
import {registerPlanning} from '../src/planning.js';
import {exportMarkdown,parseBackup,prepareImport} from '../src/data-transfer.js';

const today='2026-12-08',day='2026-12-07';
function state(frequency='wake-sleep',timing={wakeTime:'09:00',sleepTime:'23:00'}){
  const result=validateState(emptyState());
  result.medication=[{id:'cream',schedules:[{start:day,name:'Crema facial',dose:'Aplicación habitual',medicationType:'cream',...createMedicationTiming(frequency,timing)}]}];
  return result;
}
function harness(initial=state(),commit){
  const routes=new Map(),actions=new Map(),forms=new Map(),navigation=[],messages=[];
  const app={state:initial,today,now:`${today}T03:30`,locale:'es-EC',t:es=>es,esc:value=>String(value??''),icon:()=>'',nav:(route,params={})=>`data-route="${route}" data-params='${JSON.stringify(params)}'`,date:value=>value,heading:title=>title,page:({body})=>body,empty:(_,title)=>title,id:()=> 'new-med',back(){},render(){},toast:message=>messages.push(message),register:(name,fn)=>routes.set(name,fn),form:(name,fn)=>forms.set(name,fn),action:(name,fn)=>actions.set(name,fn),go:(...args)=>navigation.push(args)};
  app.commitState=async(next,message)=>{const saved=commit?await commit(next):true;if(saved){app.state=validateState(next);messages.push(message);}return saved;};
  registerPlanning(app);
  const submit=values=>{const data=new FormData();for(const[key,value]of Object.entries({id:'cream',day,time:'23:00',status:'taken',actualTime:`${today}T03:00`,...values}))if(value!==false)data.set(key,value);return forms.get('medication-dose-save')(data);};
  return{app,routes,actions,forms,navigation,messages,submit};
}

test('antes de dormir del lunes se registra el martes sin mover la jornada ni duplicar las tomas',async()=>{
  const h=harness(),initial=structuredClone(h.app.state);
  assert.match(h.routes.get('medication-dose-edit')({id:'cream',day,time:'23:00'}),/2026-12-07 · Al dormir/);
  assert.equal(await h.submit({approximate:'on'}),true);
  assert.deepEqual(initial.medicationLog,{});
  assert.equal(h.app.state.medicationLog[`cream|${day}|23:00`],'taken');
  const row=medicationDosesForDay(h.app.state,day).find(entry=>entry.time==='23:00');
  assert.equal(row.actualAt,new Date(`${today}T03:00:00`).toISOString());
  assert.equal(row.approximate,true);assert.equal(row.slot,'sleep');assert.equal(row.date,day);
  assert.equal(medicationDosesForDay(h.app.state,today).find(entry=>entry.time==='23:00').status,'pending');
  assert.equal(Object.keys(h.app.state.medicationLog).length,1);
  assert.match(h.routes.get('medication')({tab:'history'}),/aproximada/);
});

test('el aviso de dormir a las 03:00 tiene fecha real siguiente y clave de jornada anterior en varias zonas',()=>{
  const old=process.env.TZ;
  try{
    for(const zone of ['America/Guayaquil','Europe/Madrid','Pacific/Auckland']){
      process.env.TZ=zone;
      const schedule=state('wake-sleep',{wakeTime:'09:00',sleepTime:'03:00'}).medication[0].schedules[0];
      const sleep=medicationOccurrencesForDay(schedule,day).find(entry=>entry.slot==='sleep');
      assert.equal(sleep.at.getDate(),8);assert.equal(sleep.at.getHours(),3);assert.equal(sleep.flexible,true);
      const rows=medicationDosesForDay({medication:[{id:'cream',schedules:[schedule]}],medicationLog:{}},day);
      assert.equal(rows.find(entry=>entry.slot==='sleep').date,day);
      assert.deepEqual(rows.map(entry=>entry.time),['09:00','03:00']);
      assert.deepEqual(medicationOccurrencesForDay(schedule,day).map(entry=>entry.time),['09:00','03:00']);
    }
  }finally{if(old===undefined)delete process.env.TZ;else process.env.TZ=old;}
});

test('los pendientes anteriores siguen visibles, se paginan y desaparecen solo al registrar u omitir',()=>{
  let current=state('daily',{time:'09:00'});
  const end='2026-12-12';
  const all=previousPendingMedicationDoses(current,end,{limit:20});
  assert.deepEqual(all.map(entry=>entry.date),['2026-12-11','2026-12-10','2026-12-09','2026-12-08','2026-12-07']);
  assert.deepEqual(previousPendingMedicationDoses(current,end,{limit:2,offset:2}),all.slice(2,4));
  current=changeMedicationDoseStatus(current,{id:'cream',day:'2026-12-09',time:'09:00',status:'omitted'});
  assert.equal(previousPendingMedicationDoses(current,end,{limit:20}).some(entry=>entry.date==='2026-12-09'),false);
  assert.equal(previousPendingMedicationDoses(current,end,{limit:20}).some(entry=>entry.date==='2026-12-07'),true);
  assert.equal(medicationDosesForDay(current,'2026-12-09')[0].status,'omitted');
});

test('corregir una toma mantiene su identidad y permite omitir o volver a pendiente sin duplicados',async()=>{
  const h=harness();await h.submit({});
  await h.submit({actualTime:`${today}T02:45`,approximate:'on'});
  assert.equal(Object.keys(h.app.state.medicationLog).length,1);
  assert.equal(h.app.state.medication[0].doseSnapshots[`${day}|23:00`].actualAt,new Date(`${today}T02:45:00`).toISOString());
  await h.submit({status:'omitted'});
  assert.equal(h.app.state.medication[0].doseSnapshots[`${day}|23:00`].actualAt,undefined);
  await h.submit({status:'pending'});
  assert.equal(h.app.state.medicationLog[`cream|${day}|23:00`],undefined);
  assert.equal(h.app.state.medication[0].doseSnapshots[`${day}|23:00`],undefined);
  assert.equal(previousPendingMedicationDoses(h.app.state,today).find(entry=>entry.time==='23:00').status,'pending');
});

test('corregir una instantánea de un horario reemplazado conserva su descripción original',()=>{
  let current=state('daily',{time:'09:00'});
  current=changeMedicationDoseStatus(current,{id:'cream',day,time:'09:00',status:'taken',actualAt:new Date(`${day}T09:10:00`).toISOString()});
  current=applyMedicationSchedule(current,{id:'cream',today:day,originalStart:day,schedule:{start:day,name:'Horario cambiado',dose:'Otra indicación',medicationType:'pill',...createMedicationTiming('daily',{time:'10:00'})}});
  current=changeMedicationDoseStatus(current,{id:'cream',day,time:'09:00',status:'omitted'});
  const rows=medicationDosesForDay(current,day);
  assert.equal(rows.find(entry=>entry.time==='09:00').name,'Crema facial');
  assert.equal(rows.find(entry=>entry.time==='09:00').status,'omitted');
  assert.equal(rows.find(entry=>entry.time==='10:00').status,'pending');
});

test('editar el horario actual no cambia ni oculta los pendientes de jornadas anteriores',()=>{
  const current=state('daily',{time:'09:00'});
  const changed=applyMedicationSchedule(current,{id:'cream',today,originalStart:day,schedule:{start:today,name:'Nuevo nombre',dose:'',medicationType:'cream',...createMedicationTiming('daily',{time:'10:00'})}});
  const old=previousPendingMedicationDoses(changed,today);
  assert.equal(old[0].time,'09:00');assert.equal(old[0].name,'Crema facial');
  assert.equal(medicationDosesForDay(changed,today)[0].time,'10:00');
});

test('una fecha real futura o inválida no guarda nada; corregir no cambia el intervalo fijo',async()=>{
  const h=harness(),before=structuredClone(h.app.state);
  assert.equal(await h.submit({actualTime:`${today}T04:00`}),false);
  assert.equal(await h.submit({actualTime:'2026-02-31T10:00'}),false);
  assert.deepEqual(h.app.state,before);assert.equal(h.navigation.length,0);
  const fixed=state('every10h',{anchorTime:'09:00'}),schedule=fixed.medication[0].schedules[0];
  const expected=medicationOccurrencesForDay(schedule,today).map(entry=>entry.at.toISOString());
  const entry=medicationDosesForDay(fixed,day)[0];
  const changed=changeMedicationDoseStatus(fixed,{id:'cream',day,time:entry.time,status:'taken',actualAt:new Date(`${today}T03:00:00`).toISOString()});
  assert.deepEqual(medicationOccurrencesForDay(changed.medication[0].schedules[0],today).map(entry=>entry.at.toISOString()),expected);
});

test('el editor rechaza horas inexistentes por cambio de horario y acepta horas pasadas válidas',()=>{
  const old=process.env.TZ;process.env.TZ='America/New_York';
  try{
    assert.equal(validateMedicationActualTime('2026-03-08T02:30',new Date('2026-03-09T12:00:00Z')),null);
    assert.equal(validateMedicationActualTime('2026-03-08T03:30',new Date('2026-03-09T12:00:00Z')),'2026-03-08T07:30:00.000Z');
    assert.equal(validateMedicationActualTime('2026-11-01T01:30',new Date('2026-11-02T12:00:00Z'),'2026-11-01T06:30:00.000Z'),'2026-11-01T06:30:00.000Z');
  }finally{if(old===undefined)delete process.env.TZ;else process.env.TZ=old;}
});

test('el historial permite elegir una jornada pasada y las correcciones se conservan en Markdown',async()=>{
  const h=harness();
  assert.match(h.routes.get('medication')({tab:'history'}),/Añadir una toma olvidada/);
  assert.match(h.routes.get('medication-dose-pick')({id:'cream',day}),/23:00/);
  assert.doesNotThrow(()=>h.routes.get('medication-dose-pick')({id:'cream',day:'2026-99-99'}));
  await h.submit({approximate:'on'});
  const exported=exportMarkdown(h.app.state);
  assert.deepEqual(parseBackup(exported).state,h.app.state);
  const imported=validateState(prepareImport(exported,emptyState(),'replace').state);
  assert.deepEqual(medicationDosesForDay(imported,day),medicationDosesForDay(h.app.state,day));
  const legacy=state();legacy.medicationLog[`cream|${day}|23:00`]='taken';
  assert.equal(medicationDosesForDay(parseBackup(exportMarkdown(legacy)).state,day).find(entry=>entry.time==='23:00').actualAt,undefined);
});

test('fallo de guardado o doble envío conserva los datos y no anuncia éxito',async()=>{
  let resolve,calls=0;
  const h=harness(state(),async()=>{calls++;return new Promise(done=>resolve=done);});
  const before=structuredClone(h.app.state);
  const first=h.submit({});assert.equal(await h.submit({}),false);assert.equal(calls,1);
  resolve(false);assert.equal(await first,false);assert.deepEqual(h.app.state,before);assert.equal(h.navigation.length,0);assert.equal(h.messages.length,0);
});
