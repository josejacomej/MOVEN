import test from 'node:test';
import assert from 'node:assert/strict';
import { MEDICATION_INTERVAL_HOURS, MEDICATION_FREQUENCIES, medicationIntervalHours, createMedicationTiming, anchorMedicationTiming, validateMedicationTiming, medicationOccurrencesForDay, medicationFrequencyLabel } from '../src/medication-schedule.js';
import { buildNotificationPlan } from '../src/notification-schedule.js';
import { exportMarkdown, parseBackup } from '../src/data-transfer.js';
import { emptyState } from '../src/runtime.js';

const preferences={language:'es',notifications:{enabled:true,reminders:false,medication:true,capture:false}};
const make=(hours,start='2026-12-04',anchorTime='21:00',anchorAt='2026-12-04T21:00:00.000Z')=>({name:'Registro ficticio',dose:'Indicación introducida por el usuario',medicationType:'pill',start,...createMedicationTiming(`every${hours}h`,{anchorTime,anchorAt})});
const stateOf=schedule=>({...emptyState(),medication:[{id:'med',schedules:[schedule]}]});
const inZone=(zone,run)=>{
  const previous=process.env.TZ;
  try{process.env.TZ=zone;return run();}
  finally{if(previous===undefined)delete process.env.TZ;else process.env.TZ=previous;}
};

test('se admiten solamente intervalos de 4, 6, 8, 10 y 12 horas con etiquetas en ambos idiomas',()=>{
  assert.deepEqual(MEDICATION_INTERVAL_HOURS,[4,6,8,10,12]);
  for(const hours of MEDICATION_INTERVAL_HOURS){
    const frequency=`every${hours}h`;
    assert.ok(MEDICATION_FREQUENCIES.includes(frequency));
    assert.equal(medicationIntervalHours(frequency),hours);
    assert.equal(medicationIntervalHours({frequency}),hours);
    assert.equal(medicationFrequencyLabel({frequency}),'Cada '+hours+' horas');
    assert.equal(medicationFrequencyLabel({frequency},'en'),'Every '+hours+' hours');
    assert.equal(validateMedicationTiming(make(hours)),true);
  }
  for(const frequency of ['every0h','every3h','every24h','every04h','daily',undefined,null])assert.equal(medicationIntervalHours(frequency),0);
  assert.equal(createMedicationTiming('every3h',{anchorTime:'09:00'}),null);
});

test('cada intervalo empieza en la primera toma y sus próximas horas cruzan medianoche correctamente',()=>inZone('UTC',()=>{
  const expected={4:['01:00','05:00','09:00','13:00','17:00','21:00'],6:['03:00','09:00','15:00','21:00'],8:['05:00','13:00','21:00'],10:['07:00','17:00'],12:['09:00','21:00']};
  for(const hours of MEDICATION_INTERVAL_HOURS){
    const schedule=make(hours);
    assert.deepEqual(medicationOccurrencesForDay(schedule,'2026-12-03'),[]);
    assert.deepEqual(medicationOccurrencesForDay(schedule,'2026-12-04').map(row=>row.time),['21:00']);
    assert.deepEqual(medicationOccurrencesForDay(schedule,'2026-12-05').map(row=>row.time),expected[hours]);
    const plan=buildNotificationPlan(stateOf(schedule),preferences,new Date('2026-12-04T20:59:00Z'),{permission:'granted',horizonDays:4});
    assert.ok(plan.notifications.length>3);
    const epochs=plan.notifications.map(row=>row.schedule.at.valueOf());
    assert.equal(epochs[0],Date.parse('2026-12-04T21:00:00Z'));
    for(let index=1;index<epochs.length;index++)assert.equal(epochs[index]-epochs[index-1],hours*3600000);
  }
}));

test('cada 10 horas continúa cambiando de hora entre días en lugar de reiniciar una plantilla diaria',()=>inZone('UTC',()=>{
  const schedule=make(10,'2026-12-04','09:00','2026-12-04T09:00:00.000Z');
  assert.deepEqual(medicationOccurrencesForDay(schedule,'2026-12-04').map(row=>row.time),['09:00','19:00']);
  assert.deepEqual(medicationOccurrencesForDay(schedule,'2026-12-05').map(row=>row.time),['05:00','15:00']);
  assert.deepEqual(medicationOccurrencesForDay(schedule,'2026-12-06').map(row=>row.time),['01:00','11:00','21:00']);
}));

test('los nuevos intervalos mantienen sus horas reales durante ambos cambios de horario y conservan el instante de alarmas',()=>inZone('America/New_York',()=>{
  for(const hours of MEDICATION_INTERVAL_HOURS)for(const [start,anchorTime,anchorAt,now]of [
    ['2026-03-07','21:30','2026-03-08T02:30:00.000Z','2026-03-07T20:00:00'],
    ['2026-10-31','18:30','2026-10-31T22:30:00.000Z','2026-10-31T17:00:00'],
  ]){
    const schedule=make(hours,start,anchorTime,anchorAt);
    const plan=buildNotificationPlan(stateOf(schedule),preferences,new Date(now),{permission:'granted',horizonDays:3});
    const epochs=plan.notifications.map(row=>row.schedule.at.valueOf());
    assert.equal(epochs[0],Date.parse(anchorAt));
    for(let index=1;index<epochs.length;index++)assert.equal(epochs[index]-epochs[index-1],hours*3600000);
  }
}));

test('cambiar de zona conserva el ancla de cada intervalo y editarlo sin cambiar fecha u hora no lo mueve',()=>{
  for(const hours of MEDICATION_INTERVAL_HOURS){
    const anchored=inZone('America/Guayaquil',()=>anchorMedicationTiming('2026-12-04',createMedicationTiming(`every${hours}h`,{anchorTime:'21:00'})));
    const schedule={name:'Ficticio',dose:'',start:'2026-12-04',...anchored};
    assert.equal(anchored.timing.anchorAt,'2026-12-05T02:00:00.000Z');
    inZone('Asia/Tokyo',()=>{
      const kept=anchorMedicationTiming(schedule.start,createMedicationTiming(schedule.frequency,{anchorTime:'21:00'}),schedule);
      assert.equal(kept.timing.anchorAt,anchored.timing.anchorAt);
      const rows=medicationOccurrencesForDay(schedule,'2026-12-05');
      assert.equal(rows[0].time,'11:00');
      assert.equal(rows[0].at.toISOString(),anchored.timing.anchorAt);
    });
  }
});

test('Markdown conserva las nuevas frecuencias y el plan excluye las dosis tomadas',()=>inZone('UTC',()=>{
  for(const hours of MEDICATION_INTERVAL_HOURS){
    const state=stateOf(make(hours));
    state.medicationLog['med|2026-12-04|21:00']='taken';
    const source=exportMarkdown(state);
    assert.deepEqual(parseBackup(source).state,state);
    const plan=buildNotificationPlan(state,preferences,new Date('2026-12-04T00:00:00Z'),{permission:'granted',horizonDays:2});
    assert.ok(plan.notifications.every(row=>row.extra.date>'2026-12-04'));
    assert.equal(plan.notifications[0].extra.time,({4:'01:00',6:'03:00',8:'05:00',10:'07:00',12:'09:00'})[hours]);
  }
}));
