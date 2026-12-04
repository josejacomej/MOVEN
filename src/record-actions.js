import { RECORD_MODULES,planDeletion,recordLabel } from './record-deletion.js';

const labels={accounts:['Cuentas','Accounts'],movements:['Movimientos','Transactions'],moneyTransfers:['Transferencias','Transfers'],balanceAdjustments:['Ajustes de saldo','Balance adjustments'],moneyCategories:['Categorías','Categories'],moneySubcategories:['Subcategorías','Subcategories'],budgets:['Presupuestos','Budgets'],routines:['Rutinas','Routines'],customExercises:['Ejercicios propios','Custom exercises'],sessions:['Sesiones del historial','Workout history'],meals:['Comidas','Meals'],mealTemplates:['Recetas','Recipes'],medication:['Medicación','Medication'],habits:['Hábitos','Habits'],reminders:['Recordatorios','Reminders'],notes:['Notas','Notes'],calendarEvents:['Eventos','Events']};
const editRoutes={accounts:'account-edit',movements:'movement-edit',moneyTransfers:'transfer-edit',moneyCategories:'money-category-edit',moneySubcategories:'money-subcategory-edit',budgets:'budget-edit',routines:'routine-edit',customExercises:'exercise-edit',meals:'meal-edit',mealTemplates:'recipe-edit',medication:'medication-edit',habits:'habit-edit',reminders:'reminder-edit',notes:'note-edit',calendarEvents:'event-edit'};

export function registerRecordActions(app){
  const {esc,icon,nav}=app;
  const t=(es,en)=>app.t(es,en);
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
  const records=collection=>collection==='moneySubcategories'?(app.state.moneyCategories??[]).flatMap(parent=>(parent.subcategories??[]).map(item=>({...item,parentId:parent.id,parentName:parent.name}))):app.state[collection]??[];
  app.deleteRecord=async({collection,id,parentId})=>{
    try{
      const preview=planDeletion(app.state,{collection,id,parentId});
      return await app.confirmDeletion({title:`${t('Eliminar','Delete')}: ${preview.label}`,description:preview.description,onConfirm:async()=>{
        const fresh=planDeletion(app.state,{collection,id,parentId});
        if(!await app.commitState(fresh.state,t('Registro eliminado','Record deleted')))return false;
        app.go('manage-records',{module:fresh.module},{replace:true});return true;
      }});
    }catch{app.toast(t('El registro ya no está disponible.','This record is no longer available.'));return false;}
  };
  app.action('record-delete',data=>app.deleteRecord(data));
  app.recordToolbar=here=>RECORD_MODULES[here.name]?`<div class="record-toolbar"><button type="button" class="btn btn-secondary" ${nav('manage-records',{module:here.name})}>${icon('edit',16)} ${t('Editar o eliminar','Edit or delete')}</button></div>`:'';
  app.recordFooter=here=>{
    // These editors already expose a delete action with its own confirmation.
    if(['movement-edit','budget-edit','note-edit','habit-edit','reminder-edit'].includes(here.name))return '';
    const collection=Object.keys(editRoutes).find(key=>editRoutes[key]===here.name);
    if(!collection||!here.params?.id||!records(collection).some(item=>item.id===here.params.id))return '';
    return `<div class="record-footer"><button type="button" class="btn btn-danger" data-action="record-delete" data-collection="${collection}" data-id="${esc(here.params.id)}" data-parent-id="${esc(here.params.categoryId??'')}">${icon('trash',17)} ${t('Eliminar este registro','Delete this record')}</button></div>`;
  };
  app.register('manage-records',({module='money'}={})=>{
    const collections=RECORD_MODULES[module];
    if(!collections)return app.page({title:t('Administrar registros','Manage records'),body:''});
    const detail=(item,collection)=>{
      if(collection==='accounts')return `${item.currency}${item.archived?` · ${t('Archivada','Archived')}`:''}`;
      if(collection==='medication')return item.schedules?.at(-1)?.times.join(' · ')??'';
      if(collection==='moneySubcategories')return item.parentName;
      return [item.date||item.month,item.currency,item.category].filter(Boolean).join(' · ');
    };
    return app.page({title:t('Administrar registros','Manage records'),subtitle:t('Edita lo que creaste o elimina lo que ya no necesitas.','Edit what you created or delete what you no longer need.'),back:true,body:`<div class="record-manager">${collections.map((collection,index)=>{
      const items=records(collection);
      return `<details class="card record-group" ${index===0?'open':''}><summary><span>${esc(t(...labels[collection]))}</span> <span>${items.length}</span></summary>${items.length?items.map(item=>{
        const params={id:item.id,...(item.parentId?{categoryId:item.parentId}:{})};
        const edit=editRoutes[collection];const view=collection==='sessions'?'session-detail':collection==='balanceAdjustments'?'account-edit':null;
        return `<article class="record-manager-row"><div><strong>${esc(recordLabel(item,collection))}</strong><small>${esc(detail(item,collection))}</small></div><div class="record-row-actions">${edit?`<button type="button" class="btn btn-secondary" ${nav(edit,params)}>${t('Editar','Edit')}</button>`:view?`<button type="button" class="btn btn-secondary" ${nav(view,{id:collection==='balanceAdjustments'?item.accountId:item.id})}>${t('Ver','View')}</button>`:''}<button type="button" class="btn btn-danger" data-action="record-delete" data-collection="${collection}" data-id="${esc(item.id)}" data-parent-id="${esc(item.parentId??'')}" aria-label="${esc(`${t('Eliminar','Delete')}: ${recordLabel(item,collection)}`)}">${icon('trash',16)} ${t('Eliminar','Delete')}</button></div></article>`;
      }).join(''):`<p class="record-empty">${t('No hay registros.','No records.')}</p>`}</details>`;
    }).join('')}</div>`});
  });
}
