export const CATCH_UP_MODULES = {
  money:['Dinero','Money','wallet','Cuadra tu saldo o recupera movimientos.','Reconcile your balance or recover transactions.'],
  gym:['Gym','Gym','dumbbell','¿Entrenaste otro día? Anota tu sesión.','Log a workout from another day.'],
  nutrition:['Nutrición','Nutrition','utensils','Añade lo que comiste o planificaste.','Add what you ate or planned.'],
  habits:['Hábitos','Habits','habit','Anota lo que sí hiciste; el resto puede quedar sin registro.','Log what you did; other days can stay unrecorded.'],
  medication:['Medicación','Medication','pill','Registra lo que ocurrió y su hora real, si la recuerdas.','Record what happened and its actual time if known.'],
  reminders:['Recordatorios','Reminders','bell','Pilas, revisa tus pendientes y decide qué sigue.','Review your tasks and decide what comes next.'],
  calendar:['Calendario','Calendar','calendar','Ponle fecha a eso que quieres recordar.','Add dates you want to remember.'],
  notes:['Notas','Notes','notebook','¿Lo anotaste por ahí? Tráelo a MOVEN.','Bring your notes into MOVEN.'],
};
export function catchUpDestination(module,day,today) {
  const at=new Date(`${day}T12:00:00Z`);
  if(!Object.hasOwn(CATCH_UP_MODULES,module)||!/^\d{4}-\d{2}-\d{2}$/.test(day??'')||!Number.isFinite(at.valueOf())||at.toISOString().slice(0,10)!==day||day>today)throw new RangeError('Elige una fecha válida hasta hoy.');
  return {route:{money:'movement-new',gym:'session-new',nutrition:'meal-quick',habits:'habit-history',medication:'medication-dose-pick',reminders:'reminders',calendar:'event-new',notes:'note-new'}[module],params:{day}};
}
export function registerCatchUp(app) {
  const {t,esc,icon,nav}=app;
  app.action('catch-up',({module})=>app.go('catch-up',Object.hasOwn(CATCH_UP_MODULES,module)?{module}:{}));
  app.register('catch-up',({module,day}={})=>{
    const selected=Object.hasOwn(CATCH_UP_MODULES,module)?module:null,info=CATCH_UP_MODULES[selected];
    return app.page({title:t('Ponerme al día','Catch up'),back:true,subtitle:t('¿Ponemos tus registros al día, ñaño? Completa lo que recuerdas, sin inventar el resto.','Catch up on what you remember. Leave unknown details unrecorded.'),body:selected?
      `<div class="catch-stack"><section class="card catch-card"><span class="leading">${icon(info[2],24)}</span><h2>${esc(t(info[0],info[1]))}</h2><p>${esc(t(info[3],info[4]))}</p><form data-form="catch-up-open" class="catch-stack"><input type="hidden" name="module" value="${selected}">${['notes','reminders'].includes(selected)?'':`<label class="field"><span>${t('Fecha del registro','Record date')}</span><input type="date" name="day" required max="${app.today}" value="${esc(day||app.today)}"></label>`}<button type="submit" class="btn btn-primary">${t(selected==='reminders'?'Revisar pendientes':'Registrar a mano',selected==='reminders'?'Review tasks':'Log manually')}</button></form>
      ${selected==='money'?`<button type="button" class="btn btn-secondary" ${nav('money',{view:'accounts'})}>${t('Cuadrar mi saldo','Reconcile my balance')}</button><p class="catch-hint">${t('Abre una cuenta y ajusta su saldo real. Un ajuste no reconstruye gastos ni presupuestos.','Open an account to adjust its real balance. An adjustment does not reconstruct expenses or budgets.')}</p>`:''}
      ${selected==='medication'?`<p class="catch-hint">${t('La jornada puede ser distinta de la fecha real. No son dosis adicionales ni avisos para compensarlas.','The personal day can differ from the actual date. These are not extra doses or catch-up alerts.')}</p>`:''}</section><section class="card catch-card"><h2>${t('Traer registros de un archivo','Bring records from a file')}</h2><p>${t('CSV o Markdown, con revisión antes de guardar. Los registros existentes se conservan.','CSV or Markdown with review before saving. Existing records are kept.')}</p><button class="btn btn-secondary" type="button" ${nav('record-import',{module:selected})}>${icon('copy',18)} ${t('Importar registros','Import records')}</button></section><button class="btn btn-text" type="button" ${nav('catch-up')}>${t('Elegir otro módulo','Choose another module')}</button></div>`:
      `<div class="catch-stack"><p class="catch-hint">${t('Un día sin datos no significa que fallaste. Tú decides qué recuperar.','An empty day does not mean you failed. You decide what to recover.')}</p><div class="catch-module-list">${Object.entries(CATCH_UP_MODULES).map(([key,item])=>`<button type="button" class="card catch-module" data-action="catch-up" data-module="${key}"><span class="leading">${icon(item[2],22)}</span><span><strong>${esc(t(item[0],item[1]))}</strong><small>${esc(t(item[3],item[4]))}</small></span>${icon('chevron-right',18)}</button>`).join('')}</div><p class="catch-hint">${t('Hoy, Vida Fit, estadísticas y widgets se actualizan desde esos mismos registros.','Today, Fit Life, statistics and widgets update from those same records.')}</p></div>`});
  });
  app.form('catch-up-open',data=>{try{const next=catchUpDestination(data.get('module'),data.get('day')||app.today,app.today);app.go(next.route,next.params);}catch{app.toast(t('Elige una fecha válida hasta hoy.','Choose a valid date up to today.'));}});
}
