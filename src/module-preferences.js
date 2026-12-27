import {MODULE_VIEW_MODULES,normalizeModuleViews} from './preferences.js';
import {financeSnapshot} from './finance-ledger.js';
import {habitWeekStats} from './habit-progress.js';
import {medicationDosesForDay} from './medication-history.js';
import {reminderStatus} from './day-modules.js';
import {buildRecommendations} from './recommendations.js';

const names={money:['Dinero','Money'],gym:['Gym','Gym'],nutrition:['Nutrición','Nutrition'],habits:['Hábitos','Habits'],medication:['Medicación','Medication'],reminders:['Recordatorios','Reminders'],calendar:['Calendario','Calendar'],notes:['Notas','Notes'],fit:['Vida Fit','Fit Life']};
const validDay=value=>/^\d{4}-\d{2}-\d{2}$/.test(value??'')&&Number.isFinite(Date.parse(`${value}T12:00:00Z`))&&new Date(`${value}T12:00:00Z`).toISOString().slice(0,10)===value;
const returnParams=value=>value&&typeof value==='object'&&!Array.isArray(value)?Object.fromEntries(Object.entries(value).filter(([key,v])=>['day','view','tab','month','currency','end','offset','muscle','equipment','q'].includes(key)&&['string','number'].includes(typeof v))):{};

export function moduleSummary(app,module,params={}) {
  if(!MODULE_VIEW_MODULES.includes(module))return null;
  const {t,state}=app,day=validDay(params.day)?params.day:validDay(params.end)?params.end:app.today;
  const format=value=>new Intl.NumberFormat(app.locale??'es-EC',{maximumFractionDigits:1}).format(value);
  const metric=(es,en,value)=>({label:t(es,en),value:String(value)});
  let context=app.date?.(day,'long')??day,metrics=[];
  switch(module){
    case 'money':{
      const settings={...app.settings,...(params.currency?{currency:params.currency}:{})};
      const snapshot=financeSnapshot(state,day,settings);
      context=`${t('Saldos actuales','Current balances')} · ${snapshot.currency}`;
      metrics=[metric('Disponible','Available',app.currency(snapshot.cashCents,snapshot.currency)),metric('Deuda','Debt',app.currency(snapshot.debtCents,snapshot.currency)),metric('Dinero neto','Net money',app.currency(snapshot.netCents,snapshot.currency))];break;
    }
    case 'gym':{
      const first=new Date(`${day}T12:00:00Z`);first.setUTCDate(first.getUTCDate()-6);
      const sessions=(state.sessions??[]).filter(s=>s.date>=first.toISOString().slice(0,10)&&s.date<=day);
      const sets=sessions.reduce((sum,s)=>sum+(s.exercises??[]).reduce((n,e)=>n+(e.sets??[]).length,0),0);
      context=t('Últimos 7 días · series que registraste','Last 7 days · sets you logged');
      metrics=[metric('Sesiones','Workouts',sessions.length),metric('Series','Sets',sets),metric('Rutinas propias','Saved routines',(state.routines??[]).length)];break;
    }
    case 'nutrition':{
      const meals=(state.meals??[]).filter(m=>m.date===day),nutrition=app.nutritionInsights?.(day);
      metrics=[metric('Consumidas','Consumed',meals.filter(m=>m.consumed).length),metric('Planificadas','Planned',meals.filter(m=>!m.consumed).length),metric('Calorías registradas','Logged calories',Number.isFinite(nutrition?.consumedCalories)?`${format(nutrition.consumedCalories)} kcal`:'—')];break;
    }
    case 'habits':{
      const insight=habitWeekStats(state.habits??[],day);
      metrics=[metric('Completados','Completed',`${insight.completed} / ${insight.total}`),metric('Avance registrado','Logged progress',`${format(insight.completionRate)}%`),metric('Con registro hoy','With a log today',(state.habits??[]).filter(h=>Object.hasOwn(h.logs??{},day)||h.history?.includes(day)).length)];break;
    }
    case 'medication':{
      const doses=medicationDosesForDay(state,day,app.locale);
      context=`${t('Jornada','Personal day')}: ${context}`;
      metrics=[metric('Confirmadas','Confirmed',doses.filter(d=>d.status==='taken').length),metric('Pendientes','Pending',doses.filter(d=>d.status==='pending').length),metric('Omitidas','Skipped',doses.filter(d=>d.status==='omitted').length)];break;
    }
    case 'reminders':{
      const reminders=state.reminders??[],pending=reminders.filter(r=>!r.completed);
      context=t('Pendientes y registros completados','Pending tasks and completed records');
      metrics=[metric('Pendientes','Pending',pending.length),metric('Vencidos','Overdue',pending.filter(r=>reminderStatus(r,app.now)==='overdue').length),metric('Completados','Completed',reminders.length-pending.length)];break;
    }
    case 'calendar':{
      const entries=app.calendarEntries?.(day)??[];
      metrics=[metric('En tu agenda','Agenda entries',entries.length),metric('Eventos propios','Own events',entries.filter(e=>e.kind==='event').length),metric('Actividades vinculadas','Linked activities',entries.filter(e=>e.kind!=='event').length)];break;
    }
    case 'notes':{
      const notes=state.notes??[];
      context=t('Tus apuntes, listos para encontrarlos','Your notes, ready to find');
      metrics=[metric('Notas guardadas','Saved notes',notes.length),metric('Etiquetas','Tags',new Set(notes.flatMap(n=>n.tags??[])).size)];break;
    }
    case 'fit':{
      const sources=[(state.accounts??[]).length||(state.movements??[]).length,(state.routines??[]).length||(state.sessions??[]).length,(state.meals??[]).length,(state.habits??[]).length,(state.medication??[]).length].filter(Boolean).length;
      context=t('Sugerencias desde tus datos; sin puntuación de salud','Suggestions from your data; no health score');
      metrics=[metric('Fuentes configuradas','Configured sources',sources),metric('Sugerencias listas','Available suggestions',buildRecommendations(app).filter(r=>r.id!=='start').length)];break;
    }
  }
  return {title:t('De un vistazo','At a glance'),context,metrics};
}

export function registerModulePreferences(app) {
  const {t,esc,nav,icon}=app;
  app.modulePresentation=(module,params={})=>{
    if(!MODULE_VIEW_MODULES.includes(module))return {actions:'',summary:'',classes:''};
    const preference=normalizeModuleViews(app.settings.moduleViews)[module];
    const summary=preference.showSummary?moduleSummary(app,module,params):null;
    return {
      actions:`<button type="button" class="module-customize" ${nav('module-settings',{module,params:returnParams(params)})}>${icon('settings',17)} ${esc(t('Personalizar','Customize'))}</button>`,
      classes:`module-view module-view-${module} module-density-${preference.density}`,
      summary:summary?`<section class="module-summary" aria-label="${esc(summary.title)}"><header><h2>${esc(summary.title)}</h2><p>${esc(summary.context)}</p></header><dl>${summary.metrics.map(item=>`<div><dt>${esc(item.label)}</dt><dd>${esc(item.value)}</dd></div>`).join('')}</dl></section>`:'',
    };
  };
  app.register('module-settings',({module,params={}}={})=>{
    if(!MODULE_VIEW_MODULES.includes(module))return app.page({title:t('Personalizar módulo','Customize module'),back:true,body:app.empty('settings',t('Elige un módulo desde su pantalla principal.','Choose a module from its main screen.'),'')});
    const preference=normalizeModuleViews(app.settings.moduleViews)[module];
    return app.page({title:t('Personalizar','Customize'),subtitle:t(...names[module]),back:true,body:`<form class="card module-settings-form" data-form="module-settings-save"><input name="module" type="hidden" value="${module}"><input name="returnParams" type="hidden" value="${esc(JSON.stringify(returnParams(params)))}"><h2>${t('A tu gusto, ñaño','Make it yours')}</h2><p>${t('Estos ajustes solo cambian la presentación de este módulo. Tus registros siguen iguales.','These settings only change this module’s presentation. Your records stay the same.')}</p><fieldset><legend>${t('Espaciado de listas','List spacing')}</legend>${[['comfortable',t('Cómodo','Comfortable'),t('Más espacio entre los registros.','More space between records.')],['compact',t('Compacto','Compact'),t('Más información a la vista, con controles amplios.','More information on screen, with large controls.')]].map(([value,label,detail])=>`<label class="module-density-choice"><input type="radio" name="density" value="${value}" ${preference.density===value?'checked':''}><span><strong>${esc(label)}</strong><small>${esc(detail)}</small></span></label>`).join('')}</fieldset><label class="module-summary-toggle"><input type="checkbox" name="showSummary" ${preference.showSummary?'checked':''}><span><strong>${t('Mostrar resumen del módulo','Show module summary')}</strong><small>${t('Muestra los conteos y datos de un vistazo. El detalle y tus registros siguen disponibles.','Show counts and key figures at a glance. Details and records remain available.')}</small></span></label><div class="form-actions"><button class="btn btn-secondary" type="button" data-action="back">${t('Cancelar','Cancel')}</button><button class="btn btn-primary" type="submit">${t('Guardar vista','Save view')}</button></div><button class="btn btn-text" type="button" data-action="module-settings-reset" data-module="${module}">${t('Restablecer solo esta vista','Reset this view only')}</button></form>`});
  });
  app.form('module-settings-save',async(data,form)=>{
    const module=data.get('module'),density=data.get('density');
    if(!MODULE_VIEW_MODULES.includes(module)||!['comfortable','compact'].includes(density))return false;
    let params;try{params=returnParams(JSON.parse(data.get('returnParams')||'{}'));}catch{return false;}
    const moduleViews=normalizeModuleViews(app.settings.moduleViews);moduleViews[module]={density,showSummary:data.has('showSummary')};
    form?.querySelectorAll?.('button[type="submit"]').forEach(button=>{button.disabled=true;});
    try{
      const saved=await app.commitState({...app.state,settings:{...app.settings,moduleViews}},t('De una, vista guardada','View saved'));
      if(saved)app.go(module,params,{replace:true});return saved;
    }finally{form?.querySelectorAll?.('button[type="submit"]').forEach(button=>{button.disabled=false;});}
  });
  app.action('module-settings-reset',async({module})=>{
    if(!MODULE_VIEW_MODULES.includes(module))return false;
    const moduleViews=normalizeModuleViews(app.settings.moduleViews);moduleViews[module]=normalizeModuleViews()[module];
    const saved=await app.commitState({...app.state,settings:{...app.settings,moduleViews}},t('Vista restablecida','View reset'));
    return saved;
  });
}
