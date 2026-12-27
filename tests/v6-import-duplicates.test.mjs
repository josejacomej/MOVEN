import test from 'node:test';
import assert from 'node:assert/strict';
import { emptyState } from '../src/runtime.js';
import { parseRecordFile,prepareRecordImport } from '../src/record-import.js';
const now=new Date('2026-12-26T12:00:00Z');
function setup(){const s=emptyState();s.accounts.push({id:'cash',name:'Efectivo',type:'cash',currency:'USD',openingBalanceCents:0,archived:false});s.moneyCategories.push({id:'food',name:'Comida',type:'expense',archived:false,subcategories:[]});return s;}
const header='referencia,fecha,cuenta,tipo,importe,moneda,categoria,descripcion';
const file=(n=10)=>header+'\n'+Array.from({length:n},(_,i)=>`t${i+1},2026-12-20,cash,gasto,${i+1}.00,USD,food,Compra ${i+1}`).join('\n');
test('diez filas: cinco posibles repetidas esperan revisión y cinco nuevas se añaden sin reescribir las primeras',()=>{
  const initial=prepareRecordImport(parseRecordFile(file(5),{module:'money',source:'anterior'}),setup(),{now}).nextState;
  const snapshot=structuredClone(initial);
  const parsed=parseRecordFile(file(),{module:'money',source:'otro-extracto'});
  const pending=prepareRecordImport(parsed,initial,{now});assert.equal(pending.canCommit,false);assert.equal(pending.duplicates.length,5);
  const decisions=Object.fromEntries([2,3,4,5,6].map(line=>[line,'skip']));
  const reviewed=prepareRecordImport(parsed,initial,{now,decisions});
  assert.equal(reviewed.canCommit,true);assert.equal(reviewed.counts.imported,5);assert.equal(reviewed.counts.skipped,5);
  assert.equal(reviewed.nextState.movements.length,10);
  assert.deepEqual(reviewed.nextState.movements.slice(0,5),snapshot.movements);assert.deepEqual(initial,snapshot);
});
test('una coincidencia puede confirmarse como movimiento distinto sin sustituir el anterior',()=>{
  const p=parseRecordFile(file(1),{module:'money',source:'primero'});
  const first=prepareRecordImport(p,setup(),{now}).nextState;
  const next=prepareRecordImport(parseRecordFile(file(1),{module:'money',source:'segundo'}),first,{now,decisions:{2:'add'}});
  assert.equal(next.canCommit,true);assert.equal(next.nextState.movements.length,2);assert.deepEqual(next.nextState.movements[0],first.movements[0]);
});
test('ni una opción de sobrescritura permite cambiar un hábito ya registrado desde un archivo',()=>{
  const s=setup();s.habits.push({id:'water',title:'Agua',target:2,unit:'L',step:1,history:[],logs:{'2026-12-20':{value:1,target:2,unit:'L'}}});
  const p=parseRecordFile('referencia,fecha,habito,valor,objetivo,unidad\nh1,2026-12-20,water,2,2,L',{module:'habits'});
  const out=prepareRecordImport(p,s,{now,overwriteExisting:true,decisions:{2:'add'}});
  assert.equal(out.canCommit,false);assert.deepEqual(s.habits[0].logs['2026-12-20'],{value:1,target:2,unit:'L'});
});
test('reimportar referencias conocidas pide revisión; confirmar omisión no resucita ni altera registros',()=>{
  const parsed=parseRecordFile(file(),{module:'money',source:'mismo'});
  const first=prepareRecordImport(parseRecordFile(file(5),{module:'money',source:'mismo'}),setup(),{now}).nextState;
  const pending=prepareRecordImport(parsed,first,{now});assert.equal(pending.canCommit,false);
  const out=prepareRecordImport(parsed,first,{now,decisions:Object.fromEntries([2,3,4,5,6].map(l=>[l,'skip']))});
  assert.equal(out.canCommit,true);assert.equal(out.nextState.movements.length,10);
});
test('Markdown aplica la misma revisión de cinco coincidencias y conserva las notas y demás datos',()=>{
  const s=setup();s.notes.push({id:'note',title:'No tocar',content:'Mi contenido',tags:['personal'],updatedAt:'2020-01-01T00:00:00Z'});
  const first=prepareRecordImport(parseRecordFile(file(5),{module:'money',source:'anterior'}),s,{now}).nextState;
  const markdown='<!-- moven-import:1 module=money -->\n| '+file().split('\n')[0].split(',').join(' | ')+' |\n|'+header.split(',').map(()=>'---').join('|')+'|\n'+file().split('\n').slice(1).map(line=>'| '+line.split(',').join(' | ')+' |').join('\n');
  const parsed=parseRecordFile(markdown,{module:'money',source:'markdown'});
  assert.equal(prepareRecordImport(parsed,first,{now}).canCommit,false);
  const out=prepareRecordImport(parsed,first,{now,decisions:Object.fromEntries([2,3,4,5,6].map((_,i)=>[i+4,'skip']))});
  assert.equal(out.canCommit,true);assert.equal(out.nextState.movements.length,10);assert.deepEqual(out.nextState.movements.slice(0,5),first.movements);assert.deepEqual(out.nextState.notes,s.notes);
});
