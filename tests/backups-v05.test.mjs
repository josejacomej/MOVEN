import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {emptyState,validateState} from '../src/runtime.js';
import {exportMarkdown,exportJSON,parseBackup,prepareImport,BackupError} from '../src/data-transfer.js';
import {changeMedicationDoseStatus,medicationDosesForDay} from '../src/medication-history.js';
import {normalizeEventAlerts} from '../src/calendar-alerts.js';
const original=readFileSync(new URL('./fixtures/moven-v0.4.1-history.md',import.meta.url),'utf8');
const upgraded=()=>validateState(prepareImport(original,emptyState(),'replace').state);
const current=()=>{
 let state=upgraded();
 state=changeMedicationDoseStatus(state,{id:'v4-care',day:'2026-12-05',time:'23:00',status:'taken',actualAt:'2026-12-06T08:00:00.000Z',approximate:true});
 state.calendarEvents[0].alerts={enabled:true,time:'09:00',offsets:[1440,0]};
 state.settings.notifications.calendar=true;
 return state;
};
test('un Markdown original de v4 conserva historial sin inventar una hora real ni avisos de eventos',()=>{
 const parsed=parseBackup(original).state,state=upgraded();
 assert.deepEqual(state.medication,parsed.medication);
 assert.deepEqual(state.medicationLog,parsed.medicationLog);
 const dose=medicationDosesForDay(state,'2026-12-06').find(item=>item.time==='23:00');
 assert.equal(dose.status,'taken');assert.equal(dose.actualAt,undefined);
 assert.equal(normalizeEventAlerts(state.calendarEvents[0]).enabled,false);
 assert.equal(state.settings.palette,'violet');assert.equal(state.settings.theme,'dark');
});
test('Markdown y JSON de v5 conservan jornada, fecha real, hora aproximada, alertas e ID al restaurar',()=>{
 const state=current(),before=structuredClone(state);
 for(const encode of [exportMarkdown,exportJSON]){
  const source=encode(state),restored=prepareImport(source,emptyState(),'replace').state;
  assert.deepEqual(restored,state);
  const dose=medicationDosesForDay(restored,'2026-12-05').find(item=>item.time==='23:00');
  assert.equal(dose.date,'2026-12-05');assert.equal(dose.actualAt,'2026-12-06T08:00:00.000Z');assert.equal(dose.approximate,true);
  assert.deepEqual(restored.calendarEvents[0].alerts,{enabled:true,time:'09:00',offsets:[1440,0]});
 }
 assert.deepEqual(state,before);
});
test('importar v4 combinando no sobrescribe la corrección de v5 ni sus alertas',()=>{
 const state=current();const merged=prepareImport(original,state,'merge');
 assert.deepEqual(merged.state,state);
 assert.ok(merged.preview.totals.conflicts>0);
});
test('metadatos y avisos inválidos se rechazan antes de modificar los datos',()=>{
 const state=current(),before=structuredClone(state);
 for(const change of [
  copy=>copy.medication[0].doseSnapshots['2026-12-05|23:00'].actualAt='bad-date',
  copy=>copy.medication[0].doseSnapshots['2026-12-05|23:00'].approximate='true',
  copy=>copy.medication[0].doseSnapshots['2026-12-05|23:00'].slot='midnight',
  copy=>copy.calendarEvents[0].alerts.offsets=[1440,1440],
  copy=>copy.calendarEvents[0].alerts.offsets=[-1],
  copy=>copy.calendarEvents[0].alerts.time='25:00',
  copy=>copy.settings.notifications.calendar='yes'
 ]){
  const copy=structuredClone(state);change(copy);
  const raw=JSON.stringify({format:'moven-backup',schemaVersion:2,exportedAt:'2026-12-07T12:00:00.000Z',state:copy});
  assert.throws(()=>prepareImport(raw,state,'replace'),BackupError);
  assert.deepEqual(state,before);
 }
});
