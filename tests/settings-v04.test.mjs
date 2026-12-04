import test from 'node:test';
import assert from 'node:assert/strict';
import { defaultSettings, normalizeSettings } from '../src/preferences.js';
import { registerSettings } from '../src/settings.js';
import { emptyState } from '../src/runtime.js';
import { exportJSON, exportMarkdown, parseBackup, BackupError } from '../src/data-transfer.js';

const copy = value => structuredClone(value);
const data = values => { const result = new FormData(); for (const [key, value] of Object.entries(values)) if (value !== undefined) result.set(key, value); return result; };
const escape = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[char]));

function setup({ platform = 'android', language = 'es', persists = true, permission = 'granted', grants = true } = {}) {
  const routes = new Map(), actions = new Map(), forms = new Map(), listeners = new Map();
  const messages = [], navigations = [], calls = { commits:0, permission:0, exact:0, test:0, settings:0, reset:0 };
  const statusNode = { textContent:'' };
  globalThis.document = { querySelector:selector=>selector === '#settings-native-status' ? statusNode : null, addEventListener:(name, callback)=>listeners.set(name, [...listeners.get(name) ?? [], callback]) };
  const app = {
    state:{ ...emptyState(), notes:[{ id:'kept',title:'Conservar',content:'',tags:[] }] },
    get settings(){ return this.state.settings; },
    t:(es,en)=>language === 'en' ? en : es,
    esc:escape,icon:()=>'',nav:(route)=>`data-route="${route}"`,
    page:({title,body})=>`<h1>${title}</h1>${body}`,
    register:(name,fn)=>routes.set(name,fn),action:(name,fn)=>actions.set(name,fn),form:(name,fn)=>forms.set(name,fn),
    isNative:platform !== 'web',nativePlatform:platform,
    nativeNotificationStatus:{ supported:platform !== 'web',platform,permission,exactPermission:'denied',scheduled:0,until:'',error:'' },
    nativeNotificationsEnable:async()=>{ calls.permission++;return grants; },
    openExactNotificationSettings:async()=>{ calls.exact++; },
    testNotification:async()=>{ calls.test++; },
    openNotificationSettings:async()=>{ calls.settings++; },
    resetAllData:async()=>{ calls.reset++;return true; },
    commitState:async next=>{ calls.commits++;if(persists)app.state=next;return persists; },
    toast:message=>messages.push(message),go:(...args)=>navigations.push(args),
  };
  app.state.settings.language = language;
  registerSettings(app);
  const input = () => ({ validity:'', setCustomValidity(message){this.validity=message;},reportValidity(){this.reported=true;} });
  const end = input(), confirmation = input(), saveButton = { disabled:false,isConnected:true }, cancelButton = { disabled:false,isConnected:true };
  const form = {
    isConnected:true,
    querySelector:selector=>selector.includes('captureEnd') ? end : selector.includes('confirmation') ? confirmation : null,
    querySelectorAll:selector=>selector === 'button' ? [saveButton,cancelButton] : [saveButton],
  };
  const values = {
    theme:'dark',language,currency:'USD',monthStartsOn:'1',weekStartsOn:'1',calendarView:'month',calendarSort:'time',
    notificationsEnabled:'on',notifyReminders:'on',notifyMedication:'on',notifyCapture:'on',captureTime:'20:00',
    captureMode:'interval',captureEveryHours:'3',captureStart:'09:00',captureEnd:'21:00',
    widgetBalance:'on',widgetHabits:'on',widgetReminder:'on',widgetMedication:'on',widgetActivity:'on',
  };
  return { app,routes,actions,forms,listeners,messages,navigations,calls,statusNode,form,end,confirmation,saveButton,values,
    save:overrides=>forms.get('settings-save')(data({...values,...overrides}),form),
    reset:value=>forms.get('settings-reset')(data({confirmation:value}),form),
  };
}

test('preferencias previas conservan aviso diario y reciben intervalos desactivados y precisión sin autorizar',()=>{
  const old = { enabled:true,reminders:false,medication:true,capture:true,captureTime:'18:45' };
  const next=normalizeSettings({ notifications:old });
  assert.equal(next.notifications.captureTime,'18:45');assert.equal(next.notifications.capture,true);
  assert.equal(next.notifications.captureMode,'daily');assert.equal(next.notifications.captureEveryHours,2);
  assert.equal(next.notifications.captureStart,'08:00');assert.equal(next.notifications.captureEnd,'22:00');
  assert.equal(next.notifications.exactEnabled,false);assert.equal(defaultSettings().notifications.capture,false);
  assert.deepEqual(old,{enabled:true,reminders:false,medication:true,capture:true,captureTime:'18:45'});
});

test('intervalos válidos permanecen; valores, tipos y franjas inválidas vuelven a valores seguros',()=>{
  const valid=normalizeSettings({notifications:{captureMode:'interval',captureEveryHours:12,captureStart:'05:15',captureEnd:'23:45',exactEnabled:true}});
  assert.equal(valid.notifications.captureEveryHours,12);assert.equal(valid.notifications.captureStart,'05:15');assert.equal(valid.notifications.exactEnabled,true);
  for(const hours of [0,13,2.5,'2',NaN])assert.equal(normalizeSettings({notifications:{captureEveryHours:hours}}).notifications.captureEveryHours,2);
  const invalid=normalizeSettings({notifications:{captureMode:'all',captureStart:'23:00',captureEnd:'04:00',exactEnabled:'true'}}).notifications;
  assert.equal(invalid.captureMode,'daily');assert.equal(invalid.captureStart,'08:00');assert.equal(invalid.captureEnd,'22:00');assert.equal(invalid.exactEnabled,false);
});

test('respaldos JSON y Markdown preservan intervalos; rechazan tipos, rangos y franjas incoherentes',()=>{
  const state=emptyState();state.settings.notifications={...state.settings.notifications,capture:true,captureMode:'interval',captureEveryHours:3,captureStart:'09:00',captureEnd:'21:00',exactEnabled:true};
  for(const output of [exportJSON(state),exportMarkdown(state)])assert.deepEqual(parseBackup(output).state.settings.notifications,state.settings.notifications);
  for(const [field,value] of [['captureMode','always'],['captureEveryHours',0],['captureEveryHours',13],['captureEveryHours',2.5],['captureEveryHours','3'],['captureStart','26:00'],['captureEnd','08:00'],['exactEnabled','true']]){
    const invalid=copy(state);invalid.settings.notifications[field]=value;
    assert.throws(()=>exportJSON(invalid),error=>error instanceof BackupError,field);
  }
  const legacy=emptyState();legacy.settings.notifications={enabled:false,captureTime:'18:00'};
  assert.deepEqual(parseBackup(exportJSON(legacy)).state.settings.notifications,legacy.settings.notifications);
});

test('guardar ajustes conserva registros y programa intervalo sin abrir permisos exactos automáticamente',async()=>{
  const h=setup();const notes=copy(h.app.state.notes);
  await h.save({exactEnabled:'on'});
  assert.equal(h.calls.commits,1);assert.equal(h.calls.exact,0);assert.equal(h.calls.permission,0);
  assert.deepEqual(h.app.state.notes,notes);
  assert.equal(h.app.settings.notifications.captureMode,'interval');assert.equal(h.app.settings.notifications.captureEveryHours,3);
  assert.equal(h.app.settings.notifications.captureStart,'09:00');assert.equal(h.app.settings.notifications.captureEnd,'21:00');assert.equal(h.app.settings.notifications.exactEnabled,true);
});

test('una franja invertida no guarda; editar la hora permite corregir la validación del navegador',async()=>{
  const h=setup();await h.save({captureStart:'22:00',captureEnd:'08:00'});
  assert.equal(h.calls.commits,0);assert.match(h.end.validity,/posterior/);
  const target={name:'captureEnd',form:{dataset:{form:'settings-save'},querySelector:()=>h.end}};
  for(const fn of h.listeners.get('input'))fn({target});
  assert.equal(h.end.validity,'');await h.save();assert.equal(h.calls.commits,1);
});

test('acceso a alarmas exactas solo se abre por intención explícita y después de guardar',async()=>{
  const h=setup();await h.save({intent:'exact-settings',exactEnabled:'on'});assert.equal(h.calls.exact,1);
  const failed=setup({persists:false});await failed.save({intent:'exact-settings',exactEnabled:'on'});assert.equal(failed.calls.exact,0);
  const denied=setup({permission:'denied',grants:false});await denied.save();assert.equal(denied.calls.permission,1);assert.equal(denied.app.settings.notifications.enabled,false);
});

test('botones de prueba y ajustes son explícitos y no invocan APIs nativas desde web',async()=>{
  const h=setup();h.routes.get('settings')();assert.equal(h.calls.test,0);assert.equal(h.calls.settings,0);
  await h.actions.get('notification-test')({},h.saveButton);await h.actions.get('notification-settings')({},h.saveButton);
  assert.equal(h.calls.test,1);assert.equal(h.calls.settings,1);assert.equal(h.saveButton.disabled,false);
  const web=setup({platform:'web'});await web.actions.get('notification-test')({},web.saveButton);assert.equal(web.calls.test,0);
});

test('cambiar frecuencia desactiva campos ocultos para que no bloqueen el guardado por validación nativa',()=>{
  const h=setup();
  const makeField=()=>({disabled:false,validity:'previous error',setCustomValidity(value){this.validity=value;}});
  const dailyField=makeField(),intervalField=makeField();
  const sections=[{dataset:{captureSection:'daily'},hidden:false,querySelectorAll:()=>[dailyField]},{dataset:{captureSection:'interval'},hidden:true,querySelectorAll:()=>[intervalField]}];
  const target={name:'captureMode',value:'interval',form:{dataset:{form:'settings-save'},querySelectorAll:()=>sections}};
  for(const fn of h.listeners.get('change'))fn({target});
  assert.equal(dailyField.disabled,true);assert.equal(intervalField.disabled,false);assert.equal(intervalField.validity,'');
  target.value='daily';for(const fn of h.listeners.get('change'))fn({target});
  assert.equal(dailyField.disabled,false);assert.equal(intervalField.disabled,true);
});

test('estado muestra el conteo confirmado y los canales desactivados; iOS oculta controles exclusivos de Android',async()=>{
  const h=setup();h.app.settings.notifications.enabled=true;
  Object.assign(h.app.nativeNotificationStatus,{scheduled:7,until:'2026-12-20',verified:true,inexact:true,blockedChannels:['moven-medication'],truncated:true});
  h.app.updateNotificationStatusUI();assert.match(h.statusNode.textContent,/7 avisos programados/);assert.match(h.statusNode.textContent,/aproximada/);assert.match(h.statusNode.textContent,/categorías/);assert.match(h.statusNode.textContent,/priorizaron/);
  const ios=setup({platform:'ios'});ios.app.settings.widget.showBalance=false;const previous=copy(ios.app.settings.widget);
  const html=ios.routes.get('settings')();assert.doesNotMatch(html,/Widget de Android|name="exactEnabled"/);assert.match(html,/iPhone limita/);
  await ios.save();assert.deepEqual(ios.app.settings.widget,previous);
});

test('restablecimiento explica pérdidas y permite exportar; abrirlo o cancelar no borra nada',()=>{
  const h=setup();const before=copy(h.app.state);
  const html=h.routes.get('reset-data')();assert.match(html,/Escribe BORRAR/);assert.match(html,/data-route="data-transfer"/);assert.match(html,/data-action="back"/);assert.match(html,/sin ejemplos/);
  assert.equal(h.calls.reset,0);assert.deepEqual(h.app.state,before);
});

test('restablecer exige el texto exacto y permite corregirlo; éxito navega a Hoy',async()=>{
  const h=setup();await h.reset('borrar');assert.equal(h.calls.reset,0);assert.match(h.confirmation.validity,/BORRAR/);
  for(const fn of h.listeners.get('input'))fn({target:{name:'confirmation',setCustomValidity:value=>h.confirmation.setCustomValidity(value),form:{dataset:{form:'settings-reset'}}}});
  assert.equal(h.confirmation.validity,'');await h.reset('BORRAR');assert.equal(h.calls.reset,1);assert.equal(h.navigations[0][0],'today');assert.equal(h.saveButton.disabled,false);
  const en=setup({language:'en'});await en.reset('BORRAR');assert.equal(en.calls.reset,0);await en.reset('RESET');assert.equal(en.calls.reset,1);
});

test('fallo o doble envío pendiente de restablecimiento no afirma éxito ni duplica borrados',async()=>{
  const h=setup();let release;h.app.resetAllData=()=>{h.calls.reset++;return new Promise(resolve=>{release=resolve;});};
  const first=h.reset('BORRAR');assert.equal(h.saveButton.disabled,true);await h.reset('BORRAR');assert.equal(h.calls.reset,1);
  release(false);await first;assert.equal(h.navigations.length,0);assert.equal(h.saveButton.disabled,false);assert.match(h.messages.at(-1),/No se pudo/);
});
