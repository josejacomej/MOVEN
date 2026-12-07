import { RECORD_MODULES,planDeletion,recordLabel } from './record-deletion.js';
import { accountBalance } from './finance-ledger.js';
import { exerciseVisual } from './exercise-visuals.js';
import { medicationIcon, medicationPresentation } from './medication-types.js';

const labels={accounts:['Cuentas','Accounts'],movements:['Movimientos','Transactions'],moneyTransfers:['Transferencias','Transfers'],balanceAdjustments:['Ajustes de saldo','Balance adjustments'],moneyCategories:['Categorías','Categories'],moneySubcategories:['Subcategorías','Subcategories'],budgets:['Presupuestos','Budgets'],routines:['Rutinas','Routines'],customExercises:['Ejercicios propios','Custom exercises'],sessions:['Sesiones del historial','Workout history'],meals:['Comidas','Meals'],mealTemplates:['Recetas','Recipes'],medication:['Medicación','Medication'],habits:['Hábitos','Habits'],reminders:['Recordatorios','Reminders'],notes:['Notas','Notes'],calendarEvents:['Eventos','Events']};
const editRoutes={accounts:'account-edit',movements:'movement-edit',moneyTransfers:'transfer-edit',moneyCategories:'money-category-edit',moneySubcategories:'money-subcategory-edit',budgets:'budget-edit',routines:'routine-edit',customExercises:'exercise-edit',meals:'meal-edit',mealTemplates:'recipe-edit',medication:'medication-edit',habits:'habit-edit',reminders:'reminder-edit',notes:'note-edit',calendarEvents:'event-edit'};

/** Listing links open a record. Only its explicit Edit action opens the editor. */
export function recordNavigation(name,params={}) {
  const {_recordEdit,...clean}=params;
  const collection=Object.keys(editRoutes).find(key=>editRoutes[key]===name);
  if(_recordEdit||!collection||!params.id)return {name,params:clean};
  return {name:'record-detail',params:{collection,id:params.id,...(params.categoryId?{parentId:params.categoryId}:{}),editorParams:clean}};
}

export function registerRecordActions(app){
  const {esc,icon,nav}=app;
  const t=(es,en)=>app.t(es,en);
  app.recordNavigation=recordNavigation;
  let activeDialog;
  app.confirmDeletion=({title,description,onConfirm})=>{
    if(activeDialog)return Promise.resolve(false);
    const previous=document.activeElement;
    const dialog=document.createElement('dialog');dialog.className='record-confirm-dialog';
    dialog.setAttribute('aria-labelledby','record-confirm-title');dialog.setAttribute('aria-describedby','record-confirm-description');
    dialog.innerHTML=`<h2 id="record-confirm-title">${esc(title)}</h2><p id="record-confirm-description">${esc(description)}</p><p class="record-delete-error" role="alert" hidden></p><div class="form-actions"><button class="btn btn-secondary" type="button" data-record-cancel>${t('Cancelar','Cancel')}</button><button class="btn btn-danger" type="button" data-record-confirm>${t('Eliminar','Delete')}</button></div>`;
    document.body.append(dialog);activeDialog=dialog;
    return new Promise(resolve=>{
      let busy=false,finished=false;
      const finish=result=>{if(finished)return;finished=true;activeDialog=undefined;if(dialog.open)dialog.close();dialog.remove();if(previous?.isConnected)previous.focus();resolve(result);};
      dialog.addEventListener('cancel',event=>{event.preventDefault();if(!busy)finish(false);});
      dialog.addEventListener('close',()=>{if(!busy)finish(false);});
      dialog.querySelector('[data-record-cancel]').addEventListener('click',()=>finish(false));
      dialog.querySelector('[data-record-confirm]').addEventListener('click',async()=>{
        if(busy)return;busy=true;dialog.dataset.busy='true';dialog.querySelectorAll('button').forEach(button=>button.disabled=true);
        try{if(await onConfirm()===true){finish(true);return;}}
        catch{/* Keep the confirmation open and the original data unchanged. */}
        busy=false;dialog.dataset.busy='false';dialog.querySelectorAll('button').forEach(button=>button.disabled=false);
        const error=dialog.querySelector('[role=alert]');error.hidden=false;error.textContent=t('No se pudo guardar la eliminación. Tus registros se conservan.','Could not save the deletion. Your records have been kept.');
      });
      dialog.showModal();dialog.querySelector('[data-record-cancel]').focus();
    });
  };
  const records=collection=>collection==='moneySubcategories'?(app.state.moneyCategories??[]).flatMap(parent=>(parent.subcategories??[]).map(item=>({...item,parentId:parent.id,parentName:parent.name}))):Object.hasOwn(labels,collection)&&Array.isArray(app.state[collection])?app.state[collection]:[];
  app.deleteRecord=async({collection,id,parentId})=>{
    try{
      const preview=planDeletion(app.state,{collection,id,parentId});
      return await app.confirmDeletion({title:`${t('Eliminar','Delete')}: ${preview.label}`,description:preview.description,onConfirm:async()=>{
        const fresh=planDeletion(app.state,{collection,id,parentId});
        if(!await app.commitState(fresh.state,t('Registro eliminado','Record deleted')))return false;
        app.go(fresh.module,{}, {replace:true});return true;
      }});
    }catch{app.toast(t('El registro ya no está disponible.','This record is no longer available.'));return false;}
  };
  app.action('record-delete',data=>app.deleteRecord(data));
  app.recordToolbar=()=>'';
  app.recordFooter=here=>{
    if(RECORD_MODULES[here.name])return `<div class="record-browse-footer"><button type="button" class="btn btn-text" ${nav('manage-records',{module:here.name})}>${icon('list',17)} ${t('Ver todos los registros','View all records')}</button></div>`;
    if(here.name==='session-detail'&&records('sessions').some(item=>item.id===here.params?.id))return `<div class="record-footer"><button type="button" class="btn btn-danger" data-action="record-delete" data-collection="sessions" data-id="${esc(here.params.id)}">${icon('trash',17)} ${t('Eliminar esta sesión','Delete this session')}</button></div>`;
    // These editors already expose a delete action with its own confirmation.
    if(['movement-edit','budget-edit','note-edit','habit-edit','reminder-edit'].includes(here.name))return '';
    const collection=Object.keys(editRoutes).find(key=>editRoutes[key]===here.name);
    if(!collection||!here.params?.id||!records(collection).some(item=>item.id===here.params.id))return '';
    return `<div class="record-footer"><button type="button" class="btn btn-danger" data-action="record-delete" data-collection="${collection}" data-id="${esc(here.params.id)}" data-parent-id="${esc(here.params.categoryId??'')}">${icon('trash',17)} ${t('Eliminar este registro','Delete this record')}</button></div>`;
  };
  app.register('record-detail',({collection,id,parentId,editorParams={}}={})=>{
    const item=records(collection).find(record=>record.id===id&&(!parentId||record.parentId===parentId));
    if(!RECORD_MODULES[Object.keys(RECORD_MODULES).find(module=>RECORD_MODULES[module].includes(collection))]||!item)return app.page({title:t('Registro no disponible','Record unavailable'),back:true,body:`<p>${t('Vuelve a la lista para ver tus registros actuales.','Return to the list to view your current records.')}</p>`});
    const number=value=>new Intl.NumberFormat(app.locale??'es-EC',{maximumFractionDigits:2}).format(value??0);
    const money=(value,currency)=>app.currency?app.currency(value,currency):`${number((value??0)/100)} ${currency??'USD'}`;
    const field=(title,value)=>value!==undefined&&value!==null&&value!==''?`<div><dt>${esc(title)}</dt><dd>${esc(String(value))}</dd></div>`:'';
    const yesNo=value=>value?t('Sí','Yes'):t('No','No');
    const when=(date,time)=>[date,time].filter(Boolean).join(' · ');
    const account=accountId=>records('accounts').find(entry=>entry.id===accountId);
    const edit=editRoutes[collection];
    const editParams={...editorParams,id,...(parentId?{categoryId:parentId}:{}),_recordEdit:true};
    let fields='',extra='',actions='';
    const fieldsForAmount=()=>field(t('Importe','Amount'),money(item.cents,item.currency))+field(t('Fecha','Date'),item.date);
    if(collection==='movements')fields=field(t('Tipo','Type'),item.type==='income'?t('Ingreso','Income'):t('Gasto','Expense'))+fieldsForAmount()+field(t('Cuenta','Account'),account(item.accountId)?.name)+field(t('Categoría','Category'),item.category)+field(t('Subcategoría','Subcategory'),item.subcategory)+field(t('Nota','Note'),item.memo);
    if(collection==='accounts'){
      const credit=item.type==='credit',balance=accountBalance(app.state,id);
      fields=field(t('Moneda','Currency'),item.currency)+field(credit?t('Deuda actual','Current debt'):t('Saldo actual','Current balance'),money(credit?Math.max(0,-balance):balance,item.currency))+field(t('Archivada','Archived'),yesNo(item.archived));
      if(credit)fields+=field(t('Saldo a favor','Credit balance'),money(Math.max(0,balance),item.currency))+field(t('Límite de crédito','Credit limit'),item.creditLimitCents==null?t('Por completar','Not set'):money(item.creditLimitCents,item.currency))+field(t('Día de corte','Statement day'),item.statementDay??t('Por completar','Not set'))+field(t('Día de pago','Payment day'),item.paymentDay??t('Por completar','Not set'));
      actions=credit?`<button type="button" class="btn btn-primary" ${nav('transfer-new',{toAccountId:id})}>${t('Registrar pago','Record payment')}</button>`:'';
    }
    if(collection==='moneyTransfers')fields=field(t('Desde','From'),account(item.fromAccountId)?.name)+field(t('Hacia','To'),account(item.toAccountId)?.name)+field(t('Sale','Sent'),money(item.fromCents,account(item.fromAccountId)?.currency))+field(t('Entra','Received'),money(item.toCents,account(item.toAccountId)?.currency))+field(t('Fecha','Date'),item.date)+field(t('Nota','Note'),item.memo);
    if(collection==='balanceAdjustments')fields=field(t('Cuenta','Account'),account(item.accountId)?.name)+field(t('Ajuste de saldo','Balance adjustment'),money(item.deltaCents,account(item.accountId)?.currency))+field(t('Fecha','Date'),item.date)+field(t('Nota','Note'),item.memo);
    if(collection==='moneyCategories'){
      fields=field(t('Tipo','Type'),item.type==='income'?t('Ingreso','Income'):t('Gasto','Expense'))+field(t('Archivada','Archived'),yesNo(item.archived));
      extra=`<section class="card record-detail-card"><h2>${t('Subcategorías','Subcategories')}</h2>${item.subcategories?.length?`<div class="record-related">${item.subcategories.map(sub=>`<button type="button" class="btn btn-secondary" ${nav('record-detail',{collection:'moneySubcategories',id:sub.id,parentId:id})}>${esc(sub.name)}</button>`).join('')}</div>`:`<p>${t('Todavía no hay subcategorías.','No subcategories yet.')}</p>`}<button class="btn btn-text" type="button" ${nav('money-subcategory-new',{categoryId:id})}>${t('Añadir subcategoría','Add subcategory')}</button></section>`;
    }
    if(collection==='moneySubcategories')fields=field(t('Categoría','Category'),item.parentName)+field(t('Archivada','Archived'),yesNo(item.archived));
    if(collection==='budgets')fields=field(t('Límite del período','Period limit'),money(item.limit,item.currency))+field(t('Período','Period'),item.month)+field(t('Categoría','Category'),item.category)+field(t('Subcategoría','Subcategory'),item.subcategory)+field(t('Moneda','Currency'),item.currency);
    if(collection==='routines'){
      fields=field(t('Planificada','Scheduled'),when(item.date,item.time))+field(t('Ejercicios','Exercises'),item.exercises.length);
      extra=`<section class="card record-detail-card"><h2>${t('Ejercicios de la rutina','Routine exercises')}</h2><ol class="record-exercise-list">${item.exercises.map(exercise=>`<li><strong>${esc(exercise.name??exercise)}</strong><span>${typeof exercise==='object'&&Number.isInteger(exercise.sets)?`${exercise.sets} ${exercise.sets===1?t('serie','set'):t('series','sets')}`:t('Series por definir','Sets to plan')}</span></li>`).join('')}</ol></section>`;
      actions=`<button class="btn btn-primary" type="button" ${nav('session-new',{id})}>${t('Iniciar sesión','Start session')}</button><button class="btn btn-secondary" type="button" ${nav('routine-copy',{id})}>${t('Duplicar rutina','Duplicate routine')}</button>`;
    }
    if(collection==='customExercises'){
      fields=field(t('Grupo muscular','Muscle group'),item.muscle)+field(t('Movimiento','Movement'),item.pattern);
      extra=`<div class="card record-detail-card record-exercise-visual">${exerciseVisual(item.pattern,item.name,esc)}</div>`;
      actions=`<button class="btn btn-primary" type="button" ${nav('routine-new',{exerciseId:id})}>${t('Crear rutina con este ejercicio','Create routine with this exercise')}</button>`;
    }
    if(collection==='sessions'){
      fields=field(t('Fecha','Date'),item.date)+field(t('Ejercicios','Exercises'),item.exercises.length);
      actions=`<button class="btn btn-primary" type="button" ${nav('session-detail',{id})}>${t('Ver series y pesos','View sets and weights')}</button>`;
    }
    if(collection==='meals'||collection==='mealTemplates'){
      fields=field(t('Fecha y hora','Date and time'),when(item.date,item.time))+(collection==='meals'?field(t('Estado','Status'),item.consumed?t('Consumida','Consumed'):t('Planificada','Planned')):'');
      extra=`<section class="card record-detail-card"><h2>${t('Alimentos y porciones','Foods and portions')}</h2><ul class="record-exercise-list">${item.foods.map(food=>`<li><strong>${esc(food.name)}</strong><span>${esc(food.portion)}</span></li>`).join('')}</ul></section>`;
      if(collection==='meals'&&!item.consumed)actions=`<button class="btn btn-primary" type="button" ${nav('meal-edit',editParams)}>${t('Registrar consumo','Log consumption')}</button>`;
      if(collection==='mealTemplates')actions=`<button class="btn btn-primary" type="button" ${nav('meal-quick',{day:app.today,templateId:id})}>${t('Usar receta','Use recipe')}</button>`;
    }
    if(collection==='medication'){
      const schedule=item.schedules.findLast(entry=>entry.start<=(app.today??''))??item.schedules.at(-1);
      fields=field(t('Dosis o indicaciones','Dose or instructions'),schedule.dose)+field(t('Presentación','Presentation'),medicationPresentation(schedule.medicationType,app.settings?.language).label)+field(t('Horarios estimados','Estimated times'),schedule.times.join(' · '))+field(t('Desde','From'),schedule.start);
      extra=`<div class="record-medication-symbol">${medicationIcon(schedule.medicationType,48)}</div>`;
      actions=`<button class="btn btn-primary" type="button" ${nav('medication')}>${t('Ver tomas e historial','View doses and history')}</button>`;
    }
    if(collection==='habits'){
      const progress=app.habitStatus?.(item,app.today);
      fields=field(t('Objetivo diario','Daily target'),`${number(item.target)} ${item.unit??''}`)+field(t('Avance de hoy','Today’s progress'),progress?`${number(progress.value)} / ${number(progress.target)} ${progress.unit}`:'');
      actions=`<button class="btn btn-primary" type="button" ${nav('habits')}>${t('Registrar avance','Log progress')}</button>`;
    }
    if(collection==='reminders')fields=field(t('Fecha y hora','Date and time'),when(item.date,item.time))+field(t('Estado','Status'),item.completed?t('Completado','Completed'):t('Pendiente','Pending'));
    if(collection==='notes'){
      fields=field(t('Etiquetas','Tags'),item.tags?.map(tag=>`#${tag}`).join(' · '));
      extra=`<section class="card record-detail-card"><h2>${t('Contenido','Content')}</h2><p class="record-note-content">${esc(item.content??'')}</p></section>`;
    }
    if(collection==='calendarEvents')fields=field(t('Fecha y hora','Date and time'),when(item.date,item.time||t('Todo el día','All day')))+field(t('Importante','Important'),yesNo(item.important))+field(t('Notas','Notes'),item.notes)+field(t('Avisos','Alerts'),item.alerts?.enabled?(item.alerts.offsets??[]).map(offset=>offset===0?t('El mismo día','Same day'):`${number(offset/60)} ${t('horas antes','hours before')}`).join(' · '):t('Desactivados','Off'));
    return app.page({title:recordLabel(item,collection),eyebrow:t(...labels[collection]),back:true,body:`<div class="record-detail-stack"><section class="card record-detail-card"><h2>${t('Detalle','Details')}</h2><dl class="record-detail-fields">${fields||field(t('Nombre','Name'),recordLabel(item,collection))}</dl></section>${extra}${actions?`<div class="record-detail-actions">${actions}</div>`:''}<section class="record-detail-actions record-detail-edit" aria-label="${t('Acciones de este registro','Actions for this record')}">${edit?`<button type="button" class="btn btn-secondary" ${nav(edit,editParams)}>${icon('edit',17)} ${t('Editar','Edit')}</button>`:''}<button type="button" class="btn btn-danger" data-action="record-delete" data-collection="${esc(collection)}" data-id="${esc(id)}" data-parent-id="${esc(parentId??'')}">${icon('trash',17)} ${t('Eliminar','Delete')}</button></section></div>`});
  });
  app.register('manage-records',({module='money'}={})=>{
    const collections=RECORD_MODULES[module];
    if(!collections)return app.page({title:t('Administrar registros','Manage records'),body:''});
    const detail=(item,collection)=>{
      if(collection==='accounts')return `${item.currency}${item.archived?` · ${t('Archivada','Archived')}`:''}`;
      if(collection==='medication')return item.schedules?.at(-1)?.times.join(' · ')??'';
      if(collection==='moneySubcategories')return item.parentName;
      return [item.date||item.month,item.currency,item.category].filter(Boolean).join(' · ');
    };
    return app.page({title:t('Tus registros','Your records'),subtitle:t('Abre un registro para consultar su detalle.','Open a record to view its details.'),back:true,body:`<div class="record-manager">${collections.map((collection,index)=>{
      const items=records(collection);
      return `<details class="card record-group" ${index===0?'open':''}><summary><span>${esc(t(...labels[collection]))}</span> <span>${items.length}</span></summary>${items.length?items.map(item=>{
        const params={collection,id:item.id,...(item.parentId?{parentId:item.parentId}:{})};
        return `<article class="record-manager-row"><div><strong>${esc(recordLabel(item,collection))}</strong><small>${esc(detail(item,collection))}</small></div><button type="button" class="btn btn-secondary" ${nav('record-detail',params)} aria-label="${esc(`${t('Ver','View')}: ${recordLabel(item,collection)}`)}">${t('Ver','View')}</button></article>`;
      }).join(''):`<p class="record-empty">${t('No hay registros.','No records.')}</p>`}</details>`;
    }).join('')}</div>`});
  });
}
