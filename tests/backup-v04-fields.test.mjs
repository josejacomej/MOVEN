import test from 'node:test';
import assert from 'node:assert/strict';
import { emptyState, validateState } from '../src/runtime.js';
import { createMedicationTiming, medicationOccurrencesForDay } from '../src/medication-schedule.js';
import { BackupError, exportMarkdown, parseBackup, prepareImport } from '../src/data-transfer.js';

const raw = state => JSON.stringify({format:'moven-backup',schemaVersion:2,exportedAt:'2026-12-04T12:00:00.000Z',state});
const fixture = () => {
  const state = validateState(emptyState());
  state.accounts.push({id:'card',name:'Tarjeta ficticia',type:'credit',currency:'USD',openingBalanceCents:-12345,archived:false,creditLimitCents:100000,statementDay:31,paymentDay:5});
  return state;
};
const reject = state => assert.throws(()=>parseBackup(raw(state)),error=>error instanceof BackupError);

test('los campos opcionales de crédito se conservan, aceptan null y rechazan tipos o rangos sin cambiar los datos',()=>{
  const original=fixture();
  assert.deepEqual(parseBackup(exportMarkdown(original)).state,original);
  for(const[field,value]of [['creditLimitCents',-1],['creditLimitCents',1.5],['creditLimitCents','100'],['statementDay',0],['statementDay',32],['paymentDay',2.5],['paymentDay','5']]){
    const state=fixture(); state.accounts.at(-1)[field]=value;
    const before=structuredClone(state); reject(state); assert.deepEqual(state,before);
  }
  for(const value of [null,0]){
    const state=fixture();state.accounts.at(-1).creditLimitCents=value;
    assert.equal(parseBackup(raw(state)).state.accounts.at(-1).creditLimitCents,value);
  }
  const legacy=fixture();for(const field of ['creditLimitCents','statementDay','paymentDay'])delete legacy.accounts.at(-1)[field];
  assert.equal(prepareImport(raw(legacy),emptyState(),'replace').state.accounts.at(-1).openingBalanceCents,-12345);
});

test('el respaldo valida paleta y tutorial y conserva todos los modos de color',()=>{
  for(const palette of ['teal','ocean','violet','sunset'])for(const theme of ['light','dark','system']){
    const state=fixture();Object.assign(state.settings,{palette,theme,tourCompleted:true});
    assert.deepEqual(parseBackup(exportMarkdown(state)).state,state);
  }
  for(const[key,value]of [['palette','unknown'],['palette',null],['tourCompleted','true'],['tourCompleted',1]]){
    const state=fixture();state.settings[key]=value;reject(state);
  }
});

test('todos los tipos de horario sobreviven el respaldo y una pauta contradictoria se rechaza antes de importar',()=>{
  const definitions=[['daily',{time:'09:00'}],['custom',{},['10:00','22:00']],['every8h',{anchorTime:'09:00',anchorAt:'2026-12-04T14:00:00.000Z'}],['wake-sleep',{wakeTime:'07:00',sleepTime:'22:00'}],['after-meals',{meals:[{meal:'lunch',time:'13:00',delayMinutes:30}]}]];
  for(const[frequency,timing,times]of definitions){
    const state=fixture();
    state.medication=[{id:'med',schedules:[{name:'Prueba ficticia',dose:'',start:'2026-12-04',medicationType:'pill',...createMedicationTiming(frequency,timing,times)}]}];
    assert.deepEqual(parseBackup(exportMarkdown(state)).state,state);
    state.medication[0].schedules[0].times=['23:59'];
    if(frequency!=='custom')reject(state);
  }
});

test('el historial local de cada ocho horas se puede exportar e importar después de cambiar de zona horaria',()=>{
  const previous=process.env.TZ;
  try{
    process.env.TZ='America/Guayaquil';
    const state=fixture();
    const schedule={name:'Registro ficticio',dose:'',start:'2026-12-04',medicationType:'pill',...createMedicationTiming('every8h',{anchorTime:'09:00',anchorAt:'2026-12-04T14:00:00.000Z'})};
    state.medication=[{id:'med',schedules:[schedule]}];
    state.medicationLog={'med|2026-12-05|09:00':'taken'};
    assert.ok(medicationOccurrencesForDay(schedule,'2026-12-05').some(row=>row.time==='09:00'));
    process.env.TZ='Asia/Tokyo';
    assert.ok(medicationOccurrencesForDay(schedule,'2026-12-05').every(row=>row.time!=='09:00'));
    assert.deepEqual(parseBackup(exportMarkdown(state)).state,state);
    assert.deepEqual(prepareImport(raw(state),emptyState(),'replace').state.medicationLog,state.medicationLog);
    state.medicationLog['med|2026-12-03|09:00']='taken';reject(state);
  } finally {if(previous===undefined)delete process.env.TZ;else process.env.TZ=previous;}
});
