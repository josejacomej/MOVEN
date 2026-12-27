import { reminderStatus } from './day-modules.js';
import { habitStatus, incrementHabit } from './habit-progress.js';
import { renderProgress } from './progress.js';
import { renderRecommendations } from './recommendations.js';
import { medicationEstimatedLabel } from './medication-history.js';
import { creditPayments } from './credit-payments.js';

export function renderFitCard(app, mode = 'today') {
  return renderRecommendations(app,mode);
}

export function renderFitPage(app) {
  const { t, nav } = app;
  return app.page({title:t('Vida Fit','Fit Life'),subtitle:t('Ideas para continuar con tus registros y revisar tu progreso.','Ways to keep logging and review your progress.'),body:renderFitCard(app,'page')});
}

export function renderHome(app) {
  const { t, esc, icon, nav, heading, empty } = app;
  const habits = app.state.habits.filter(item => !habitStatus(item,app.today).completed);
  const completed = app.state.habits.filter(item => habitStatus(item,app.today).completed);
  const reminders = app.state.reminders.filter(item => !item.completed).sort((a,b) => `${a.date}T${a.time}`.localeCompare(`${b.date}T${b.time}`));
  const doses = app.pendingMedicationDoses();
  const previousDoses = app.previousPendingMedicationDoses?.({limit:4}) ?? [];
  const events = app.calendarEntries(app.today).filter(item => item.kind === 'event');
  const count = habits.length + reminders.length + doses.length;
  const row = ({title,detail,color,glyph,route,params={},action,id,checked=false,actionLabel,urgent=false}) => `<div class="attention-row"><button type="button" class="attention-open" ${nav(route,params)}><span class="leading ${color}">${icon(glyph,20)}</span><span class="row-copy"><span class="row-title">${esc(title)}</span><span class="row-meta ${urgent?'urgent':''}">${esc(detail)}</span></span></button><button type="button" class="task-check ${checked?'checked':''}" data-action="${action}" data-id="${esc(id)}" aria-label="${esc(actionLabel)}">${icon('check',16)}</button></div>`;
  const reminderRows = reminders.map(item => {
    const overdue = reminderStatus(item, app.now) === 'overdue';
    const when = item.date === app.today ? `${t('Hoy','Today')}, ${item.time}` : `${app.date(item.date)}, ${item.time}`;
    return row({title:item.title,detail:`${overdue?t('Vencido','Overdue'):t('Recordatorio','Reminder')} · ${when}`,color:'rose',glyph:'bell',route:'reminder-edit',params:{id:item.id},action:'complete-reminder',id:item.id,urgent:overdue,actionLabel:`${t('Completar recordatorio','Complete reminder')}: ${item.title}`});
  });
  const doseRows = doses.map(dose => {
    const presentation=app.medicationPresentation?.(dose.medicationType)??{label:t('Medicación','Medication'),confirmLabel:t('Confirmar toma','Confirm dose')};
    return `<div class="attention-row medication-attention"><button type="button" class="attention-open" ${nav('medication-edit',{id:dose.id})}><span class="leading aqua">${app.medicationIcon?app.medicationIcon(dose.medicationType,20):icon('pill',19)}</span><span class="row-copy"><span class="row-title">${esc(dose.name)}</span><span class="row-meta">${esc([presentation.label,dose.context,dose.flexible?`${t('Aviso estimado','Estimated alert')}: ${medicationEstimatedLabel(dose,app.locale)}`:dose.time,dose.dose].filter(Boolean).join(' · '))}</span></span></button><button type="button" class="btn btn-secondary dose-confirm" data-action="medication-status" data-id="${esc(dose.id)}" data-day="${esc(dose.date)}" data-time="${esc(dose.time)}" data-status="taken" aria-label="${esc(`${presentation.confirmLabel}: ${dose.name} ${dose.time}`)}">${esc(presentation.confirmLabel)}</button></div>`;
  });
  const previousMedication = previousDoses.length ? `<section class="today-section">${heading(t('Medicación de jornadas anteriores','Medication from earlier days'),t('Registra qué ocurrió; no son tomas adicionales.','Record what happened; these are not extra doses.'),`<button type="button" class="section-link" ${nav('medication',{tab:'pending'})}>${t('Ver todas','View all')} ${icon('chevron-right',14)}</button>`)}<div class="list-card">${previousDoses.slice(0,3).map(dose=>`<button type="button" class="list-row" ${nav('medication-dose-edit',{id:dose.id,day:dose.date,time:dose.time})}><span class="leading aqua">${app.medicationIcon?app.medicationIcon(dose.medicationType,20):icon('pill',19)}</span><span class="row-copy"><strong class="row-title">${esc(dose.name)}</strong><span class="row-meta">${esc([`${t('Jornada','Personal day')}: ${app.date(dose.date)}`,dose.context,dose.flexible?`${t('Aviso estimado','Estimated alert')}: ${medicationEstimatedLabel(dose,app.locale)}`:dose.time,dose.dose].filter(Boolean).join(' · '))}</span><span class="row-meta">${t('Registrar','Log')}</span>${icon('chevron-right',16)}</button>`).join('')}</div></section>` : '';
  const quantity = value => new Intl.NumberFormat(app.locale,{maximumSignificantDigits:12}).format(value);
  const habitRows = habits.map(item => {
    const status=habitStatus(item,app.today);
    return `<div class="attention-row"><button type="button" class="attention-open" ${nav('habits')}><span class="leading blue">${icon('habit',20)}</span><span class="row-copy home-habit-progress"><span class="row-title">${esc(item.title)}</span><span class="row-meta">${quantity(status.value)} / ${quantity(status.target)} ${esc(status.unit)} · ${quantity(status.percent)}%</span><progress value="${status.percent}" max="100" aria-label="${esc(item.title)}"></progress></span></button><button type="button" class="btn btn-secondary" data-action="home-habit-add" data-id="${esc(item.id)}" aria-label="${esc(`${t('Añadir','Add')} ${quantity(status.step)} ${status.unit}: ${item.title}`)}">+${quantity(status.step)}</button></div>`;
  });
  const totals = app.moneyTotals();
  const money = app.moneyInsights?.(app.today);
  const accountBalance = money?.accountBalance ?? totals.balance;
  const routine = app.nextRoutine();
  const meal = app.nextMeal();
  const glance = (category,item,glyph,tint,route,params={}) => `<button type="button" class="card glance-card" ${nav(route,params)}><span class="glance-top"><span class="leading ${tint}">${icon(glyph,19)}</span>${icon('arrow-up-right',17)}</span><span class="glance-category">${esc(category)}</span><span class="glance-title">${esc(item.title)}</span><span class="glance-detail">${esc(item.detail)}</span></button>`;
  const fit = renderFitCard(app);
  const sections = {
    attention: `<section class="today-section">${heading(t('Por atender','Needs attention'),'',`<button class="section-link" type="button" ${nav('habits')}>${t('Ver hábitos','View habits')} ${icon('chevron-right',14)}</button>`)}${count ? `<div class="card attention-list">${doseRows.join('')}${reminderRows[0]??''}${habitRows.join('')}${reminderRows.slice(1).join('')}</div>` : app.state.habits.length || app.state.reminders.length || app.state.medication.length ? empty('circle-check',previousDoses.length?t('Hoy completo','Today is complete'):t('Estás al día','You are up to date'),previousDoses.length?t('Revisa también la medicación de jornadas anteriores.','Also review medication from earlier days.'):t('Tus pendientes de hoy están completos.','Your tasks for today are complete.')) : empty('sparkle',t('Empieza a organizar tu día','Start organizing your day'),t('Agrega tu primer registro con el botón + o explora los módulos.','Add your first record with + or explore the modules.'),`<button class="btn btn-secondary" type="button" ${nav('modules')}>${t('Explorar módulos','Explore modules')}</button>`)}</section>`,
    money: `<section class="today-section overview">${heading(t('Dinero','Money'))}<button type="button" class="balance-card" ${nav('money')} aria-label="${esc(t('Ver Dinero. Dinero disponible: ','View Money. Available money: ')+app.currency(accountBalance))}"><span class="balance-top"><span class="balance-label">${icon('wallet',17)} ${t('Dinero disponible','Available money')}</span><span class="balance-open">${icon('arrow-up-right',19)}</span></span><span class="balance-value">${app.currency(accountBalance)}</span><span class="home-financial-position"><span>${t('Patrimonio bruto','Gross assets')}<strong>${app.currency(money?.assetsCents ?? accountBalance)}</strong></span><span>${t('Deuda','Debt')}<strong>${app.currency(money?.debtCents ?? 0)}</strong></span><span>${t('Dinero neto','Net money')}<strong>${app.currency(money?.netCents ?? accountBalance)}</strong></span></span><span class="balance-caption">${t('Dinero neto = patrimonio bruto − deuda.','Net money = gross assets − debt.')}<br>${t('Neto del período','Period net')}: ${app.currency(totals.balance)} · ${esc(app.periodLabel(app.today))}</span></button></section>`,
    progress: renderProgress(app),
    gym: glance(t('Próxima rutina','Next workout'),routine??{title:'Gym',detail:t('Ver rutinas','View routines')},'dumbbell','amber',routine?'session-new':'gym',routine?{id:routine.id}:{}),
    nutrition: glance(t('Siguiente comida','Next meal'),meal??{title:t('Nutrición','Nutrition'),detail:t('Ver diario','View diary')},'utensils','orange',meal?'meal-edit':'nutrition',meal?{id:meal.id}:{}),
    agenda: events.length ? `<section class="today-section">${heading(t('Agenda de hoy',"Today's agenda"),'',`<button type="button" class="section-link" ${nav('calendar')}>${t('Ver calendario','View calendar')} ${icon('chevron-right',14)}</button>`)}<div class="list-card">${events.map(event=>`<button type="button" class="list-row" ${nav(event.route,event.params)}><span class="leading indigo">${icon('calendar',20)}</span><span class="row-copy"><span class="row-title">${esc(event.title)}</span><span class="row-meta">${esc([event.time||t('Todo el día','All day'),event.detail].filter(Boolean).join(' · '))}</span></span>${icon('chevron-right',16)}</button>`).join('')}</div></section>` : '',
    fit: fit ? `<section class="today-section">${heading(t('Vida Fit','Fit Life'))}${fit}</section>` : '',
    completed: completed.length ? `<section class="today-section completed-habits">${heading(t('Hábitos completados','Completed habits'))}<div class="card attention-list">${completed.map(item=>{const status=habitStatus(item,app.today);return row({title:item.title,detail:`${quantity(status.value)} / ${quantity(status.target)} ${status.unit} · ${t('Completado hoy','Completed today')}`,color:'mint',glyph:'habit',route:'habits',action:'toggle-habit',id:item.id,checked:true,actionLabel:`${t('Desmarcar hábito','Uncheck habit')}: ${item.title}`});}).join('')}</div></section>` : '',
  };
  const upcomingEnd = new Date(`${app.today}T12:00:00Z`);
  upcomingEnd.setUTCDate(upcomingEnd.getUTCDate() + 30);
  const tomorrow = new Date(`${app.today}T12:00:00Z`); tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);
  const payments = creditPayments(app.state, { from: app.today, to: upcomingEnd.toISOString().slice(0, 10) }).slice(0, 3);
  if (payments.length) sections.money += `<section class="today-section">${heading(t('Pilas con tus tarjetas','Upcoming card payments'))}<div class="list-card">${payments.map(payment => `<button type="button" class="list-row" ${nav('record-detail',{collection:'accounts',id:payment.accountId})}><span class="leading mint">${icon('wallet',20)}</span><span class="row-copy"><strong class="row-title">${esc(payment.name)}</strong><span class="row-meta">${esc([payment.date===app.today?t('Hoy','Today'):payment.date===tomorrow.toISOString().slice(0,10)?t('Mañana','Tomorrow'):app.date(payment.date),t('Fecha de pago','Payment date')].join(' · '))}</span></span>${icon('chevron-right',16)}</button>`).join('')}</div><p class="finance-hint">${t('Revisa el monto a pagar con tu banco. La deuda total no es necesariamente el pago exigible.','Check the amount due with your bank. Total debt is not necessarily the payment due.')}</p></section>`;
  if(previousMedication)sections.attention+=previousMedication;
  const body = app.settings.homeOrder.filter(id=>!app.settings.hiddenHomeSections.includes(id)&&sections[id]).map(id=>`<div class="home-block" data-home-id="${id}">${sections[id]}</div>`).join('');
  const day = new Intl.DateTimeFormat(app.locale,{weekday:'long',day:'numeric',month:'long'}).format(new Date(`${app.today}T12:00:00`));
  return `<div class="page today-page"><header class="today-heading"><p class="eyebrow today-date">${esc(day)}</p><div class="today-title"><h1>${t('Hoy','Today')}</h1><span class="attention-pill"><span></span>${count?`${count} ${count===1?t('pendiente','pending task'):t('pendientes','pending tasks')}`:previousDoses.length?t('Revisa anteriores','Review earlier days'):t('Al día','Up to date')}</span></div></header><button type="button" class="catch-banner" data-action="catch-up">${icon('history',22)}<span><strong>${t('¿Ponemos tus registros al día?','Catch up on your records?')}</strong><small>${t('De una: revisa días anteriores o trae un archivo.','Review earlier days or bring a file.')}</small></span>${icon('chevron-right',18)}</button><div class="home-layout">${body || empty('grid',t('Tu inicio está vacío','Your home screen is empty'),t('Activa los bloques que quieres ver en Configuración.','Enable the blocks you want to see in Settings.'),`<button type="button" class="btn btn-secondary" ${nav('home-settings')}>${t('Personalizar Hoy','Customize Today')}</button>`)}</div></div>`;
}

export function registerHomeActions(app) {
  app.action('home-habit-add', ({id}) => {
    const habit=app.state.habits.find(item=>item.id===id);
    if(!habit)return;
    incrementHabit(habit,app.today);
    app.save(app.t('Progreso registrado','Progress logged'));
    app.render();
  });
}
