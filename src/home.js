import { reminderStatus } from './day-modules.js';

export function renderFitCard(app, mode = 'today') {
  const { esc, icon, nav, t } = app;
  const recommendation = app.gymRecommendation();
  if (!recommendation) return '';
  const weight = new Intl.NumberFormat(app.locale, { maximumFractionDigits: 2 }).format(recommendation.kg);
  return `<article class="card fit-card"><div class="fit-card-top"><span class="leading lime">${icon('pulse',21)}</span><div class="row-copy"><strong>${esc(recommendation.title)}</strong><span class="row-meta">${t('Hoy','Today')} · ${esc(recommendation.time)}</span></div></div><p>${t('En tu última sesión registraste','In your last session you logged')} <strong>${esc(weight)} kg</strong> ${t('en','for')} ${esc(recommendation.exercise)}.</p><button type="button" class="btn ${mode === 'page' ? 'btn-primary' : 'btn-secondary'}" ${nav('session-new',{id:recommendation.id})}>${icon('dumbbell',17)} ${t('Abrir sesión','Start workout')}</button></article>`;
}

export function renderFitPage(app) {
  const { t, nav } = app;
  return app.page({title:t('Vida Fit','Fit Life'),subtitle:t('Sugerencias basadas en tus rutinas y sesiones registradas.','Suggestions based on your logged routines and workouts.'),body:renderFitCard(app,'page') || app.empty('pulse',t('Aún no hay sugerencias para hoy','No suggestions for today yet'),t('Cuando tengas una rutina programada y un peso anterior registrado, podrás consultarlo aquí.','A scheduled routine and a previously logged weight will appear here.'),`<button class="btn btn-secondary" type="button" ${nav('gym')}>${t('Ver rutinas','View routines')}</button>`)});
}

export function renderHome(app) {
  const { t, esc, icon, nav, heading, empty } = app;
  const habits = app.state.habits.filter(item => !item.history.includes(app.today));
  const completed = app.state.habits.filter(item => item.history.includes(app.today));
  const reminders = app.state.reminders.filter(item => !item.completed).sort((a,b) => `${a.date}T${a.time}`.localeCompare(`${b.date}T${b.time}`));
  const doses = app.pendingMedicationDoses();
  const events = app.calendarEntries(app.today).filter(item => item.kind === 'event');
  const count = habits.length + reminders.length + doses.length;
  const row = ({title,detail,color,glyph,route,params={},action,id,checked=false,actionLabel,urgent=false}) => `<div class="attention-row"><button type="button" class="attention-open" ${nav(route,params)}><span class="leading ${color}">${icon(glyph,20)}</span><span class="row-copy"><span class="row-title">${esc(title)}</span><span class="row-meta ${urgent?'urgent':''}">${esc(detail)}</span></span></button><button type="button" class="task-check ${checked?'checked':''}" data-action="${action}" data-id="${esc(id)}" aria-label="${esc(actionLabel)}">${icon('check',16)}</button></div>`;
  const reminderRows = reminders.map(item => {
    const overdue = reminderStatus(item, app.now) === 'overdue';
    const when = item.date === app.today ? `${t('Hoy','Today')}, ${item.time}` : `${app.date(item.date)}, ${item.time}`;
    return row({title:item.title,detail:`${overdue?t('Vencido','Overdue'):t('Recordatorio','Reminder')} · ${when}`,color:'rose',glyph:'bell',route:'reminder-edit',params:{id:item.id},action:'complete-reminder',id:item.id,urgent:overdue,actionLabel:`${t('Completar recordatorio','Complete reminder')}: ${item.title}`});
  });
  const doseRows = doses.map(dose => `<div class="attention-row medication-attention"><button type="button" class="attention-open" ${nav('medication')}><span class="leading aqua">${icon('pill',19)}</span><span class="row-copy"><span class="row-title">${esc(dose.name)}</span><span class="row-meta">${esc([dose.time<=app.now.slice(11,16)?t('Toma pendiente','Pending dose'):t('Próxima toma','Next dose'),dose.time,dose.dose].filter(Boolean).join(' · '))}</span></span></button><button type="button" class="btn btn-secondary dose-confirm" data-action="medication-status" data-id="${esc(dose.id)}" data-day="${esc(dose.date)}" data-time="${esc(dose.time)}" data-status="taken" aria-label="${esc(`${t('Confirmar toma','Confirm dose')}: ${dose.name} ${dose.time}`)}">${t('Confirmar toma','Confirm dose')}</button></div>`);
  const habitRows = habits.map(item => row({title:item.title,detail:t('Hábito diario','Daily habit'),color:'blue',glyph:'habit',route:'habits',action:'toggle-habit',id:item.id,actionLabel:`${t('Marcar hábito','Complete habit')}: ${item.title}`}));
  const totals = app.moneyTotals();
  const routine = app.nextRoutine();
  const meal = app.nextMeal();
  const glance = (category,item,glyph,tint,route,params={}) => `<button type="button" class="card glance-card" ${nav(route,params)}><span class="glance-top"><span class="leading ${tint}">${icon(glyph,19)}</span>${icon('arrow-up-right',17)}</span><span class="glance-category">${esc(category)}</span><span class="glance-title">${esc(item.title)}</span><span class="glance-detail">${esc(item.detail)}</span></button>`;
  const fit = renderFitCard(app);
  const sections = {
    attention: `<section class="today-section">${heading(t('Por atender','Needs attention'),'',`<button class="section-link" type="button" ${nav('habits')}>${t('Ver hábitos','View habits')} ${icon('chevron-right',14)}</button>`)}${count ? `<div class="card attention-list">${doseRows.join('')}${reminderRows[0]??''}${habitRows.join('')}${reminderRows.slice(1).join('')}</div>` : app.state.habits.length || app.state.reminders.length || app.state.medication.length ? empty('circle-check',t('Estás al día','You are up to date'),t('Tus pendientes de hoy están completos.','Your tasks for today are complete.')) : empty('sparkle',t('Empieza a organizar tu día','Start organizing your day'),t('Agrega tu primer registro con el botón + o explora los módulos.','Add your first record with + or explore the modules.'),`<button class="btn btn-secondary" type="button" ${nav('modules')}>${t('Explorar módulos','Explore modules')}</button>`)}</section>`,
    money: `<section class="today-section overview">${heading(t('Dinero','Money'))}<button type="button" class="balance-card" ${nav('money')} aria-label="${esc(t('Ver Dinero. Balance del período: ','View Money. Period balance: ')+app.currency(totals.balance))}"><span class="balance-top"><span class="balance-label">${icon('wallet',17)} ${t('Dinero','Money')}</span><span class="balance-open">${icon('arrow-up-right',19)}</span></span><span class="balance-value">${app.currency(totals.balance)}</span><span class="balance-caption">${t('Balance del período','Period balance')} · ${esc(app.settings.currency)}<br>${esc(app.periodLabel(app.today))}</span></button></section>`,
    gym: glance(t('Próxima rutina','Next workout'),routine??{title:'Gym',detail:t('Ver rutinas','View routines')},'dumbbell','amber',routine?'session-new':'gym',routine?{id:routine.id}:{}),
    nutrition: glance(t('Siguiente comida','Next meal'),meal??{title:t('Nutrición','Nutrition'),detail:t('Ver diario','View diary')},'utensils','orange',meal?'meal-edit':'nutrition',meal?{id:meal.id}:{}),
    agenda: events.length ? `<section class="today-section">${heading(t('Agenda de hoy',"Today's agenda"),'',`<button type="button" class="section-link" ${nav('calendar')}>${t('Ver calendario','View calendar')} ${icon('chevron-right',14)}</button>`)}<div class="list-card">${events.map(event=>`<button type="button" class="list-row" ${nav(event.route,event.params)}><span class="leading indigo">${icon('calendar',20)}</span><span class="row-copy"><span class="row-title">${esc(event.title)}</span><span class="row-meta">${esc([event.time||t('Todo el día','All day'),event.detail].filter(Boolean).join(' · '))}</span></span>${icon('chevron-right',16)}</button>`).join('')}</div></section>` : '',
    fit: fit ? `<section class="today-section">${heading(t('Vida Fit','Fit Life'))}${fit}</section>` : '',
    completed: completed.length ? `<section class="today-section completed-habits">${heading(t('Hábitos completados','Completed habits'))}<div class="card attention-list">${completed.map(item=>row({title:item.title,detail:t('Completado hoy','Completed today'),color:'mint',glyph:'habit',route:'habits',action:'toggle-habit',id:item.id,checked:true,actionLabel:`${t('Desmarcar hábito','Uncheck habit')}: ${item.title}`})).join('')}</div></section>` : '',
  };
  const body = app.settings.homeOrder.filter(id=>!app.settings.hiddenHomeSections.includes(id)&&sections[id]).map(id=>`<div class="home-block" data-home-id="${id}">${sections[id]}</div>`).join('');
  const day = new Intl.DateTimeFormat(app.locale,{weekday:'long',day:'numeric',month:'long'}).format(new Date(`${app.today}T12:00:00`));
  return `<div class="page today-page"><header class="today-heading"><p class="eyebrow today-date">${esc(day)}</p><div class="today-title"><h1>${t('Hoy','Today')}</h1><span class="attention-pill"><span></span>${count?`${count} ${count===1?t('pendiente','pending task'):t('pendientes','pending tasks')}`:t('Al día','Up to date')}</span></div></header><div class="home-layout">${body || empty('grid',t('Tu inicio está vacío','Your home screen is empty'),t('Activa los bloques que quieres ver en Configuración.','Enable the blocks you want to see in Settings.'),`<button type="button" class="btn btn-secondary" ${nav('home-settings')}>${t('Personalizar Hoy','Customize Today')}</button>`)}</div></div>`;
}
