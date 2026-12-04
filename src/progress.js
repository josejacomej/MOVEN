const finite = value => typeof value === 'number' && Number.isFinite(value);
const count = value => finite(value) ? value : 0;

export function progressSnapshot(app, day = app.today) {
  const money = app.moneyInsights?.(day) ?? {};
  const gym = app.gymInsights?.(day) ?? {};
  const habits = app.habitInsights?.(day) ?? {};
  const nutrition = app.nutritionInsights?.(day) ?? {};
  return { money, gym, habits, nutrition };
}

export function renderProgress(app, { detail = false } = {}) {
  const { t, esc, icon, nav } = app;
  const snapshot = progressSnapshot(app);
  const tab = ['money','gym','nutrition','habits'].includes(app.progressTab) ? app.progressTab : 'habits';
  const number = value => new Intl.NumberFormat(app.locale, { maximumFractionDigits: 1 }).format(value);
  const metrics = {
    money: { label:t('Dinero','Money'), glyph:'wallet', value:app.currency(count(snapshot.money.expenses)), caption:t('Gastos del período','Period expenses'), detail:t('Los ajustes y transferencias quedan fuera de estos gastos.','Adjustments and transfers are excluded from these expenses.'), days:snapshot.money.spendingByDay ?? [], format:value=>app.currency(value), route:'money', params:{view:'statistics'} },
    gym: { label:'Gym', glyph:'dumbbell', value:String(count(snapshot.gym.weeklySessions)), caption:t('Sesiones en 7 días','Workouts in 7 days'), detail:`${number(count(snapshot.gym.totalVolumeKg))} ${t('kg de volumen registrado en 7 días','kg of logged volume in 7 days')}`, days:snapshot.gym.days ?? [], format:value=>`${number(value)} ${value === 1?t('sesión','workout'):t('sesiones','workouts')}`, route:'gym', params:{tab:'history'} },
    nutrition: { label:t('Nutrición','Nutrition'), glyph:'utensils', value:finite(snapshot.nutrition.consumedCalories)?`${number(snapshot.nutrition.consumedCalories)} kcal`:'—', caption:t('Calorías registradas hoy','Calories logged today'), detail:finite(snapshot.nutrition.targetCalories)?`${t('Objetivo ajustable','Adjustable goal')}: ${number(snapshot.nutrition.targetCalories)} kcal${snapshot.nutrition.complete?'':` · ${t('Datos parciales','Partial data')}`}`:t('Configura tu objetivo y completa los alimentos para mejorar la estimación.','Set your goal and complete your foods to improve the estimate.'), days:snapshot.nutrition.days ?? [], format:value=>`${number(value)} kcal`, route:'nutrition', params:{} },
    habits: { label:t('Hábitos','Habits'), glyph:'habit', value:`${number(count(snapshot.habits.completionRate))}%`, caption:t('Progreso de hoy','Progress today'), detail:`${count(snapshot.habits.completed)} / ${count(snapshot.habits.total)} ${t('objetivos completados','goals completed')}`, days:snapshot.habits.days ?? [], format:value=>`${number(value)}%`, route:'habits', params:{} },
  };
  const selected = metrics[tab];
  const days = selected.days.slice(-7);
  const peak = tab === 'habits' ? 100 : Math.max(1,...days.filter(item=>finite(item.value)).map(item=>Math.max(0,item.value)));
  const bars = days.map(item => {
    const known = finite(item.value);
    const value = known ? Math.max(0,item.value) : 0;
    const label = known ? selected.format(value) : t('Sin datos','No data');
    const partial = item.complete === false && tab === 'nutrition' ? ` · ${t('parcial','partial')}` : '';
    const weekday = new Intl.DateTimeFormat(app.locale,{weekday:'short'}).format(new Date(`${item.day}T12:00:00`));
    return `<li class="progress-column" aria-label="${esc(`${app.date(item.day)}: ${label}${partial}`)}"><span class="progress-bar-value">${esc(known?tab==='money'?number(value/100):number(value):'—')}</span><span class="progress-track" aria-hidden="true"><span class="progress-fill ${known?'':'is-missing'}" style="height:${Math.min(100,value/peak*100)}%"></span></span><time datetime="${esc(item.day)}">${esc(weekday)}</time></li>`;
  }).join('');
  return `<section class="card progress-card ${detail?'is-detail':''}" aria-label="${t('Tu progreso','Your progress')}"><header class="progress-heading"><span><strong>${t('Tu progreso','Your progress')}</strong><small>${t('Cada registro cuenta','Every entry counts')}</small></span>${icon('pulse',21)}</header><div class="progress-tabs" role="group" aria-label="${t('Estadísticas por módulo','Statistics by module')}">${Object.entries(metrics).map(([id,metric])=>`<button type="button" data-action="progress-tab" data-tab="${id}" aria-pressed="${tab===id}">${icon(metric.glyph,17)}<span>${metric.label}</span></button>`).join('')}</div><div class="progress-main"><strong>${esc(selected.value)}</strong><span>${esc(selected.caption)}</span></div><p class="progress-note">${esc(selected.detail)}</p>${days.length?`<ol class="progress-chart" aria-label="${t('Últimos siete días','Last seven days')}">${bars}</ol>`:`<p class="progress-note">${t('Tu primer registro aparecerá aquí.','Your first entry will appear here.')}</p>`}<button type="button" class="section-link progress-detail-link" ${nav(selected.route,selected.params)}>${t('Ver detalle','View details')} ${icon('chevron-right',16)}</button></section>`;
}

export function registerProgress(app) {
  app.action('progress-tab', ({tab}) => { if (['money','gym','nutrition','habits'].includes(tab)) { app.progressTab=tab; app.render(); } });
  app.register('progress', () => app.page({title:app.t('Tu progreso','Your progress'),subtitle:app.t('Tus registros, vistos en conjunto.','Your records at a glance.'),body:renderProgress(app,{detail:true})}));
}
