import {medicationDosesForDay,medicationActualTimeInput,validateMedicationActualTime,medicationEstimatedLabel} from './medication-history.js';
import {medicationIcon} from './medication-types.js';

const validDay=value=>{if(!/^\d{4}-\d{2}-\d{2}$/.test(value??''))return false;const date=new Date(`${value}T12:00:00Z`);return Number.isFinite(date.valueOf())&&date.toISOString().slice(0,10)===value;};
const nowFor=app=>{const date=new Date(app.now??Date.now());return Number.isFinite(date.valueOf())?date:new Date();};

export function registerMedicationHistoryEditor(app){
  const {esc,nav}=app,t=(es,en)=>app.t?app.t(es,en):es;
  app.register('medication-dose-pick',({id,day}={})=>{
    const selected=validDay(day)&&day<=app.today?day:app.today;
    const records=app.state.medication.filter(item=>!item.archived&&!item.deleted&&item.schedules?.length);
    const selectedId=records.some(item=>item.id===id)?id:records[0]?.id;
    const rows=medicationDosesForDay(app.state,selected,app.locale).filter(entry=>entry.id===selectedId);
    return app.page({title:t('Añadir una toma olvidada','Add a missed dose'),back:true,subtitle:t('Elige la jornada a la que corresponde. La fecha real de la toma se indica después.','Choose the personal day it belongs to. Enter its actual date and time next.'),body:`<div class="stack"><form class="card form-grid planning-form" data-form="medication-dose-pick"><label class="field"><span>${t('Medicación','Medication')}</span><select name="id" required>${records.map(record=>`<option value="${esc(record.id)}" ${record.id===selectedId?'selected':''}>${esc(record.schedules.at(-1).name)}</option>`).join('')}</select></label><label class="field"><span>${t('Jornada de la toma','Dose personal day')}</span><input type="date" name="day" required max="${app.today}" value="${selected}"></label><button type="submit" class="btn btn-primary">${t('Ver tomas de esta jornada','View doses for this day')}</button></form><section>${app.heading(t('Tomas programadas','Scheduled doses'),app.date(selected))}${rows.length?`<div class="list-card">${rows.map(entry=>`<button type="button" class="list-row" ${nav('medication-dose-edit',{id:entry.id,day:entry.date,time:entry.time})}><span class="leading aqua">${medicationIcon(entry.medicationType,21)}</span><span class="row-copy"><strong>${esc(entry.context||entry.time)}</strong><span class="row-meta">${esc(entry.name)} · ${esc(entry.time)} · ${entry.status==='taken'?t('Confirmada','Confirmed'):entry.status==='omitted'?t('Omitida','Skipped'):t('Pendiente','Pending')}</span></span>${app.icon('chevron-right',17)}</button>`).join('')}</div>`:app.empty('pill',t('Sin tomas en esta jornada','No doses on this day'),t('Selecciona una fecha incluida en el horario de esta medicación.','Choose a day covered by this medication schedule.'))}</section></div>`});
  });
  app.form('medication-dose-pick',data=>{
    const id=data.get('id'),day=data.get('day');
    if(!validDay(day)||day>app.today||!app.state.medication.some(item=>item.id===id))return false;
    app.go('medication-dose-pick',{id,day},{replace:true});return true;
  });
  app.register('medication-dose-edit',({id,day,time}={})=>{
    const entry=validDay(day)&&day<=app.today?medicationDosesForDay(app.state,day,app.locale).find(row=>row.id===id&&row.time===time):null;
    if(!entry)return app.page({title:t('Toma no disponible','Dose unavailable'),back:true,body:app.empty('pill',t('Vuelve al historial para elegir una toma.','Return to history to choose a dose.'),'')});
    const now=nowFor(app);
    const value=medicationActualTimeInput(entry,now);
    const status=entry.status==='pending'?'taken':entry.status;
    return app.page({title:t('Registrar o corregir toma','Log or correct dose'),back:true,subtitle:t('La jornada programada y la fecha real se guardan por separado.','The scheduled personal day and actual date are saved separately.'),body:`<form class="card form-grid planning-form" data-form="medication-dose-save"><input type="hidden" name="id" value="${esc(id)}"><input type="hidden" name="day" value="${esc(day)}"><input type="hidden" name="time" value="${esc(time)}"><h2>${esc(entry.name)}</h2><p class="settings-hint">${esc([`${t('Jornada','Personal day')}: ${app.date(day,'full')}`,entry.context,time,entry.flexible?`${t('Aviso estimado','Estimated alert')}: ${medicationEstimatedLabel(entry,app.locale)}`:'',entry.dose].filter(Boolean).join(' · '))}</p><label class="field"><span>${t('Estado','Status')}</span><select name="status"><option value="taken" ${status==='taken'?'selected':''}>${t('Tomada / aplicada','Taken / applied')}</option><option value="omitted" ${status==='omitted'?'selected':''}>${t('Omitida','Skipped')}</option><option value="pending">${t('Volver a pendiente','Mark pending')}</option></select></label><label class="field"><span>${t('Fecha y hora reales','Actual date and time')}</span><input type="datetime-local" name="actualTime" value="${esc(value)}" max="${esc(medicationActualTimeInput(null,now))}"><small>${t('Puede ser el día siguiente. Solo se usa si la marcas como tomada o aplicada.','It can be on the next day. Used only when marked as taken or applied.')}</small></label><label class="settings-check"><input type="checkbox" name="approximate" ${entry.approximate?'checked':''}><span>${t('La hora es aproximada','The time is approximate')}</span></label><p class="planning-hint">${t('Este registro no cambia los intervalos ni crea tomas o avisos adicionales.','This entry does not change intervals or create extra doses or alerts.')}</p><div class="form-actions"><button type="button" class="btn btn-text" data-action="planning-back">${t('Cancelar','Cancel')}</button><button type="submit" class="btn btn-primary">${t('Guardar toma','Save dose')}</button></div></form>`});
  });
  app.form('medication-dose-save',async data=>{
    const id=data.get('id'),day=data.get('day'),time=data.get('time'),status=data.get('status');
    if(!validDay(day)||day>app.today||!['taken','omitted','pending'].includes(status))return false;
    const previous=medicationDosesForDay(app.state,day,app.locale).find(entry=>entry.id===id&&entry.time===time);
    const actualAt=status==='taken'?validateMedicationActualTime(data.get('actualTime'),nowFor(app),previous?.actualAt):undefined;
    if(status==='taken'&&!actualAt){app.toast(t('Introduce una fecha y hora reales válidas, anteriores o iguales al momento actual.','Enter a valid actual date and time at or before now.'));return false;}
    const saved=await app.saveMedicationDose({id,day,time,status,actualAt,approximate:data.has('approximate')});
    if(saved)app.go('medication',{tab:'history',end:day},{replace:true});
    return saved;
  });
}
