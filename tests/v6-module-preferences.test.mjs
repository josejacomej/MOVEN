import test from 'node:test';
import assert from 'node:assert/strict';
import {defaultSettings,normalizeSettings,MODULE_VIEW_MODULES} from '../src/preferences.js';
import {emptyState} from '../src/runtime.js';
import {exportJSON,parseBackup,validateBackupState} from '../src/data-transfer.js';
import {moduleSummary,registerModulePreferences} from '../src/module-preferences.js';

const today='2026-12-26';
const esc=(value='')=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function setup(success=true){
  const routes=new Map(),forms=new Map(),actions=new Map(),navigation=[],messages=[];
  const app={state:emptyState(),today,now:today+'T12:00',locale:'es-EC',get settings(){return this.state.settings;},t:es=>es,esc,icon:()=>'',nav:(route,params)=>`data-route="${route}" data-params="${esc(JSON.stringify(params))}"`,page:({body})=>body,
    register:(name,fn)=>routes.set(name,fn),form:(name,fn)=>forms.set(name,fn),action:(name,fn)=>actions.set(name,fn),date:d=>d,
    currency:(cents,currency)=>`${currency} ${(cents/100).toFixed(2)}`,go:(route,params)=>navigation.push({route,params}),back:()=>navigation.push({route:'back'}),toast:message=>messages.push(message),
    commitState:async(next,message)=>{if(!success)return false;app.state=next;messages.push(message);return true;},
    calendarEntries:()=>[{kind:'event'},{kind:'reminder'},{kind:'credit'}],
  };
  registerModulePreferences(app);
  return {app,routes,forms,actions,navigation,messages};
}
const data=values=>{const result=new FormData();for(const [name,value]of Object.entries(values))result.set(name,value);return result;};

test('each module has independent comfortable defaults and normalizes old settings without changing records',()=>{
  assert.equal(MODULE_VIEW_MODULES.length,9);
  const defaults=defaultSettings();
  for(const module of MODULE_VIEW_MODULES)assert.deepEqual(defaults.moduleViews[module],{density:'comfortable',showSummary:true});
  const changed=normalizeSettings({moduleViews:{gym:{density:'compact',showSummary:false},notes:{density:'wrong',showSummary:'no'}}});
  assert.deepEqual(changed.moduleViews.gym,{density:'compact',showSummary:false});
  assert.deepEqual(changed.moduleViews.notes,defaults.moduleViews.notes);
  assert.notEqual(changed.moduleViews.money,defaults.moduleViews.money);
  assert.equal(changed.notifications.enabled,false);
});

test('module settings survive backup and malformed density or flags are rejected before restoration',()=>{
  const state=emptyState();state.settings.moduleViews.gym={density:'compact',showSummary:false};
  const restored=parseBackup(exportJSON(state)).state;
  assert.deepEqual(restored.settings.moduleViews.gym,state.settings.moduleViews.gym);
  for(const bad of [{density:'tiny',showSummary:true},{density:'compact',showSummary:'false'}]){
    const broken=structuredClone(state);broken.settings.moduleViews.gym=bad;assert.throws(()=>validateBackupState(broken));
  }
});

test('presentation offers personalization in every module and hiding summary does not hide records',()=>{
  const h=setup(),before=structuredClone(h.app.state);
  for(const module of MODULE_VIEW_MODULES){const p=h.app.modulePresentation(module,{});assert.match(p.actions,/Personalizar/);assert.match(p.summary,/module-summary/);assert.match(p.classes,new RegExp(`module-view-${module}`));}
  assert.deepEqual(h.app.state,before);
  h.app.state.settings.moduleViews.notes={density:'compact',showSummary:false};
  const p=h.app.modulePresentation('notes',{});assert.equal(p.summary,'');assert.match(p.classes,/module-density-compact/);
  assert.deepEqual(h.app.modulePresentation('note-edit',{}),{actions:'',summary:'',classes:''});
});

test('money summary keeps currencies separate and does not treat available credit as assets',()=>{
  const h=setup();h.app.state.accounts.push({id:'usd',name:'USD',type:'bank',currency:'USD',openingBalanceCents:10000},{id:'eur',name:'EUR',type:'bank',currency:'EUR',openingBalanceCents:99900},{id:'card',name:'Card',type:'credit',currency:'USD',openingBalanceCents:-2500,creditLimitCents:100000});
  const before=structuredClone(h.app.state);const summary=moduleSummary(h.app,'money',{currency:'USD'});
  assert.deepEqual(summary.metrics.map(m=>m.value),['USD 100.00','USD 25.00','USD 75.00']);
  assert.match(summary.context,/USD/);assert.deepEqual(h.app.state,before);
});

test('nutrition and calendar summaries follow selected date, without fabricating calories',()=>{
  const h=setup();h.app.state.meals.push({id:'m1',date:'2026-12-20',consumed:true},{id:'m2',date:'2026-12-20',consumed:false},{id:'today',date:today,consumed:true});
  const nutrition=moduleSummary(h.app,'nutrition',{day:'2026-12-20'});
  assert.deepEqual(nutrition.metrics.map(m=>m.value),['1','1','—']);assert.match(nutrition.context,/2026-12-20/);
  const calendar=moduleSummary(h.app,'calendar',{day:'2026-12-20'});
  assert.equal(calendar.metrics[0].value,'3');assert.match(calendar.context,/2026-12-20/);
});

test('saving one module changes only its settings; failed persistence keeps the previous state and route',async()=>{
  for(const success of [true,false]){
    const h=setup(success);h.app.state.notes.push({id:'keep',title:'No tocar'});const before=structuredClone(h.app.state);
    await h.forms.get('module-settings-save')(data({module:'gym',density:'compact',returnParams:'{"tab":"history"}'}));
    if(success){assert.deepEqual(h.app.settings.moduleViews.gym,{density:'compact',showSummary:false});assert.deepEqual(h.app.state.notes,before.notes);assert.deepEqual(h.app.settings.moduleViews.money,before.settings.moduleViews.money);assert.deepEqual(h.navigation.at(-1),{route:'gym',params:{tab:'history'}});}
    else{assert.deepEqual(h.app.state,before);assert.equal(h.navigation.length,0);}
  }
});

test('resetting a module keeps other preferences and data; cancel is a plain back action',async()=>{
  const h=setup();h.app.settings.moduleViews.gym={density:'compact',showSummary:false};h.app.settings.moduleViews.notes={density:'compact',showSummary:true};
  await h.actions.get('module-settings-reset')({module:'gym'});
  assert.deepEqual(h.app.settings.moduleViews.gym,{density:'comfortable',showSummary:true});assert.equal(h.app.settings.moduleViews.notes.density,'compact');
  assert.match(h.routes.get('module-settings')({module:'notes',params:{}}),/data-action="back"/);
});

test('custom exercise equipment remains optional but rejects malformed metadata',()=>{
  for(const equipment of [undefined,'','Mancuernas']){const state=emptyState();state.customExercises.push({id:'own',name:'Mi ejercicio',muscle:'Espalda',pattern:'row',...(equipment!==undefined?{equipment}:{})});assert.doesNotThrow(()=>validateBackupState(state));}
  for(const equipment of [22,'x'.repeat(61)]){const state=emptyState();state.customExercises.push({id:'own',name:'Mi ejercicio',muscle:'Espalda',pattern:'row',equipment});assert.throws(()=>validateBackupState(state));}
});

test('guardar la presentación conserva los filtros del catálogo al regresar',async()=>{
  const h=setup();
  await h.forms.get('module-settings-save')(data({module:'gym',density:'compact',showSummary:'on',returnParams:JSON.stringify({tab:'catalog',muscle:'Pecho',equipment:'Mancuernas',q:'press'})}));
  assert.deepEqual(h.navigation.at(-1),{route:'gym',params:{tab:'catalog',muscle:'Pecho',equipment:'Mancuernas',q:'press'}});
});
