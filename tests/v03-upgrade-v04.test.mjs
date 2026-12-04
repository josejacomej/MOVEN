import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { BackupError, parseBackup, prepareImport, exportMarkdown, exportJSON } from '../src/data-transfer.js';
import { emptyState, validateState } from '../src/runtime.js';
import { accountBalance, balancesByCurrency, financeSnapshot, missingCreditDetails } from '../src/finance-ledger.js';
import { medicationDoseList } from '../src/planning.js';
import { habitStatus } from '../src/habit-progress.js';

// This immutable fixture was produced by the *original v0.3 exporter*, not by
// v0.4's export code. See its provenance comment. It contains only fictional data.
const source=readFileSync(new URL('./fixtures/moven-v0.3.0-complete.md',import.meta.url),'utf8');
const at='2026-12-04T12:00:00.000Z';
const upgraded=()=>validateState(prepareImport(source,emptyState(),'replace').state);
const clone=value=>structuredClone(value);
const ids=state=>Object.fromEntries(Object.entries(state).filter(([,v])=>Array.isArray(v)).map(([key,records])=>[key,records.map(record=>record.id)]));

test('fixture is frozen original-v0.3 Markdown with documented provenance and no v0.4 metadata',()=>{
  assert.equal(createHash('sha256').update(source).digest('hex'),'2ef6bdc8c97f802769d7acb6acdf31af447ccda2c2e8bce7d920dc152f36af73');
  assert.match(source,/original MOVEN v0\.3\.0 exportMarkdown/);
  assert.match(source,/Exporter SHA-256: 85c43f71fe45800de938a42ae85cedabb0c002c3cc0ca2154736b43bd93dd7df/);
  assert.match(source,/All records are fabricated test data/);
  const old=parseBackup(source);
  assert.equal(old.schemaVersion,2);
  assert.equal(old.exportedAt,'2026-12-03T12:00:00.000Z');
  for(const key of ['creditLimitCents','statementDay','paymentDay'])assert.equal(Object.hasOwn(old.state.accounts[1],key),false);
  for(const key of ['palette','tourCompleted'])assert.equal(Object.hasOwn(old.state.settings,key),false);
  assert.equal(Object.hasOwn(old.state.medication[0].schedules[0],'frequency'),false);
  assert.equal(Object.hasOwn(old.state.settings.notifications,'captureMode'),false);
  for(const key of ['movements','budgets','notes','routines','sessions','meals','mealTemplates','reminders','habits','medication','calendarEvents','accounts','moneyCategories','balanceAdjustments','moneyTransfers','customExercises'])assert.ok(old.state[key].length>0,key);
});

test('replace then runtime migration preserves IDs, monetary cents, references and every module history',()=>{
  const old=parseBackup(source).state;
  const current=emptyState();
  current.notes.push({id:'temporary-note',title:'Temporary',content:'Will be replaced',tags:[],updatedAt:at});
  const originalCurrent=clone(current);
  const prepared=prepareImport(source,current,'replace');
  assert.deepEqual(current,originalCurrent);
  const state=validateState(prepared.state);
  assert.deepEqual(ids(state),ids(old));
  for(const key of ['movements','budgets','notes','routines','sessions','meals','mealTemplates','reminders','calendarEvents','moneyCategories','balanceAdjustments','moneyTransfers','customExercises','nutritionProfile','medicationLog'])assert.deepEqual(state[key],old[key],key);
  assert.equal(accountBalance(state,'v3-bank'),118625);
  assert.equal(accountBalance(state,'v3-card'),-26134);
  assert.equal(accountBalance(state,'v3-cash'),6000);
  assert.equal(accountBalance(state,'v3-euro'),1900);
  assert.deepEqual(balancesByCurrency(state),{USD:98491,EUR:1900});
  const snapshot=financeSnapshot(state,'2026-12-04');
  assert.equal(snapshot.cashCents,124625);
  assert.equal(snapshot.assetsCents,124625);
  assert.equal(snapshot.creditDebtCents,26134);
  assert.equal(snapshot.netCents,98491);
  const card=state.accounts.find(record=>record.id==='v3-card');
  assert.equal(missingCreditDetails(card),true);
  assert.deepEqual([card.creditLimitCents,card.statementDay,card.paymentDay],[null,null,null]);
  assert.equal(card.openingBalanceCents,-30000);
  assert.deepEqual(habitStatus(state.habits[0],'2026-12-02'),{value:1,target:2,unit:'L',percent:50,completed:false,step:0.25});
  assert.equal(habitStatus(state.habits[1],'2026-11-30').completed,true);
  const once=clone(state);
  assert.deepEqual(validateState(state),once);
});

test('legacy settings remain selected while only new theme, tour and notification options receive defaults',()=>{
  const old=parseBackup(source).state.settings;
  const settings=upgraded().settings;
  for(const[key,value]of Object.entries(old)){
    if(key==='notifications')for(const[name,entry]of Object.entries(value))assert.equal(settings.notifications[name],entry,name);
    else assert.deepEqual(settings[key],value,key);
  }
  assert.equal(settings.theme,'dark');
  assert.equal(settings.language,'en');
  assert.equal(settings.monthStartsOn,15);
  assert.equal(settings.palette,'teal');
  assert.equal(settings.tourCompleted,false);
  assert.equal(settings.notifications.captureMode,'daily');
  assert.equal(settings.notifications.captureEveryHours,2);
  assert.equal(settings.notifications.captureStart,'08:00');
  assert.equal(settings.notifications.captureEnd,'22:00');
  assert.equal(settings.notifications.exactEnabled,false);
  assert.equal(settings.notifications.captureTime,'20:30');
});

test('legacy explicit medication times migrate to custom mode and preserve effective schedules and dose statuses',()=>{
  const state=upgraded();
  const old=parseBackup(source).state;
  for(const[index,schedule]of state.medication[0].schedules.entries()){
    assert.equal(schedule.frequency,'custom');
    assert.deepEqual(schedule.timing,{});
    assert.deepEqual(schedule.times,old.medication[0].schedules[index].times);
    for(const[key,value]of Object.entries(old.medication[0].schedules[index]))assert.deepEqual(schedule[key],value,key);
  }
  assert.deepEqual(medicationDoseList(state,'2026-11-30').map(dose=>[dose.time,dose.status]),[['08:00','taken']]);
  assert.deepEqual(medicationDoseList(state,'2026-12-01').map(dose=>[dose.time,dose.status]),[['09:00','taken'],['21:00','omitted']]);
  assert.deepEqual(medicationDoseList(state,'2026-12-02').map(dose=>[dose.time,dose.status]),[['09:00','pending'],['21:00','pending']]);
  assert.deepEqual(state.medicationLog,old.medicationLog);
});

test('completing an imported card and merging the old backup preserves new details, settings and records without duplication',()=>{
  const state=upgraded();
  const card=state.accounts.find(record=>record.id==='v3-card');
  Object.assign(card,{name:'Tarjeta completada',creditLimitCents:200000,statementDay:25,paymentDay:10});
  state.settings.palette='violet';state.settings.tourCompleted=true;
  Object.assign(state.settings.notifications,{captureMode:'interval',captureEveryHours:3,captureStart:'09:00',captureEnd:'21:00'});
  state.notes.push({id:'v4-new-note',title:'Nueva nota v4',content:'Conservar',tags:['Nueva'],updatedAt:at});
  state.medicationLog['v3-med|2026-12-02|09:00']='taken';
  const before=clone(state);
  let next=state;
  for(let repeat=0;repeat<2;repeat++){
    const prepared=prepareImport(source,next,'merge');
    assert.equal(prepared.preview.collections.accounts.added,0);
    assert.ok(prepared.preview.conflicts.some(conflict=>conflict.collection==='accounts'&&conflict.id==='v3-card'&&conflict.resolution==='keep-current'));
    next=validateState(prepared.state);
    assert.deepEqual(next,before);
    for(const records of Object.values(next).filter(Array.isArray))assert.equal(records.length,new Set(records.map(record=>record.id)).size);
    assert.equal(missingCreditDetails(next.accounts.find(record=>record.id==='v3-card')),false);
    assert.equal(accountBalance(next,'v3-card'),-26134);
  }
  assert.deepEqual(state,before);
});

test('a migrated v0.3 backup can be exported from v0.4 and restored again losslessly in JSON and Markdown',()=>{
  const state=upgraded();
  Object.assign(state.accounts[1],{creditLimitCents:150000,statementDay:31,paymentDay:8});
  state.settings.palette='ocean';state.settings.tourCompleted=true;
  const before=clone(state);
  for(const output of [exportJSON(state,{exportedAt:at}),exportMarkdown(state,{exportedAt:at,language:'es'}),exportMarkdown(state,{exportedAt:at,language:'en'})]){
    assert.deepEqual(parseBackup(output).state,state);
    assert.deepEqual(validateState(prepareImport(output,emptyState(),'replace').state),state);
  }
  assert.deepEqual(state,before);
});

test('invalid backup data or a missing restoration block is rejected before changing current data',()=>{
  const state=upgraded();
  const before=clone(state);
  for(const mutate of [backup=>{backup.state.accounts[1].creditLimitCents=-1;},backup=>{backup.state.accounts[1].paymentDay=32;},backup=>{backup.state.movements[0].accountId='missing';},backup=>{backup.state.medicationLog['v3-med|2026-12-01|03:00']='taken';},backup=>{backup.state.accounts.push(clone(backup.state.accounts[0]));}]){
    const bad=parseBackup(source);mutate(bad);const untouchedBad=clone(bad);
    for(const mode of ['merge','replace'])assert.throws(()=>prepareImport(JSON.stringify(bad),state,mode),BackupError);
    assert.deepEqual(state,before);assert.deepEqual(bad,untouchedBad);
  }
  assert.throws(()=>prepareImport('# Mis notas\nSin bloque de respaldo MOVEN.',state,'replace'),BackupError);
  assert.throws(()=>prepareImport(source.slice(0,source.lastIndexOf('<!-- moven-backup:2 -->')),state,'replace'),BackupError);
  assert.deepEqual(state,before);
});
