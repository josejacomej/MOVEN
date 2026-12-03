import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registerSettings } from '../src/settings.js';
import { defaultSettings } from '../src/preferences.js';

function setup(granted, persists = true) {
  const forms = new Map(); let requests = 0;
  const state = { settings: defaultSettings(), movements: [{ id:'salary', cents:5000, currency:'USD' }] };
  state.settings.notifications.enabled = true; // e.g. restored from another Android installation
  const app = {
    state, get settings() { return this.state.settings; }, t:(es,en)=>en,
    esc:String, icon:()=>'', nav:()=>'', register() {}, action() {},
    form:(name,handler)=>forms.set(name,handler), nativeNotificationStatus:{permission:'denied'},
    nativeNotificationsEnable:async()=>{requests++;return granted;}, toast() {},
    commitState:async next=>{if(persists)app.state=next;return persists;},
  };
  registerSettings(app);
  const data = new FormData();
  for (const [key,value] of Object.entries({theme:'dark',language:'en',currency:'EUR',monthStartsOn:'31',weekStartsOn:'0',calendarView:'agenda',calendarSort:'title',notificationsEnabled:'on',notifyReminders:'on',notifyMedication:'on',captureTime:'19:30',widgetBalance:'on',widgetHabits:'on',widgetReminder:'on'})) data.set(key,value);
  const form = { querySelector:()=>null, querySelectorAll:()=>[], isConnected:true };
  return {app,save:()=>forms.get('settings-save')(data,form),requests:()=>requests};
}
test('activar avisos recuperados de un respaldo solicita el permiso que aún falta',async()=>{
  const h=setup(true); await h.save();
  assert.equal(h.requests(),1); assert.equal(h.app.settings.notifications.enabled,true);
  assert.equal(h.app.settings.currency,'EUR'); assert.equal(h.app.settings.monthStartsOn,31);
  assert.deepEqual(h.app.state.movements,[{id:'salary',cents:5000,currency:'USD'}]);
});
test('denegar permiso conserva los ajustes sin afirmar que los avisos están activados',async()=>{
  const h=setup(false); await h.save();
  assert.equal(h.app.settings.notifications.enabled,false);
  assert.equal(h.app.settings.language,'en'); assert.equal(h.app.settings.weekStartsOn,0);
});
test('un fallo de persistencia no sustituye las preferencias guardadas',async()=>{
  const h=setup(true,false); await h.save();
  assert.equal(h.app.settings.theme,'system'); assert.equal(h.app.settings.currency,'USD');
});
