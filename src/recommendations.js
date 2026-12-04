import { habitStatus } from './habit-progress.js';

export function buildRecommendations(app) {
  const { t } = app;
  const entries = [];
  const number = value => new Intl.NumberFormat(app.locale,{maximumSignificantDigits:12}).format(value);
  const dose = app.pendingMedicationDoses?.().find(item=>item.time<=app.now.slice(11,16));
  if(dose) entries.push({id:'dose',title:dose.name,detail:`${t('Registro pendiente','Pending record')} · ${dose.time}${dose.dose?` · ${dose.dose}`:''}`,glyph:'pill',medicationType:dose.medicationType,route:'medication',action:t('Revisar registro','Review record')});
  const workout = app.gymRecommendation?.();
  if(workout) entries.push({id:'workout',title:workout.title,detail:`${t('Último peso registrado','Last logged weight')}: ${number(workout.kg)} kg · ${workout.exercise}`,glyph:'dumbbell',route:'session-new',params:{id:workout.id},action:t('Abrir sesión','Start workout')});
  const partial = app.state.habits.find(habit=>{const status=habitStatus(habit,app.today);return status.value>0&&!status.completed;});
  if(partial){const status=habitStatus(partial,app.today);entries.push({id:'habit',title:partial.title,detail:`${number(status.value)} / ${number(status.target)} ${status.unit} · ${number(status.percent)}%`,glyph:'habit',route:'habits',action:t('Registrar progreso','Log progress'),percent:status.percent});}
  const nutrition = app.nutritionInsights?.(app.today);
  if(nutrition?.consumedMeals && !nutrition.complete) entries.push({id:'nutrition-data',title:t('Completa tus alimentos','Complete your foods'),detail:t('Hay comidas con datos parciales. Añade ingredientes y cantidades para mejorar la estimación.','Some meals have partial data. Add ingredients and amounts to improve the estimate.'),glyph:'utensils',route:'nutrition',action:t('Revisar comidas','Review meals')});
  else if(Number.isFinite(nutrition?.consumedCalories)&&Number.isFinite(nutrition?.targetCalories)) entries.push({id:'nutrition-target',title:t('Tu registro de nutrición','Your nutrition log'),detail:`${number(nutrition.consumedCalories)} kcal ${t('registradas de un objetivo ajustable de','logged against an adjustable goal of')} ${number(nutrition.targetCalories)} kcal`,glyph:'utensils',route:'nutrition',action:t('Ver nutrición','View nutrition')});
  const gym = app.gymInsights?.(app.today);
  if(!workout&&gym?.weeklySessions>0) entries.push({id:'gym-progress',title:t('Tus sesiones ya cuentan','Your workouts are adding up'),detail:`${gym.weeklySessions} ${t('sesiones registradas en los últimos 7 días. Revisa tus pesos y evolución.','workouts logged in the last 7 days. Review your weights and progress.')}`,glyph:'dumbbell',route:'gym',params:{tab:'history'},action:t('Ver historial','View history')});
  if(app.state.accounts?.length&&!app.state.movements.some(item=>item.date===app.today))entries.push({id:'money-log',title:t('Tu dinero también tiene su espacio','Keep your money organized'),detail:t('Si hoy tuviste algún movimiento, puedes guardarlo en su cuenta y categoría.','If you had a transaction today, you can save it to its account and category.'),glyph:'wallet',route:'movement-new',action:t('Registrar movimiento','Add transaction')});
  if(!entries.length) entries.push({id:'start',title:t('Empieza con algo pequeño','Start with something small'),detail:t('Crea una meta, elige una rutina o guarda una comida. Tu progreso aparecerá con tus registros.','Create a goal, choose a routine or log a meal. Your progress will grow from your records.'),glyph:'sparkle',route:'modules',action:t('Explorar módulos','Explore modules')});
  return entries;
}

export function renderRecommendations(app, mode='today') {
  const { esc,icon,nav } = app;
  return `<div class="fit-recommendation-stack">${buildRecommendations(app).slice(0,mode==='page'?6:2).map(item=>`<article class="card fit-card"><div class="fit-card-top"><span class="leading lime">${item.medicationType&&app.medicationIcon?app.medicationIcon(item.medicationType,22):icon(item.glyph,22)}</span><div class="row-copy"><strong>${esc(item.title)}</strong></div></div><p>${esc(item.detail)}</p>${item.percent!==undefined?`<progress class="fit-compact-progress" value="${item.percent}" max="100" aria-label="${esc(item.title)}"></progress>`:''}<button type="button" class="btn btn-secondary" ${nav(item.route,item.params??{})}>${esc(item.action)} ${icon('chevron-right',16)}</button></article>`).join('')}</div>`;
}
