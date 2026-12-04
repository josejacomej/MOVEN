import test from 'node:test';
import assert from 'node:assert/strict';
import { createNotificationController, TEST_NOTIFICATION_ID } from '../src/notification-controller.js';

const instant = new Date(2026, 11, 3, 10, 0);
const own = id => ({ id, title: 'Recordatorio', body: 'Detalle', schedule: { at: new Date(instant.getTime()+3600000) }, extra: { owner: 'moven-v1', kind: 'reminders', recordId: `record-${id}` } });
function harness({ platform = 'android', permission = 'granted', exactPermission = 'denied', count = 1, failBatch = 0, dropRegistration = false, blockedChannels = [], enabled = true } = {}) {
  const settings = { language: 'es', notifications: { enabled: true, exactEnabled: false, reminders: true, capture: false } };
  const state = { reminders: [], medication: [], medicationLog: {} };
  const pending = new Map();
  const delivered = new Map();
  const calls = { request: 0, exact: 0, channels: 0, batches: [], cancelled: [], removed: [], plan: [] };
  const channelMap = new Map(blockedChannels.map(id=>[id,{id,importance:0}]));
  const notifications = {
    checkPermissions: async () => ({ display: permission }),
    requestPermissions: async () => { calls.request++; return { display: permission }; },
    areEnabled: async () => ({ value: enabled }),
    checkExactNotificationSetting: async () => { calls.exact++; return { exact_alarm: exactPermission }; },
    getPending: async () => ({ notifications: [...pending.values()] }),
    getDeliveredNotifications: async () => ({ notifications: [...delivered.values()] }),
    createChannel: async channel => { calls.channels++; if(!channelMap.has(channel.id))channelMap.set(channel.id,channel); },
    listChannels: async () => ({ channels: [...channelMap.values()] }),
    schedule: async ({ notifications: batch }) => {
      calls.batches.push(batch);
      if(failBatch && calls.batches.length===failBatch)throw Object.assign(new Error('OS rejected batch'),{code:'OS-TEST'});
      if(!dropRegistration)for(const item of batch)pending.set(item.id,item);
      return { notifications: batch.map(({id})=>({id})) };
    },
    cancel: async ({ notifications: entries }) => { calls.cancelled.push(...entries);for(const {id} of entries)pending.delete(id); },
    removeDeliveredNotifications: async ({ notifications: entries }) => { calls.removed.push(...entries);for(const {id} of entries)delivered.delete(id); },
  };
  const controller = createNotificationController({
    notifications, platform, getState:()=>state,getSettings:()=>settings,now:()=>instant,
    device: { getStatus:async()=>({manufacturer:'HONOR',model:'600e',batteryOptimizationIgnored:false,powerSaveMode:false}) },
    planBuilder: (records, preferences, date, options) => {
      calls.plan.push(options);
      return { notifications: options.permission==='granted'&&preferences.notifications.enabled?Array.from({length:Math.min(count,options.maximum)},(_,i)=>own(1000000000+i)):[], until:'2027-03-03',truncated:count>options.maximum };
    },
  });
  return {controller,notifications,pending,delivered,calls,settings,state};
}

test('sync checks permission but never prompts or opens exact-alarm settings, including denied OS notifications',async()=>{
  const h=harness({permission:'denied'});
  h.pending.set(1000000000,own(1000000000));
  h.pending.set(7,{id:7});
  const status=await h.controller.sync();
  assert.equal(h.calls.request,0);assert.equal(h.calls.batches.length,0);
  assert.equal(status.permission,'denied');assert.equal(status.scheduled,0);
  assert.equal(h.pending.has(1000000000),false);assert.equal(h.pending.has(7),true);
});

test('read-only device diagnostics and exact permission reach the scheduler without requesting special access',async()=>{
  const h=harness({exactPermission:'granted'});h.settings.notifications.exactEnabled=true;
  const status=await h.controller.sync();
  assert.equal(status.exactPermission,'granted');assert.equal(status.inexact,false);
  assert.equal(status.device.manufacturer,'HONOR');assert.equal(status.device.batteryOptimizationIgnored,false);
  assert.equal(h.calls.plan[0].exactPermission,'granted');assert.equal(h.calls.plan[0].platform,'android');
  assert.equal(h.calls.plan[0].maximum,450);assert.equal(status.verified,true);assert.equal(status.scheduled,1);
  assert.equal(h.calls.request,0);
});

test('a partial native schedule reports the confirmed count and keeps the OS error instead of claiming the planned count',async()=>{
  const h=harness({count:65,failBatch:2});
  const status=await h.controller.sync();
  assert.equal(status.expected,65);assert.equal(status.scheduled,30);
  assert.equal(status.verified,false);assert.equal(status.error,'OS rejected batch');assert.equal(status.errorCode,'OS-TEST');
  assert.deepEqual(h.calls.batches.map(batch=>batch.length),[30,30]);
});

test('a successful bridge response is not reported as scheduled when getPending cannot confirm registration',async()=>{
  const h=harness({dropRegistration:true});const status=await h.controller.sync();
  assert.equal(status.scheduled,0);assert.equal(status.verified,false);assert.equal(status.errorCode,'schedule-verification');
});

test('blocked Android channels are visible and a disabled test channel does not claim a test was saved',async()=>{
  const h=harness({blockedChannels:['moven-test','moven-medication']});
  await h.controller.sync();
  assert.deepEqual(h.controller.status.blockedChannels,['moven-test','moven-medication']);
  const before=h.calls.batches.length;
  assert.equal(await h.controller.test(),false);assert.equal(h.calls.batches.length,before);
  assert.match(h.controller.status.error,/canal de prueba/);
});

test('the 2-minute test persists across normal reconciliation, then clear cancels only MOVEN notifications',async()=>{
  const h=harness();h.pending.set(8,{id:8});h.delivered.set(9,{id:9});h.delivered.set(1000000042,own(1000000042));
  assert.equal(await h.controller.test(),true);
  const diagnostic=h.pending.get(TEST_NOTIFICATION_ID);
  assert.equal(diagnostic.schedule.at.getTime()-instant.getTime(),120000);
  assert.equal(diagnostic.schedule.allowWhileIdle,true);assert.equal(diagnostic.isExactNotification,false);
  assert.equal(h.settings.notifications.enabled,true);
  await h.controller.sync();assert.equal(h.pending.has(TEST_NOTIFICATION_ID),true);
  assert.equal(await h.controller.clear(),true);
  assert.deepEqual([...h.pending.keys()],[8]);assert.deepEqual([...h.delivered.keys()],[9]);
  assert.equal(h.controller.status.pendingTest,false);
});

test('explicit request respects global notification disabling and does not falsely report granted permission',async()=>{
  const h=harness({permission:'granted',enabled:false});
  assert.equal(await h.controller.requestPermission(),false);
  assert.equal(h.controller.status.permission,'denied');assert.equal(h.calls.request,0);
});

test('iPhone schedules use the native plugin with 63 normal slots and no Android channels or special-alarm APIs',async()=>{
  const h=harness({platform:'ios',count:100});
  const status=await h.controller.sync();
  assert.equal(status.platform,'ios');assert.equal(status.scheduled,63);assert.equal(status.truncated,true);
  assert.equal(h.calls.channels,0);assert.equal(h.calls.exact,0);assert.equal(status.inexact,false);
  assert.equal(await h.controller.test(),true);
  const diagnostic=h.pending.get(TEST_NOTIFICATION_ID);
  for(const field of ['channelId','smallIcon','isExactNotification','isExactMandatory'])assert.equal(Object.hasOwn(diagnostic,field),false);
  assert.deepEqual(Object.keys(diagnostic.schedule),['at']);
  assert.equal(h.pending.size,64);
});

test('clear is serialized after an in-flight OS schedule so resetting cannot leave its late alarms behind',async()=>{
  const h=harness();let started;const start=new Promise(resolve=>{started=resolve;});let release;
  const gate=new Promise(resolve=>{release=resolve;});
  const original=h.notifications.schedule;
  h.notifications.schedule=async payload=>{started();await gate;return original(payload);};
  const syncing=h.controller.sync();await start;
  const clearing=h.controller.clear();release();
  await syncing;assert.equal(await clearing,true);assert.equal(h.pending.size,0);
});

test('clear failures remain observable and cannot be reported as a successful reset cleanup',async()=>{
  const h=harness();h.pending.set(1000000000,own(1000000000));
  h.notifications.cancel=async()=>{throw new Error('Cannot cancel OS notification');};
  assert.equal(await h.controller.clear(),false);
  assert.equal(h.pending.size,1);assert.equal(h.controller.status.error,'Cannot cancel OS notification');
});
