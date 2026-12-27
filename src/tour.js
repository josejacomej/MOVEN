export const TOUR_STEPS = [
  { route:'today', icon:'home', title:['Tu día, en un vistazo','Your day at a glance'], copy:['Hoy reúne tus pendientes y el resumen de tus módulos. Toca una tarjeta para ver sus registros y actuar.','Today brings together what needs attention and summaries of your modules. Tap a card to see its records and take action.'], tip:['Ordena los bloques a tu gusto. Si faltan registros, abre Ponerme al día, de una.','Reorder blocks to suit you. Use Catch up to fill in missing records.'] },
  { route:'today', capture:true, icon:'plus', title:['Captura antes de que se te olvide','Capture it before you forget'], copy:['El botón + abre los registros rápidos: un gasto, una comida, una nota, un recordatorio y más. Después encontrarás cada registro en su módulo.','The + button opens quick logging: an expense, a meal, a note, a reminder and more. You will find each record in its module later.'], tip:['Al explorar el menú, nada se guarda hasta que tú lo confirmes.','Exploring the menu saves nothing until you confirm a record.'] },
  { route:'money', icon:'wallet', title:['Dale un lugar a tu dinero','Give your money a home'], copy:['Crea tus cuentas, categorías y presupuestos. Registra ingresos y gastos en la cuenta correspondiente, y usa transferencias para mover dinero entre cuentas.','Create accounts, categories and budgets. Log income and expenses in the right account, and use transfers to move money between accounts.'], tip:['Las tarjetas muestran su deuda por separado. Un pago entre cuentas no vuelve a contar como gasto.','Cards show their debt separately. A payment between accounts does not count as another expense.'] },
  { route:'gym', icon:'dumbbell', title:['Entrena y mira tu avance','Train and see your progress'], copy:['Usa una rutina base o crea la tuya. Durante una sesión, añade series, kilos y repeticiones; al finalizar, quedará en el historial.','Use a starter routine or create your own. During a workout, add sets, kilograms and repetitions; finish it to save it in your history.'], tip:['El último peso registrado te sirve de referencia para la siguiente sesión.','Your last logged weight is a reference for the next workout.'] },
  { route:'nutrition', icon:'utensils', title:['Organiza tus comidas','Organize your meals'], copy:['Planifica platos, ajusta porciones y marca lo que consumiste. Los alimentos y recetas te ayudan a estimar calorías y macronutrientes.','Plan dishes, adjust portions and log what you ate. Foods and recipes help estimate calories and macronutrients.'], tip:['Revisa las porciones y los datos: los valores nutricionales son aproximados.','Check portions and values: nutrition estimates are approximate.'] },
  { route:'habits', icon:'habit', title:['El progreso también va de a poco','Progress can happen a little at a time'], copy:['Crea un hábito diario o una meta con cantidad, como beber agua. Registra avances y mira cómo crece la barra, también desde Hoy.','Create a daily habit or a quantity goal, such as drinking water. Log progress and watch the bar grow, including from Today.'], tip:['Puedes corregir o desmarcar un registro; no hace falta empezar de nuevo.','You can correct or uncheck a record without starting over.'] },
  { route:'medication', icon:'pill', title:['Tus horarios, a mano','Keep your schedules handy'], copy:['Añade una medicación o un cuidado y configura los horarios que te hayan indicado. Confirma cada toma para dejarla registrada en el historial.','Add a medication or care routine and set the times you have been instructed to follow. Confirm each dose to keep a record in your history.'], tip:['Activa los avisos y prueba su entrega desde Configuración. MOVEN no decide tu tratamiento.','Enable notifications and test delivery in Settings. MOVEN does not choose your treatment.'] },
  { route:'calendar', icon:'calendar', title:['Ponle fecha a lo importante','Set a date for what matters'], copy:['Consulta tu agenda y crea eventos. En Recordatorios puedes añadir pendientes con fecha y hora, y completarlos desde Hoy.','Check your agenda and create events. In Reminders you can add tasks with a date and time, and complete them from Today.'], tip:['Un mismo evento se refleja en su módulo y en el resumen de tu día.','The same event appears in its module and in your daily summary.'] },
  { route:'notes', icon:'notebook', title:['Guarda la idea, encuéntrala luego','Save the idea and find it later'], copy:['Escribe notas con título, contenido y etiquetas. El buscador encuentra palabras del texto o etiquetas, para que no dependas de recordar dónde guardaste algo.','Write notes with a title, content and tags. Search finds words in the text or tags, so you do not have to remember where you saved something.'], tip:['Una etiqueta corta, como estudio o ideas, puede ayudarte a agrupar notas.','A short tag, such as study or ideas, can help group your notes.'] },
  { route:'settings', icon:'settings', title:['Hazla tuya y cuida tus datos','Make it yours and look after your data'], copy:['Elige apariencia, colores, idioma y avisos. Exporta un respaldo JSON o Markdown. Para añadir registros CSV/Markdown sin reemplazar datos, usa Ponerme al día y revisa las coincidencias.','Choose appearance, colors, language and notifications. Export a JSON or Markdown backup. To add CSV/Markdown records without replacing data, use Catch up and review potential duplicates.'], tip:['Este recorrido siempre estará en Configuración → Conoce MOVEN.','This tour is always available in Settings → Get to know MOVEN.'] },
];

// Navigation never writes domain records. Only a successful Finish/Skip marks the tour as seen.
export function createTourController({ getSettings, show, explore, close, complete, returnHome }) {
  let index=0, active=false, busy=false, attempted=false;
  const state=()=>({ index, active, busy });
  const display=(error=false)=>show(index,{error,busy});
  const finish=async (goHome=false)=>{
    if (!active || busy) return false;
    busy=true;
    try {
      const saved=await complete();
      if (saved !== true) { display(true); return false; }
      active=false; close();
      if (goHome) returnHome();
      return true;
    } catch { display(true); return false; }
    finally { busy=false; }
  };
  const start=()=>{ if(busy)return false;index=0;active=true;display();return true; };
  return {
    state, start,
    maybeStart:()=>{if(attempted||getSettings().tourCompleted)return false;attempted=true;return start();},
    resume:()=>{if(active&&!busy)display();},
    previous:()=>{if(active&&!busy){index=Math.max(0,index-1);display();}},
    next:()=>{if(!active||busy)return false;if(index===TOUR_STEPS.length-1)return finish(true);index++;display();return true;},
    explore:()=>{if(active&&!busy)explore(index);},
    skip:()=>finish(false),
  };
}

export function registerTour(app, document = globalThis.document) {
  if (!document?.createElement) return;
  const dialog=document.createElement('dialog');
  dialog.className='tour-dialog';dialog.setAttribute('aria-labelledby','tour-title');dialog.setAttribute('aria-describedby','tour-copy');
  const resume=document.createElement('aside');
  resume.className='tour-resume';resume.hidden=true;
  document.body.append(dialog,resume);
  const t=(es,en)=>app.t(es,en), esc=app.esc;
  let controller;
  const markCompleted=()=>app.commitState({...app.state,settings:{...app.settings,tourCompleted:true}});
  const draw=(index,{error=false}={})=>{
    const step=TOUR_STEPS[index];
    resume.hidden=true;
    app.go(step.route,{}, {tab:['today','notes'].includes(step.route)});
    dialog.innerHTML=`<header class="tour-header"><p>${esc(t('Conoce MOVEN','Get to know MOVEN'))} · ${index+1}/${TOUR_STEPS.length}</p><button type="button" class="icon-btn" data-action="tour-skip" aria-label="${esc(t('Omitir tutorial','Skip tutorial'))}">${app.icon('x',20)}</button></header><div class="tour-visual" aria-hidden="true">${app.icon(step.icon,40)}</div><h2 id="tour-title">${esc(t(...step.title))}</h2><p class="tour-copy" id="tour-copy">${esc(t(...step.copy))}</p><p class="tour-tip">${esc(t(...step.tip))}</p><div class="tour-progress" aria-label="${esc(t('Paso','Step'))} ${index+1} ${esc(t('de','of'))} ${TOUR_STEPS.length}">${TOUR_STEPS.map((_,i)=>`<span class="${i<=index?'is-current':''}" aria-hidden="true"></span>`).join('')}</div><button class="btn btn-secondary tour-explore" type="button" data-action="tour-explore">${app.icon(step.capture?'plus':'arrow-up-right',18)} ${esc(step.capture?t('Explorar el botón +','Explore the + button'):t('Explorar esta sección','Explore this section'))}</button><div class="tour-controls"><button type="button" class="btn btn-secondary" data-action="tour-previous" ${index===0?'disabled':''}>${esc(t('Anterior','Previous'))}</button><button type="button" class="btn btn-primary" data-action="tour-next">${esc(index===TOUR_STEPS.length-1?t('Empezar mi día','Start my day'):t('Siguiente','Next'))}</button></div><button type="button" class="tour-skip" data-action="tour-skip">${esc(t('Omitir por ahora','Skip for now'))}</button><p class="tour-error" role="alert">${error?esc(t('No se pudo guardar el final del recorrido. Vuelve a intentarlo.','The end of the tour could not be saved. Please try again.')):''}</p>`;
    dialog.returnValue='';
    if(!dialog.open)dialog.showModal();
    const title=dialog.querySelector?.('#tour-title');
    if(title){title.tabIndex=-1;title.focus({preventScroll:true});}
  };
  controller=createTourController({
    getSettings:()=>app.settings,show:draw,complete:markCompleted,
    close:()=>{resume.hidden=true;if(dialog.open)dialog.close('finished');},
    returnHome:()=>app.go('today',{}, {tab:true}),
    explore:index=>{
      const step=TOUR_STEPS[index];
      dialog.close('explore');
      resume.innerHTML=`<button type="button" class="btn btn-primary" data-action="tour-resume">${esc(t('Continuar tutorial','Continue tutorial'))} · ${index+1}/${TOUR_STEPS.length}</button><button type="button" class="icon-btn" data-action="tour-skip" aria-label="${esc(t('Terminar tutorial','End tutorial'))}">${app.icon('x',20)}</button>`;
      resume.hidden=false;
      if(step.capture)app.openCapture?.();
    },
  });
  for(const [name,method] of [['start','start'],['previous','previous'],['next','next'],['explore','explore'],['resume','resume'],['skip','skip']]) {
    app.action(`tour-${name}`,async(_,button)=>{
      if(button)button.disabled=true;
      try { await controller[method](); }
      finally {if(button?.isConnected)button.disabled=false;}
    });
  }
  // Browser Escape and Android's normal dialog Back follow the same durable Skip path.
  dialog.addEventListener('cancel',event=>{event.preventDefault();void controller.skip();});
  dialog.addEventListener('close',()=>{if(!['explore','finished'].includes(dialog.returnValue)&&controller.state().active)void controller.skip();});
  app.startTour=controller.start;
  app.maybeStartTour=controller.maybeStart;
}
