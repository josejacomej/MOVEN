import test from 'node:test';
import assert from 'node:assert/strict';
import { registerSettings } from '../src/settings.js';
import { defaultSettings } from '../src/preferences.js';

const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
function setup(platform='android', language='es') {
  const routes=new Map(), actions=new Map(), forms=new Map();
  const nodes={status:{textContent:''},diagnostic:{textContent:''}};
  const calls={test:0,settings:0,background:0,commit:0};
  globalThis.document={addEventListener(){},querySelector:selector=>selector==='#settings-native-status'?nodes.status:selector==='#settings-notification-diagnostic'?nodes.diagnostic:null};
  const app={
    state:{settings:defaultSettings(),notes:[{id:'keep',title:'Nota de prueba',content:'Conservar',tags:['prueba']}]},
    get settings(){return this.state.settings;},
    t:(es,en)=>language==='en'?en:es,esc,icon:()=>'',nav:route=>`data-route="${route}"`,
    page:({title,body})=>`<h1>${esc(title)}</h1>${body}`,
    register:(name,render)=>routes.set(name,render),action:(name,action)=>actions.set(name,action),form:(name,handler)=>forms.set(name,handler),
    isNative:platform!=='web',nativePlatform:platform,
    nativeNotificationStatus:{supported:platform!=='web',platform,permission:'granted',exactPermission:'granted',scheduled:5,expected:5,verified:true,until:'2026-12-10',blockedChannels:[]},
    testNotification:async()=>{calls.test++;},openNotificationSettings:async()=>{calls.settings++;},openAppSettings:async()=>{calls.background++;},
    commitState:async next=>{calls.commit++;app.state=next;return true;},toast(){},
  };
  app.settings.language=language;
  app.settings.notifications.enabled=true;
  registerSettings(app);
  return {app,calls,nodes,forms,actions,html:()=>routes.get('settings')()};
}
const faq = html => html.match(/<section[^>]*aria-labelledby="settings-faq-title"[\s\S]*?<\/section>/)?.[0] ?? '';

test('la ayuda de app cerrada está en preguntas plegadas sin retirar controles ni disparar acciones',()=>{
  const h=setup(), before=structuredClone(h.app.state), html=h.html(), help=faq(html);
  assert.match(help,/<h2 id="settings-faq-title">Preguntas frecuentes<\/h2>/);
  assert.match(help,/<summary>¿Qué hago si no llegan con la app cerrada\?<\/summary>/);
  const questions=[...help.matchAll(/<details\b([^>]*)>[\s\S]*?<summary>([^<]+)<\/summary>/g)];
  assert.equal(questions.length,8);
  assert.ok(questions.every(([,attributes])=>!/(?:^|\s)open(?:\s|=|$)/.test(attributes)));
  assert.equal(new Set(questions.map(([,attributes])=>attributes.match(/id="([^"]+)"/)?.[1])).size,8);
  assert.doesNotMatch(html,/<summary>Si no llegan con la app cerrada<\/summary>/);
  for(const name of ['notificationsEnabled','notifyReminders','notifyMedication','notifyCapture','captureMode','captureTime','captureEveryHours','captureStart','captureEnd','exactEnabled'])assert.ok(html.includes(`name="${name}"`),name);
  for(const id of ['settings-native-status','settings-notification-diagnostic'])assert.ok(html.includes(`id="${id}"`));
  for(const action of ['notification-test','notification-settings','background-settings'])assert.ok(html.includes(`data-action="${action}"`));
  assert.deepEqual(h.calls,{test:0,settings:0,background:0,commit:0});
  assert.deepEqual(h.app.state,before);
});

test('las respuestas distinguen Android, iPhone y web sin ofrecer permisos de otra plataforma',()=>{
  const android=faq(setup('android').html());
  assert.match(android,/Honor/);assert.match(android,/Forzar detención/);assert.match(android,/Alarmas y recordatorios/);
  const ios=faq(setup('ios').html());
  assert.match(ios,/Notificaciones → MOVEN/);assert.match(ios,/modo de concentración/);
  assert.doesNotMatch(ios,/Honor|Alarmas y recordatorios|Forzar detención/);
  const webHarness=setup('web'), web=faq(webHarness.html());
  assert.match(web,/La prueba no está disponible en esta vista web/);
  assert.match(web,/La vista web no confirma su entrega/);
  assert.doesNotMatch(web,/Honor|Alarmas y recordatorios/);
  assert.match(web,/Cada teléfono guarda sus propios registros/);
});

test('la FAQ inglesa se traduce y conserva diagnóstico y acciones nativas',async()=>{
  const h=setup('android','en'), html=h.html(), help=faq(html);
  assert.match(help,/Frequently asked questions/);assert.match(help,/What if notifications stop when the app is closed\?/);
  assert.match(help,/Why might an alert arrive late\?/);assert.match(help,/Each phone keeps its own records/);
  assert.doesNotMatch(help,/Preguntas frecuentes|¿Qué|¿Cómo/);
  assert.match(html,/<summary>Notification diagnostics<\/summary>/);
  const button={disabled:false,isConnected:true};
  await h.actions.get('notification-test')({},button);
  await h.actions.get('notification-settings')({},button);
  await h.actions.get('background-settings')({},button);
  assert.deepEqual(h.calls,{test:1,settings:1,background:1,commit:0});
  assert.equal(button.disabled,false);
});

test('el estado y diagnóstico siguen actualizándose tras reorganizar la ayuda',()=>{
  const h=setup();h.html();
  Object.assign(h.app.nativeNotificationStatus,{scheduled:3,expected:4,error:'Prueba ficticia',errorCode:'pending-mismatch',blockedChannels:['moven-reminders']});
  h.app.updateNotificationStatusUI();
  assert.match(h.nodes.status.textContent,/No se pudieron comprobar todos los avisos/);
  assert.match(h.nodes.diagnostic.textContent,/Avisos confirmados: 3 \/ 4/);
  assert.match(h.nodes.diagnostic.textContent,/moven-reminders/);
  assert.match(h.nodes.diagnostic.textContent,/pending-mismatch/);
  h.app.nativeNotificationStatus.error='';h.app.nativeNotificationStatus.errorCode='';h.app.nativeNotificationStatus.blockedChannels=[];
  h.app.nativeNotificationStatus.scheduled=4;h.app.nativeNotificationStatus.expected=4;
  h.app.updateNotificationStatusUI();
  assert.match(h.nodes.status.textContent,/4 avisos programados en el teléfono/);
  assert.doesNotMatch(h.nodes.diagnostic.textContent,/pending-mismatch|moven-reminders/);
});
