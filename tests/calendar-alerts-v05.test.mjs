import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import { createEventAlerts,normalizeEventAlerts,calendarEventAlerts } from '../src/calendar-alerts.js';
import { buildNotificationPlan,shouldDismissDelivered,deepLinkDestination } from '../src/notification-schedule.js';
import { createNotificationController } from '../src/notification-controller.js';
import { defaultSettings,normalizeSettings } from '../src/preferences.js';
import { registerPlanning } from '../src/planning.js';

const event=(changes={})=>({id:'birthday',title:'Cumpleaños de Ana',date:'2026-12-07',time:'',notes:'Llevar regalo',important:true,alerts:{enabled:true,time:'09:00',offsets:[1440,0]},...changes});
const records=(events=[event()])=>({calendarEvents:events,reminders:[],medication:[],medicationLog:{},routines:[],sessions:[]});
const settings=()=>({...defaultSettings(),notifications:{...defaultSettings().notifications,enabled:true}});
const now=()=>new Date(2026,11,5,12);
const plan=(state=records(),preferences=settings(),instant=now(),options={})=>buildNotificationPlan(state,preferences,instant,{permission:'granted',horizonDays:10,...options});
const local=date=>[date.getFullYear(),date.getMonth()+1,date.getDate(),date.getHours(),date.getMinutes()];

test('una anticipación en una hora inexistente no cambia silenciosamente de hora por DST',()=>{
  const source=`import {calendarEventAlerts} from ${JSON.stringify(new URL('../src/calendar-alerts.js',import.meta.url).href)};console.log(JSON.stringify(calendarEventAlerts({date:'2027-03-15',time:'',alerts:{enabled:true,time:'02:30',offsets:[1440,0]}}).map(row=>[row.date,row.time])));`;
  const result=spawnSync(process.execPath,['--input-type=module','-e',source],{env:{...process.env,TZ:'America/New_York'},encoding:'utf8',windowsHide:true});
  assert.equal(result.status,0,result.stderr);assert.deepEqual(JSON.parse(result.stdout),[['2027-03-15','02:30']]);
});

test('eventos anteriores no reciben avisos nuevos; los campos se validan y normalizan sin mutar la entrada',()=>{
  assert.deepEqual(normalizeEventAlerts({id:'legacy',date:'2026-12-07'}),{enabled:false,time:'09:00',offsets:[]});
  const source={enabled:true,time:'09:00',offsets:[0,1440,1440]};
  assert.deepEqual(createEventAlerts(source),{enabled:true,time:'09:00',offsets:[1440,0]});
  assert.deepEqual(source.offsets,[0,1440,1440]);
  for(const invalid of [{...source,time:'24:00'},{...source,offsets:[]},{...source,offsets:[-1]},{...source,offsets:[.5]},{...source,offsets:[525601]},{...source,offsets:['1440']},{...source,offsets:Array(11).fill(0)}])assert.equal(createEventAlerts(invalid),null);
  assert.equal(normalizeSettings({notifications:{calendar:false}}).notifications.calendar,false);
  assert.equal(normalizeSettings({notifications:{enabled:true}}).notifications.calendar,true);
});

test('cumpleaños de todo el día genera mañana y hoy a las09:00; evento con hora usa anticipaciones relativas',()=>{
  const entries=plan().notifications;
  assert.deepEqual(entries.map(row=>local(row.schedule.at)),[[2026,12,6,9,0],[2026,12,7,9,0]]);
  assert.match(entries[0].title,/Mañana: Cumpleaños/);assert.match(entries[1].title,/Hoy: Cumpleaños/);
  assert.ok(entries.every(row=>row.channelId==='moven-calendar'&&row.extra.route==='calendar'));
  assert.deepEqual(calendarEventAlerts(event({time:'15:30',alerts:{enabled:true,time:'09:00',offsets:[60,0]}})).map(row=>local(row.at)),[[2026,12,7,14,30],[2026,12,7,15,30]]);
  assert.equal(deepLinkDestination('moven://app/calendar'),'calendar');
});

test('día completo antes de DST mantiene la hora elegida y no se desplaza una hora',()=>{
  const before=process.env.TZ;process.env.TZ='America/New_York';
  try {
    const rows=calendarEventAlerts(event({date:'2027-03-14',alerts:{enabled:true,time:'09:00',offsets:[1440,0]}}));
    assert.deepEqual(rows.map(row=>local(row.at)),[[2027,3,13,9,0],[2027,3,14,9,0]]);
    assert.equal((rows[1].at-rows[0].at)/3600000,23);
  } finally { if(before===undefined)delete process.env.TZ;else process.env.TZ=before; }
});

test('calendario respeta permiso, interruptores, fechas vencidas, horizonte y límite compartido sin duplicar recordatorios',()=>{
  const state=records();state.reminders=[{id:'reminder',date:'2026-12-06',time:'08:00',title:'Llamar'}];
  assert.deepEqual(plan(state,settings(),now(),{maximum:2}).notifications.map(row=>row.extra.kind),['reminders','calendar']);
  assert.equal(plan(state,settings(),now(),{platform:'ios',maximum:1}).notifications.length,1);
  const off=settings();off.notifications.calendar=false;
  assert.deepEqual(plan(state,off).notifications.map(row=>row.extra.kind),['reminders']);
  off.notifications.enabled=false;assert.equal(plan(state,off).notifications.length,0);
  assert.equal(plan(state,settings(),now(),{permission:'denied'}).notifications.length,0);
  assert.equal(plan(records(),settings(),new Date(2026,11,7,9)).notifications.length,0);
  assert.equal(plan(records(),settings(),now(),{horizonDays:0}).notifications.length,0);
  assert.equal(plan(records(),settings(),now(),{horizonDays:1}).notifications.length,0);
  assert.equal(plan(records([event({date:'2026-02-30'})])).notifications.length,0);
  const truncated=plan(state,settings(),now(),{maximum:1});assert.equal(truncated.truncated,true);
});

test('editar o eliminar eventos retira avisos antiguos y entrega sin tocar las otras categorías',async()=>{
  const state=records(),preferences=settings(),pending=new Map(),delivered=new Map(),channels=[];
  state.reminders=[{id:'r',title:'Recordatorio',date:'2026-12-06',time:'10:00'}];
  const notifications={checkPermissions:async()=>({display:'granted'}),areEnabled:async()=>({value:true}),checkExactNotificationSetting:async()=>({exact_alarm:'denied'}),
    getPending:async()=>({notifications:[...pending.values()]}),getDeliveredNotifications:async()=>({notifications:[...delivered.values()]}),
    createChannel:async channel=>channels.push(channel.id),listChannels:async()=>({channels:[]}),
    schedule:async({notifications:rows})=>rows.forEach(row=>pending.set(row.id,row)),cancel:async({notifications:rows})=>rows.forEach(row=>pending.delete(row.id)),removeDeliveredNotifications:async({notifications:rows})=>rows.forEach(row=>delivered.delete(row.id))};
  const controller=createNotificationController({notifications,platform:'android',getState:()=>state,getSettings:()=>preferences,now});
  await controller.sync();assert.equal(pending.size,3);assert.ok(channels.includes('moven-calendar'));
  const old=[...pending.values()].filter(row=>row.extra.kind==='calendar'),reminder=[...pending.values()].find(row=>row.extra.kind==='reminders');
  delivered.set(old[0].id,old[0]);state.calendarEvents[0].date='2026-12-08';
  await controller.sync();assert.ok(old.every(row=>!pending.has(row.id)));assert.equal(delivered.size,0);assert.ok(pending.has(reminder.id));
  assert.equal(shouldDismissDelivered(old[0],state,preferences),true);
  const updated=[...pending.values()].filter(row=>row.extra.kind==='calendar');state.calendarEvents=[];
  await controller.sync();assert.equal(pending.size,1);assert.ok(updated.every(row=>!pending.has(row.id)));assert.ok(pending.has(reminder.id));
});

function uiFixture(persist=true){
  const routes=new Map(),forms=new Map(),actions=new Map(),messages=[],navigation=[];
  const app={state:{...records([]),settings:settings()},today:'2026-12-05',now:'2026-12-05T12:00',locale:'es-EC',get settings(){return this.state.settings;},t:es=>es,esc:value=>String(value??''),icon:()=>'',nav:(route,params)=>`data-route="${route}" data-params='${JSON.stringify(params??{})}'`,date:value=>value,heading:title=>title,page:({body})=>body,empty:()=>'',id:()=> 'created-event',back(){},render(){},toast:message=>messages.push(message),go:(...args)=>navigation.push(args),register:(name,fn)=>routes.set(name,fn),form:(name,fn)=>forms.set(name,fn),action:(name,fn)=>actions.set(name,fn),commitState:async(next,message)=>{if(persist){app.state=next;messages.push(message);}return persist;}};
  registerPlanning(app);
  const submit=values=>{const data=new FormData();for(const[key,value]of Object.entries({id:'',title:'Cumpleaños',date:'2026-12-07',time:'',notes:'',view:'month',eventAlertsEnabled:'on',eventAlertTime:'09:00',alertAmount:[1,0],alertUnit:['days','days'],...values}))for(const item of Array.isArray(value)?value:[value])data.append(key,item);return forms.get('planning-event')(data);};
  return {app,routes,forms,actions,messages,navigation,submit};
}

test('formulario crea y edita avisos persistentes; fallo de guardado y valores duplicados no mutan datos',async()=>{
  const h=uiFixture();assert.match(h.routes.get('event-new')({day:'2026-12-07'}),/Avisos del evento/);
  assert.equal(await h.submit({}),true);const saved=h.app.state.calendarEvents[0];
  assert.deepEqual(saved.alerts,{enabled:true,time:'09:00',offsets:[1440,0]});
  assert.equal(h.app.calendarEntries('2026-12-07')[0].id,'created-event');
  assert.equal(await h.submit({id:saved.id,title:'Cumpleaños de Ana',time:'15:00',alertAmount:[2,0],alertUnit:['hours','minutes']}),true);
  assert.deepEqual(h.app.state.calendarEvents[0].alerts.offsets,[120,0]);
  const before=structuredClone(h.app.state);
  assert.equal(await h.submit({id:saved.id,alertAmount:[0,0]}),false);assert.deepEqual(h.app.state,before);
  const failure=uiFixture(false);assert.equal(await failure.submit({}),false);assert.equal(failure.app.state.calendarEvents.length,0);assert.equal(failure.navigation.length,0);
});

test('recordatorio y rutina siguen conectados al calendario con el mismo registro, sin evento duplicado',()=>{
  const h=uiFixture();
  h.app.state.reminders=[{id:'same',title:'Pendiente',date:'2026-12-07',time:'18:00',completed:false}];
  h.app.state.routines=[{id:'routine',title:'Upper',date:'2026-12-07',time:'17:00'}];
  assert.deepEqual(h.app.calendarEntries('2026-12-07').map(row=>[row.id,row.route]),[['routine','session-new'],['same','reminder-edit']]);
  h.app.state.reminders[0].date='2026-12-08';h.app.state.reminders[0].completed=true;
  assert.equal(h.app.calendarEntries('2026-12-07').some(row=>row.id==='same'),false);
  assert.match(h.app.calendarEntries('2026-12-08')[0].detail,/completado/);assert.equal(h.app.state.calendarEvents.length,0);
});

test('el aviso de dormir tras medianoche conserva su jornada anterior y no recupera avisos vencidos',()=>{
  const state=records([]);state.medication=[{id:'m',schedules:[{start:'2026-12-01',name:'Cuidado nocturno',dose:'Aplicación',frequency:'wake-sleep',timing:{wakeTime:'09:00',sleepTime:'03:00'},times:['03:00','09:00']}]}];
  const instant=new Date(2026,11,7,1);
  const rows=plan(state,settings(),instant,{horizonDays:1}).notifications;
  const bedtime=rows.find(row=>row.extra.key==='m|2026-12-06|03:00');
  assert.ok(bedtime);assert.deepEqual(local(bedtime.schedule.at),[2026,12,7,3,0]);
  assert.ok(rows.every(row=>row.schedule.at>instant));
  assert.equal(rows.some(row=>row.extra.key==='m|2026-12-05|03:00'),false);
  state.medicationLog['m|2026-12-06|03:00']='taken';
  assert.equal(plan(state,settings(),instant,{horizonDays:1}).notifications.some(row=>row.extra.key===bedtime.extra.key),false);
  assert.equal(shouldDismissDelivered(bedtime,state,settings()),true);
});
