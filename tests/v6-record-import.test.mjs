import test from 'node:test';
import assert from 'node:assert/strict';
import { emptyState } from '../src/runtime.js';
import { exportMarkdown, parseBackup } from '../src/data-transfer.js';
import { parseRecordFile, prepareRecordImport, recordImportTemplate, RecordImportError } from '../src/record-import.js';

const now = new Date('2026-12-26T12:00:00Z');
function state() {
  const s = emptyState();
  s.accounts.push({id:'cash',name:'Efectivo',currency:'USD',openingBalanceCents:0,type:'cash',archived:false}, {id:'bank',name:'Banco',currency:'USD',openingBalanceCents:0,type:'bank',archived:false});
  s.moneyCategories.push({id:'food',name:'Comida',type:'expense',archived:false,subcategories:[]}, {id:'other',name:'Otros',type:'income',archived:false,subcategories:[]});
  s.routines.push({id:'upper',title:'Upper',date:'',time:'',exercises:[{name:'Mi press',sets:2}]});
  s.habits.push({id:'water',title:'Agua',target:2,unit:'L',step:0.5,history:[],logs:{}});
  s.medication.push({id:'pill',schedules:[{name:'Pastilla',dose:'1 unidad',start:'2026-12-01',times:['09:00','23:00'],medicationType:'pill'}]});
  return s;
}
const prepare = (module,text,s=state(),options={}) => prepareRecordImport(parseRecordFile(text,{module,source:'prueba'}),s,{now,...options});
const csv = 'referencia,fecha,cuenta,tipo,importe,moneda,categoria,descripcion\nx1,2026-12-20,cash,gasto,3.50,USD,food,Almuerzo';

test('CSV quoted multiline, BOM, CRLF and semicolon decimal mapping produce exact cents without mutating source',()=>{
  const s=state(), before=structuredClone(s);
  const p=prepare('money','\uFEFFref;Día;Cuenta;Clase;Valor;Divisa;Categoría;Detalle\r\nx1;20/12/2026;cash;gasto;"3,50";USD;food;"Almuerzo; rico\r\ncon jugo"',s,{dateFormat:'DMY',decimalSeparator:',',mapping:{referencia:'ref',fecha:'Día',cuenta:'Cuenta',tipo:'Clase',importe:'Valor',moneda:'Divisa',categoria:'Categoría',descripcion:'Detalle'}});
  assert.equal(p.canCommit,true); assert.equal(p.nextState.movements[0].cents,350);
  assert.equal(p.nextState.movements[0].memo,'Almuerzo; rico\r\ncon jugo'); assert.deepEqual(s,before);
});
test('malformed CSV, duplicate headers, oversized input and backups are rejected at the trust boundary',()=>{
  for(const text of ['fecha,fecha\n1,2','fecha,tipo\n"bad','fecha,tipo\n2026-12-20,"ok"x','<!-- moven-backup:1 -->\n```json\n{}\n```']) assert.throws(()=>parseRecordFile(text,{module:'money'}),RecordImportError);
  assert.throws(()=>parseRecordFile('x'.repeat(10*1024*1024+1),{module:'notes'}),RecordImportError);
});
test('Markdown structured table and CSV build the same financial candidates',()=>{
  const md='<!-- moven-import:1 module=money type=movements -->\n\n| referencia | fecha | cuenta | tipo | importe | moneda | categoria | descripcion |\n|---|---|---|---|---|---|---|---|\n| x1 | 2026-12-20 | cash | gasto | 3.50 | USD | food | Almuerzo |';
  const a=prepare('money',csv),b=prepare('money',md);
  assert.equal(a.canCommit,true);assert.equal(b.canCommit,true);
  assert.deepEqual(a.nextState.movements.map(({id,...r})=>r),b.nextState.movements.map(({id,...r})=>r));
});
test('bad dates, ambiguous amounts, mismatched currency and missing related accounts report rows without any write',()=>{
  for(const wrong of [csv.replace('2026-12-20','2026-02-30'),csv.replace('3.50','-3.50'),csv.replace('USD','EUR'),csv.replace(',cash,',',missing,')]) {
    const s=state(),p=prepare('money',wrong,s);assert.equal(p.canCommit,false);assert.equal(p.nextState,null);assert.equal(p.errors[0].line,2);assert.equal(s.movements.length,0);
  }
});
test('initial balance and previous adjustments require explicit reconciliation acknowledgement',()=>{
  const s=state();s.accounts[0].openingBalanceCents=50000;
  const p=prepare('money',csv,s);assert.equal(p.canCommit,false);assert.ok(p.warnings.some(w=>w.code==='balance-impact'));
  const yes=prepare('money',csv,s,{allowBalanceImpact:true});assert.equal(yes.canCommit,true);assert.deepEqual(yes.balanceEffects[0],{accountId:'cash',beforeCents:50000,afterCents:49650,currency:'USD'});
});
test('origin references survive Markdown backup and reimport does not duplicate records',()=>{
  const first=prepare('money',csv);const restored=parseBackup(exportMarkdown(first.nextState)).state;
  const second=prepare('money',csv,restored,{decisions:{2:'skip'}});assert.equal(second.counts.imported,0);assert.equal(second.counts.skipped,1);assert.equal(second.nextState?.movements.length??restored.movements.length,1);
});
test('changed data under an existing origin reference is an explicit conflict',()=>{
  const first=prepare('money',csv);const second=prepare('money',csv.replace('3.50','4.50'),first.nextState);
  assert.equal(second.canCommit,false);assert.ok(second.errors.length);
});
test('same date and amount is only a possible duplicate and can be explicitly retained',()=>{
  const first=prepare('money',csv);const input=csv.replace('x1,','x2,');
  const p=prepare('money',input,first.nextState);assert.equal(p.canCommit,false);assert.equal(p.counts.possibleDuplicates,1);
  const allowed=prepare('money',input,first.nextState,{allowPossibleDuplicates:true});assert.equal(allowed.canCommit,true);assert.equal(allowed.nextState.movements.length,2);
});
test('skipping invalid rows is explicit and only selected valid rows are committed',()=>{
  const text=csv+'\nx2,wrong,cash,gasto,4.50,USD,food,Otro';
  assert.equal(prepare('money',text).canCommit,false);
  const p=prepare('money',text,state(),{skipInvalid:true});assert.equal(p.canCommit,true);assert.equal(p.nextState.movements.length,1);assert.equal(p.counts.errors,1);
});
test('transfers preserve both accounts and adjustments never create expenses',()=>{
  const header='referencia,fecha,cuenta,tipo,importe,cuenta_destino,importe_destino,descripcion';
  const p=prepare('money',header+'\nt1,2026-12-20,cash,transferencia,10.00,bank,10.00,Paso\na1,2026-12-21,cash,ajuste,-2.00,,,Diferencia');
  assert.equal(p.canCommit,true);assert.equal(p.nextState.moneyTransfers.length,1);assert.equal(p.nextState.balanceAdjustments[0].deltaCents,-200);assert.equal(p.nextState.movements.length,0);
});
test('grouped gym sessions contain actual historical series and never fill unknown weights',()=>{
  const h='referencia,fecha,rutina,ejercicio,serie,kg,repeticiones';
  const p=prepare('gym',h+'\ns1,2026-12-20,upper,Mi press,1,20,10\ns1,2026-12-20,upper,Mi press,2,22.5,8');
  assert.equal(p.canCommit,true);assert.equal(p.nextState.sessions.length,1);assert.equal(p.nextState.sessions[0].exercises[0].sets[1].kg,22.5);
  assert.equal(prepare('gym',h+'\ns1,2026-12-20,upper,Mi press,1,,10').canCommit,false);
});
test('meal groups preserve consumed state and unknown nutrients',()=>{
  const p=prepare('nutrition','referencia,fecha,hora,titulo,estado,alimento,porcion\nm1,2026-12-20,13:00,Almuerzo,consumida,Arroz,1 taza\nm1,2026-12-20,13:00,Almuerzo,consumida,Pollo,100 g');
  assert.equal(p.canCommit,true);assert.equal(p.nextState.meals[0].foods.length,2);assert.deepEqual(p.nextState.meals[0].nutrients,{});assert.equal(p.nextState.meals[0].consumed,true);
});
test('historical habit totals preserve the declared old goal and never add daily totals',()=>{
  const input='referencia,fecha,habito,valor,objetivo,unidad\nh1,2026-12-20,water,1,3,L';
  const p=prepare('habits',input);assert.equal(p.canCommit,true);assert.deepEqual(p.nextState.habits[0].logs['2026-12-20'],{value:1,target:3,unit:'L'});
  const other=prepare('habits',input.replace('h1,','h2,'),p.nextState);assert.equal(other.canCommit,false);
  const yes=prepare('habits',input.replace('h1,','h2,').replace(',1,3,',',2,3,'),p.nextState,{overwriteExisting:true});assert.equal(yes.canCommit,false);assert.equal(p.nextState.habits[0].logs['2026-12-20'].value,1);
});
test('medication imports keep logical day and actual time separate without changing the schedule',()=>{
  const s=state(),before=structuredClone(s.medication[0].schedules);
  const p=prepare('medication','referencia,jornada,medicacion,hora_programada,estado,hora_real,aproximada\nd1,2026-12-20,pill,23:00,tomada,2026-12-21T03:00:00-05:00,si',s);
  assert.equal(p.canCommit,true);assert.equal(p.nextState.medicationLog['pill|2026-12-20|23:00'],'taken');
  assert.equal(p.nextState.medication[0].doseSnapshots['2026-12-20|23:00'].actualAt,'2026-12-21T08:00:00.000Z');assert.equal(p.nextState.medication[0].doseSnapshots['2026-12-20|23:00'].approximate,true);assert.deepEqual(p.nextState.medication[0].schedules,before);
});
test('future actual medication times and unscheduled slots are rejected',()=>{
  const h='referencia,jornada,medicacion,hora_programada,estado,hora_real';
  assert.equal(prepare('medication',h+'\nd1,2026-12-20,pill,23:00,tomada,2027-01-01T03:00:00Z').canCommit,false);
  assert.equal(prepare('medication',h+'\nd1,2026-12-20,pill,22:00,tomada,').canCommit,false);
});
test('only explicitly completed reminders can be imported in the past',()=>{
  const h='referencia,fecha,hora,titulo,completado';
  assert.equal(prepare('reminders',h+'\nr1,2026-12-20,09:00,Leer,no').canCommit,false);
  const p=prepare('reminders',h+'\nr1,2026-12-20,09:00,Leer,si');assert.equal(p.canCommit,true);assert.equal(p.nextState.reminders[0].completed,true);assert.equal(p.nextState.reminders[0].completedAt,undefined);
});
test('historical calendar events are silent and do not duplicate linked records',()=>{
  const p=prepare('calendar','referencia,fecha,hora,titulo,importante,notas\ne1,2026-12-20,,Cumple,si,Familia');
  assert.equal(p.canCommit,true);assert.equal(p.nextState.calendarEvents[0].alerts.enabled,false);assert.equal(p.nextState.reminders.length,0);
});
test('plain Markdown imports as one note only; scripts and formulas remain literal data',()=>{
  const input='# Mis ideas\n\n<script>globalThis.ran = true</script>\n=SUM(1,2)';
  const p=prepare('notes',input);assert.equal(p.canCommit,true);assert.equal(p.nextState.notes[0].title,'Mis ideas');assert.match(p.nextState.notes[0].content,/<script>/);assert.equal(globalThis.ran,undefined);
  assert.throws(()=>parseRecordFile(input,{module:'money'}),RecordImportError);
});
test('templates roundtrip empty for every module and cannot commit an empty import',()=>{
  for(const module of ['money','gym','nutrition','habits','medication','reminders','calendar','notes']) for(const format of ['csv','markdown']) {
    const parsed=parseRecordFile(recordImportTemplate(module,format),{module});const p=prepareRecordImport(parsed,state(),{now});assert.equal(p.canCommit,false);assert.equal(p.counts.imported,0);
  }
});
