import test from 'node:test';
import assert from 'node:assert/strict';
import {captureNotificationTimes,buildNotificationPlan,TEST_NOTIFICATION_ID} from '../src/notification-schedule.js';
const now=new Date(2026,11,3,7,0);
const state={reminders:[],medication:[],medicationLog:{}};
const settings={language:'es',notifications:{enabled:true,capture:true,captureMode:'interval',captureEveryHours:2,captureStart:'08:00',captureEnd:'22:00',captureTime:'20:00'}};
const plan=(s=settings,opts={})=>buildNotificationPlan(state,s,now,{permission:'granted',horizonDays:2,...opts});
test('intervalos de 2 y 3 horas respetan la franja local sin avisos nocturnos',()=>{
  assert.deepEqual(captureNotificationTimes(settings.notifications),['08:00','10:00','12:00','14:00','16:00','18:00','20:00','22:00']);
  assert.deepEqual(captureNotificationTimes({...settings.notifications,captureEveryHours:3}),['08:00','11:00','14:00','17:00','20:00']);
  assert.equal(plan().notifications.length,16);
  assert.ok(plan().notifications.every(item=>item.schedule.at>now));
});
test('modo diario y legado mantienen una sola hora, valores inválidos no crean alarmas',()=>{
  assert.deepEqual(captureNotificationTimes({...settings.notifications,captureMode:'daily'}),['20:00']);
  assert.deepEqual(captureNotificationTimes({captureTime:'23:59'}),['23:59']);
  for(const patch of [{captureEveryHours:0},{captureEveryHours:1.5},{captureEveryHours:13},{captureStart:'24:00'},{captureStart:'23:00',captureEnd:'08:00'}])assert.deepEqual(captureNotificationTimes({...settings.notifications,...patch}),[]);
});
test('horario exacto requiere preferencia y permiso; cambiarlo reemplaza IDs pendientes',()=>{
  const enabled={...settings,notifications:{...settings.notifications,exactEnabled:true}};
  const denied=plan(enabled,{exactPermission:'denied'}).notifications;
  const granted=plan(enabled,{exactPermission:'granted'}).notifications;
  assert.ok(denied.every(item=>!item.isExactNotification&&item.schedule.allowWhileIdle));
  assert.ok(granted.every(item=>item.isExactNotification&&!item.isExactMandatory));
  assert.ok(granted.every(item=>!denied.some(previous=>previous.id===item.id)));
  assert.ok(plan(settings,{exactPermission:'granted'}).notifications.every(item=>!item.isExactNotification));
});
test('iOS respeta 63 avisos y reserva una plaza para prueba sin payload Android',()=>{
  const result=plan(settings,{platform:'ios',horizonDays:90,maximum:1000,exactPermission:'granted'});
  assert.equal(result.notifications.length,63);assert.equal(result.truncated,true);
  assert.ok(result.notifications.every(item=>!('smallIcon'in item)&&!('channelId'in item)&&!('isExactNotification'in item)&&!('allowWhileIdle'in item.schedule)));
  assert.equal(result.until,result.notifications.at(-1).extra.date);
  assert.ok(result.notifications.every(item=>item.id<1999999900&&item.id!==TEST_NOTIFICATION_ID));
});
test('apagado de captura y reducción de frecuencia dejan fuera IDs para cancelar',()=>{
  const all=plan().notifications;
  const daily=plan({...settings,notifications:{...settings.notifications,captureMode:'daily'}}).notifications;
  assert.equal(daily.length,2);assert.ok(all.length>daily.length);
  assert.equal(plan({...settings,notifications:{...settings.notifications,capture:false}}).notifications.length,0);
  assert.equal(plan(settings,{maximum:0}).notifications.length,0);
});
