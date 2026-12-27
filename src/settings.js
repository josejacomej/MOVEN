import { CURRENCIES, HOME_SECTIONS, PALETTES, normalizeSettings, moveHomeSection } from './preferences.js';

export const homeSectionNames = {
  attention: ['Por atender', 'Needs attention'], money: ['Dinero', 'Money'], gym: ['Próxima rutina', 'Next workout'],
  nutrition: ['Siguiente comida', 'Next meal'], agenda: ['Agenda de hoy', "Today's agenda"], fit: ['Vida Fit', 'Fit Life'],
  completed: ['Hábitos completados', 'Completed habits'],
  progress: ['Tu progreso', 'Your progress'],
};

export function registerSettings(app) {
  const { esc, icon, nav } = app;
  let resetting = false;
  const t = (es, en) => app.t(es, en);
  const options = (items, value) => items.map(([id, label]) => `<option value="${esc(id)}" ${id === value ? 'selected' : ''}>${esc(label)}</option>`).join('');
  const select = (name, label, items, value, help = '', disabled = false) => `<label class="field"><span>${esc(label)}</span><select name="${name}" ${disabled ? 'disabled' : ''}>${options(items, value)}</select>${help ? `<small>${esc(help)}</small>` : ''}</label>`;
  const check = (name, label, checked, help = '') => `<label class="settings-check"><input type="checkbox" name="${name}" ${checked ? 'checked' : ''}><span><strong>${esc(label)}</strong>${help ? `<small>${esc(help)}</small>` : ''}</span></label>`;
  const card = (title, body, description = '') => `<section class="card settings-card"><h2>${esc(title)}</h2>${description ? `<p class="settings-hint">${esc(description)}</p>` : ''}${body}</section>`;
  const platform = () => app.nativePlatform ?? app.nativeNotificationStatus?.platform ?? (app.isNative ? 'android' : 'web');
  const native = () => app.isNative === true || app.nativeNotificationStatus?.supported === true;
  const frequentlyAskedQuestions = () => {
    const question = (id, title, paragraphs) => `<details class="settings-faq-item" id="settings-faq-${id}"><summary>${esc(title)}</summary><div class="settings-faq-answer">${paragraphs.map(answer => `<p>${esc(answer)}</p>`).join('')}</div></details>`;
    const delivery = platform() === 'android'
      ? [t('Prueba primero el aviso de 2 minutos dejando MOVEN en segundo plano. Revisa que las notificaciones y sus categorías estén permitidas en los ajustes del teléfono.', 'First test the 2-minute notification with MOVEN in the background. Check that notifications and their categories are allowed in your phone settings.'), t('En Honor y otros fabricantes, quitar MOVEN de recientes puede afectar los avisos según los ajustes de batería. Busca Inicio de aplicaciones o Batería y revisa su actividad en segundo plano. Forzar detención detiene los avisos hasta volver a abrir la app.', 'On Honor and other phones, removing MOVEN from recent apps may affect alerts depending on battery settings. Look for App launch or Battery and review its background activity. Force stop stops alerts until you open the app again.')]
      : platform() === 'ios'
        ? [t('En Ajustes del iPhone, abre Notificaciones → MOVEN y comprueba el permiso y la forma de mostrar los avisos. Revisa también si un modo de concentración los está silenciando.', 'In iPhone Settings, open Notifications → MOVEN and check permission and how alerts are displayed. Also check whether a Focus mode is silencing them.'), t('Prueba el aviso de 2 minutos con MOVEN en segundo plano y la pantalla bloqueada.', 'Test the 2-minute notification with MOVEN in the background and the screen locked.')]
        : [t('Esta vista web permite configurar los avisos. Para recibirlos mediante el sistema, abre MOVEN en tu teléfono y concede el permiso de notificaciones.', 'This web view lets you configure alerts. To receive system notifications, open MOVEN on your phone and grant notification permission.')];
    const background = native()
      ? t('Los avisos se programan en el teléfono y pueden llegar con MOVEN en segundo plano. Al abrirla o usarla se renueva la programación. Los permisos y la gestión de batería del dispositivo pueden afectar la entrega.', 'Alerts are scheduled on your phone and can arrive with MOVEN in the background. Opening or using it renews the schedule. Permissions and device battery management may affect delivery.')
      : t('Los avisos de esta versión se programan desde la app del teléfono. La vista web no confirma su entrega en Android o iPhone.', 'This version schedules notifications from the phone app. The web view does not verify delivery on Android or iPhone.');
    const delay = platform() === 'android'
      ? t('Android puede retrasar los avisos aproximados para ahorrar batería. Si necesitas mayor precisión, activa Usar horarios precisos y pulsa Guardar y revisar horarios precisos. Autoriza Alarmas y recordatorios si Android lo permite, y vuelve a MOVEN para revisar el estado.', 'Android may delay approximate notifications to save battery. For more precise timing, enable Use precise times and press Save and review precise timing. Authorize Alarms and reminders if Android allows it, then return to MOVEN to check the status.')
      : platform() === 'ios'
        ? t('Los ajustes del iPhone y los modos de concentración pueden cambiar cuándo ves un aviso. Revisa Notificaciones → MOVEN y prueba un aviso con la pantalla bloqueada.', 'iPhone settings and Focus modes may change when you see an alert. Review Notifications → MOVEN and test one with the screen locked.')
        : t('La entrega depende de los permisos y ajustes del teléfono donde uses MOVEN. Revisa el estado y el diagnóstico desde ese dispositivo.', 'Delivery depends on permissions and settings on the phone where you use MOVEN. Check the status and diagnostics from that device.');
    return `<section class="card settings-card settings-faq" aria-labelledby="settings-faq-title"><h2 id="settings-faq-title">${esc(t('Preguntas frecuentes', 'Frequently asked questions'))}</h2><p class="settings-hint">${esc(t('Abre una pregunta cuando necesites ayuda.', 'Open a question whenever you need help.'))}</p><div class="settings-faq-list">
      ${question('closed', t('¿Qué hago si no llegan con la app cerrada?', 'What if notifications stop when the app is closed?'), delivery)}
      ${question('background', t('¿Tengo que dejar MOVEN abierta?', 'Do I need to keep MOVEN open?'), [background])}
      ${question('permission', t('¿Por qué no se activan las notificaciones?', 'Why can’t I enable notifications?'), [t('Activa Notificaciones en MOVEN, guarda la configuración y concede el permiso que solicite el teléfono. Si antes lo rechazaste, usa Abrir ajustes del teléfono para revisar el permiso. El estado indica si falta una autorización o hay categorías desactivadas.', 'Enable notifications in MOVEN, save your settings and grant the permission requested by your phone. If you denied it before, use Open phone settings to review permission. The status shows missing authorization or disabled categories.')])}
      ${question('test', t('¿Cómo compruebo que funcionan?', 'How do I check that they work?'), [native() ? t('Pulsa Probar aviso en 2 minutos y deja MOVEN en segundo plano con la pantalla bloqueada. La prueba es independiente de tus avisos habituales. Después revisa el estado; si hay un problema, abre Diagnóstico de los avisos y conserva su texto para revisarlo.', 'Press Test notification in 2 minutes and leave MOVEN in the background with the screen locked. The test is separate from your regular alerts. Then check the status; if there is a problem, open Notification diagnostics and keep its text for troubleshooting.') : t('Abre MOVEN en tu teléfono y usa Probar aviso en 2 minutos. La prueba no está disponible en esta vista web.', 'Open MOVEN on your phone and use Test notification in 2 minutes. The test is not available in this web view.')])}
      ${question('delay', t('¿Por qué puede llegar tarde un aviso?', 'Why might an alert arrive late?'), [delay])}
      ${question('frequency', t('¿Cómo elijo la frecuencia para registrar mi día?', 'How do I choose how often to log my day?'), [t('Activa Recordarme registrar mi día. Elige Una vez al día y su hora, o Cada cierto número de horas y una franja. El primer aviso será a la hora de inicio y se repetirá dentro de esa franja. Guarda la configuración para aplicar el cambio.', 'Enable Remind me to log my day. Choose Once a day and a time, or Every few hours and a time window. The first alert is at the start time and repeats within that window. Save settings to apply the change.')])}
      ${question('horizon', t('¿Por qué los avisos tienen una fecha límite?', 'Why does the notification schedule have an end date?'), [t('El teléfono limita la cantidad de avisos pendientes. MOVEN prioriza los próximos y renueva la programación cuando abres o usas la app. Revisa Programación hasta en el diagnóstico para conocer la fecha cubierta; una frecuencia alta puede acortarla.', 'Your phone limits the number of pending notifications. MOVEN prioritizes the nearest ones and renews the schedule when you open or use the app. Check Scheduled through in diagnostics to see the covered date; a higher frequency may shorten it.')])}
      ${question('backup', t('¿Cómo conservo mis datos al actualizar o cambiar de teléfono?', 'How do I keep my data when updating or changing phones?'), [t('Exporta un respaldo JSON o Markdown desde Exportar e importar y conserva el archivo completo. Podrás importarlo en la otra instalación. Cada teléfono guarda sus propios registros; todavía no hay sincronización automática entre dispositivos.', 'Export a JSON or Markdown backup from Export and import and keep the complete file. You can import it into the other installation. Each phone keeps its own records; there is no automatic synchronization between devices yet.')])}
    </div></section>`;
  };
  const timeField = (name, label, value, disabled = false) => `<label class="field"><span>${esc(label)}</span><input type="time" name="${name}" required ${disabled ? 'disabled' : ''} value="${esc(value)}"></label>`;
  const notificationStatus = () => {
    const status = app.nativeNotificationStatus;
    if (!native()) return '';
    const test = status?.pendingTest ? ` ${t('Hay una prueba programada; espera dos minutos con MOVEN en segundo plano.', 'A test is scheduled; wait two minutes with MOVEN in the background.')}` : '';
    if (status?.error) return t('No se pudieron comprobar todos los avisos. Revisa el estado y los permisos del teléfono.', 'Not all notifications could be verified. Check the status and your phone permissions.') + test;
    if (!app.settings.notifications.enabled) return t('Avisos habituales desactivados.', 'Regular notifications are disabled.') + test;
    if (status?.permission !== 'granted') return t('El teléfono no ha concedido el permiso de notificaciones a MOVEN.', 'Your phone has not granted MOVEN notification permission.');
    if (!status.until) return t('Comprobando avisos…', 'Checking notifications…') + test;
    const count = status.scheduled || 0;
    const delivery = platform() === 'android' && status.inexact ? ` ${t('La entrega es aproximada y Android puede retrasarla.', 'Delivery is approximate and Android may delay it.')}` : '';
    const blocked = status.blockedChannels?.length ? ` ${t('Hay categorías de avisos desactivadas en los ajustes del teléfono.', 'Some notification categories are disabled in your phone settings.')}` : '';
    const verified = status.verified === false ? t('avisos pendientes; la comprobación no ha terminado.', 'pending notifications; verification has not finished.') : t('avisos programados en el teléfono.', 'notifications scheduled on your phone.');
    return `${count} ${verified} ${t('Se renuevan al abrir o usar MOVEN.', 'They are renewed when you open or use MOVEN.')}${status.truncated ? ` ${t('Se priorizaron los próximos avisos por el límite del teléfono.', 'The nearest notifications were prioritized because of the phone limit.')}` : ''}${delivery}${blocked}${test}`;
  };
  const diagnosticText = () => {
    const status=app.nativeNotificationStatus??{};const device=status.device;
    const permission=value=>value==='granted'?t('Permitido','Allowed'):value==='denied'?t('No permitido','Not allowed'):value??'—';
    const rows=[`${t('Sistema','System')}: ${status.platform??platform()}`,`${t('Notificaciones','Notifications')}: ${permission(status.permission)}`,`${t('Avisos confirmados','Verified notifications')}: ${status.scheduled??0} / ${status.expected??0}`];
    if(platform()==='android')rows.push(`${t('Horarios precisos','Precise timing')}: ${permission(status.exactPermission)}`);
    if(device){rows.push(`${t('Teléfono','Phone')}: ${[device.manufacturer,device.model].filter(Boolean).join(' ')}`,`Android: ${device.androidVersion??device.sdkInt??'—'}`);if(typeof device.powerSaveMode==='boolean')rows.push(`${t('Ahorro de batería','Battery saver')}: ${device.powerSaveMode?t('Activo','On'):t('Inactivo','Off')}`);}
    if(status.blockedChannels?.length)rows.push(`${t('Categorías de avisos desactivadas','Disabled notification channels')}: ${status.blockedChannels.join(', ')}`);
    if(status.until)rows.push(`${t('Programación hasta','Scheduled through')}: ${status.until}`);
    if(status.error)rows.push(`${t('Problema actual','Current problem')}: ${status.error}`);
    if(status.errorCode)rows.push(`${t('Código','Code')}: ${status.errorCode}`);
    return rows.join('\n');
  };
  app.updateNotificationStatusUI = () => {
    const element = document.querySelector('#settings-native-status');
    if (element) element.textContent = notificationStatus();
    const diagnostic=document.querySelector('#settings-notification-diagnostic');
    if(diagnostic)diagnostic.textContent=diagnosticText();
  };

  app.register('settings', () => {
    const s = app.settings;
    return app.page({ title: t('Configuración', 'Settings'), subtitle: t('Haz que MOVEN se adapte a tu día.', 'Make MOVEN work for your day.'), body: `
      <form class="settings-stack" data-form="settings-save">
        ${card(t('Apariencia e idioma', 'Appearance and language'), `
          ${select('theme', t('Tema', 'Theme'), [['system', t('Como el teléfono', 'Use device setting')], ['light', t('Claro', 'Light')], ['dark', t('Oscuro', 'Dark')]], s.theme)}
          <fieldset class="settings-palettes"><legend>${esc(t('Paleta de colores', 'Color palette'))}</legend><div class="settings-palette-grid">${PALETTES.map((id,index)=>`<label class="settings-palette"><input type="radio" name="palette" value="${id}" ${s.palette===id?'checked':''}><span class="palette-swatch palette-swatch-${id}" aria-hidden="true"></span><strong>${esc(t(['Petróleo','Océano','Violeta','Atardecer'][index],['Teal','Ocean','Violet','Sunset'][index]))}</strong>${icon('check',16)}</label>`).join('')}</div><small class="settings-hint">${esc(t('Cada paleta funciona en claro y oscuro. Se aplica al guardar.', 'Every palette works in light and dark modes. Applied when saved.'))}</small></fieldset>
          ${select('language', t('Idioma', 'Language'), [['es', 'Español'], ['en', 'English']], s.language)}
        `)}
        ${card(t('Dinero y fechas', 'Money and dates'), `
          ${select('currency', t('Moneda predeterminada', 'Default currency'), CURRENCIES.map(id => [id, id]), s.currency, t('Cada movimiento conserva su moneda. Los balances se calculan por moneda, sin conversión automática.', 'Each transaction keeps its currency. Balances are separate, with no automatic conversion.'))}
          ${select('monthStartsOn', t('Mi período financiero empieza el día', 'My financial period starts on day'), Array.from({ length: 31 }, (_, index) => [index + 1, String(index + 1)]), s.monthStartsOn, t('Si ese día no existe en un mes, se usa su último día.', 'If the day is missing in a month, its last day is used.'))}
          ${select('weekStartsOn', t('La semana empieza en', 'Week starts on'), [[1, t('Lunes', 'Monday')], [0, t('Domingo', 'Sunday')], [6, t('Sábado', 'Saturday')]], s.weekStartsOn)}
        `)}
        ${card(t('Calendario', 'Calendar'), `
          ${select('calendarView', t('Vista inicial', 'Default view'), [['month', t('Mes', 'Month')], ['week', t('Semana', 'Week')], ['agenda', t('Agenda', 'Agenda')]], s.calendarView)}
          ${select('calendarSort', t('Orden de la agenda', 'Agenda sort order'), [['time', t('Por hora', 'By time')], ['type', t('Por tipo de actividad', 'By activity type')], ['title', t('Por título', 'By title')]], s.calendarSort)}
        `)}
        ${card(t('Pantalla Hoy', 'Today screen'), `<p class="settings-hint">${esc(t('Mueve u oculta los bloques que ves en tu inicio.', 'Move or hide blocks on your home screen.'))}</p><button class="btn btn-secondary" type="button" ${nav('home-settings')}>${icon('layers', 18)} ${esc(t('Personalizar Hoy', 'Customize Today'))}</button>`)}
        ${card(t('Notificaciones', 'Notifications'), `
          <p class="settings-hint">${esc(t('Elige qué quieres recordar y a qué hora.', 'Choose what to remember and when.'))}</p>
          ${check('notificationsEnabled', t('Activar notificaciones', 'Enable notifications'), s.notifications.enabled)}
          ${check('notifyReminders', t('Mis recordatorios', 'My reminders'), s.notifications.reminders)}
          ${check('notifyMedication', t('Horarios de medicación', 'Medication schedules'), s.notifications.medication)}
          ${check('notifyCalendar', t('Avisos del calendario', 'Calendar alerts'), s.notifications.calendar, t('Cada evento permite elegir sus anticipaciones y la hora de los avisos de todo el día.', 'Each event lets you choose advance alerts and an alert time for all-day events.'))}
          ${check('notifyCredit', t('Pagos de tarjeta', 'Card payments'), s.notifications.credit, t('Pilas: aviso a las 09:00 el día anterior y el día de pago, si la tarjeta tiene fecha y deuda. Revisa el monto con tu banco.', 'Alerts at 09:00 the day before and on the payment date, when the card has a date and debt. Check the amount with your bank.'))}
          ${check('notifyCapture', t('Recordarme registrar mi día', 'Remind me to log my day'), s.notifications.capture)}
          ${select('captureMode', t('Frecuencia para registrar mi día', 'Daily logging frequency'), [['daily', t('Una vez al día', 'Once a day')], ['interval', t('Cada cierto número de horas', 'Every few hours')]], s.notifications.captureMode)}
          <div class="settings-capture-section" data-capture-section="daily" ${s.notifications.captureMode === 'daily' ? '' : 'hidden'}>${timeField('captureTime', t('Hora del recordatorio diario', 'Daily reminder time'), s.notifications.captureTime, s.notifications.captureMode !== 'daily')}</div>
          <div class="settings-capture-section" data-capture-section="interval" ${s.notifications.captureMode === 'interval' ? '' : 'hidden'}>
            ${select('captureEveryHours', t('Recordarme cada', 'Remind me every'), Array.from({ length: 12 }, (_, index) => [index + 1, `${index + 1} ${index === 0 ? t('hora', 'hour') : t('horas', 'hours')}`]), s.notifications.captureEveryHours, '', s.notifications.captureMode !== 'interval')}
            <div class="settings-time-window">${timeField('captureStart', t('Desde', 'From'), s.notifications.captureStart, s.notifications.captureMode !== 'interval')}${timeField('captureEnd', t('Hasta', 'Until'), s.notifications.captureEnd, s.notifications.captureMode !== 'interval')}</div>
            <p class="settings-hint">${esc(t('El primer aviso será a la hora de inicio. Se repite dentro de esta franja; no habrá avisos fuera de ella.', 'The first notification is at the start time. It repeats inside this window; there are no notifications outside it.'))}</p>
          </div>
          ${platform() === 'android' ? `${check('exactEnabled', t('Usar horarios precisos cuando Android lo permita', 'Use precise times when Android allows it'), s.notifications.exactEnabled, t('Requiere la autorización especial Alarmas y recordatorios. Si falta, los avisos serán aproximados.', 'Requires the Alarms and reminders special permission. Without it, delivery is approximate.'))}<button class="btn btn-secondary" type="submit" name="intent" value="exact-settings">${icon('clock', 18)} ${esc(t('Guardar y revisar horarios precisos', 'Save and review precise timing'))}</button>` : ''}
          <div class="settings-notification-actions"><button class="btn btn-secondary" type="button" data-action="notification-test" ${native() ? '' : 'disabled'}>${icon('bell', 18)} ${esc(t('Probar aviso en 2 minutos', 'Test notification in 2 minutes'))}</button><button class="btn btn-secondary" type="button" data-action="notification-settings" ${native() ? '' : 'disabled'}>${esc(t('Abrir ajustes del teléfono', 'Open phone settings'))}</button></div>
          ${platform() === 'android' ? `<button class="btn btn-secondary" type="button" data-action="background-settings">${esc(t('Revisar actividad en segundo plano', 'Review background activity'))}</button>` : ''}
          ${platform() === 'ios' ? `<p class="settings-hint">${esc(t('iPhone limita los avisos pendientes; MOVEN prepara los más próximos y los renueva al abrirse.', 'iPhone limits pending notifications; MOVEN prepares the nearest ones and renews them when opened.'))}</p>` : ''}
          <p id="settings-native-status" class="settings-hint" role="status">${esc(notificationStatus())}</p>
          ${native()?`<details class="settings-delivery-help"><summary>${esc(t('Diagnóstico de los avisos','Notification diagnostics'))}</summary><pre id="settings-notification-diagnostic" class="settings-diagnostic">${esc(diagnosticText())}</pre></details>`:''}
        `)}
        ${platform() === 'ios' ? '' : card(t('Widget de Android', 'Android widget'), `
          <p class="settings-hint">${esc(t('Un resumen de Hoy en la pantalla de inicio de tu teléfono.', "Today's summary on your phone's home screen."))}</p>
          ${check('widgetBalance', t('Mostrar balance', 'Show balance'), s.widget.showBalance)}
          ${check('widgetHabits', t('Mostrar hábitos', 'Show habits'), s.widget.showHabits)}
          ${check('widgetReminder', t('Mostrar próximo recordatorio', 'Show next reminder'), s.widget.showReminder)}
          ${check('widgetMedication', t('Mostrar medicación y cuidados', 'Show medication and care'), s.widget.showMedication)}
          ${check('widgetActivity', t('Mostrar actividad y nutrición', 'Show activity and nutrition'), s.widget.showActivity)}
          <button class="btn btn-secondary" type="submit" name="intent" value="widget">${icon('grid', 18)} ${esc(t('Guardar y añadir widget', 'Save and add widget'))}</button>
          <button class="btn btn-secondary" type="submit" name="intent" value="quick-widget">${icon('plus', 18)} ${esc(t('Guardar y añadir botón + de 1×1', 'Save and add 1×1 + button'))}</button>
        `)}
        ${card(t('Tus datos', 'Your data'), `<button type="button" class="btn btn-secondary" ${nav('catch-up')}>${icon('history',18)} ${t('Ponerme al día e importar registros','Catch up and import records')}</button><p class="settings-hint">${esc(t('Exporta todo y restaura tus registros desde una copia.', 'Export everything and restore your records from a backup.'))}</p><button class="btn btn-secondary" type="button" ${nav('data-transfer')}>${icon('copy', 18)} ${esc(t('Exportar e importar', 'Export and import'))}</button><button class="btn btn-danger" type="button" ${nav('reset-data')}>${icon('trash', 18)} ${esc(t('Restablecer toda la app', 'Reset the whole app'))}</button>`)}
        ${card(t('Conoce MOVEN', 'Get to know MOVEN'), `<p class="settings-hint">${esc(t('Un recorrido breve por tus módulos, los registros rápidos y las opciones para cuidar tus datos.', 'A short tour of your modules, quick logging and the tools for looking after your data.'))}</p><button class="btn btn-secondary" type="button" data-action="tour-start">${icon('sparkle',18)} ${esc(t('Iniciar tutorial', 'Start tutorial'))}</button>`)}
        ${frequentlyAskedQuestions()}
        <div class="form-actions"><button class="btn btn-secondary" type="button" data-action="back">${esc(t('Cancelar', 'Cancel'))}</button><button class="btn btn-primary" type="submit">${esc(t('Guardar configuración', 'Save settings'))}</button></div>
      </form>` });
  });

  app.form('settings-save', async (data, form) => {
    const captureMode = data.get('captureMode') ?? app.settings.notifications.captureMode;
    const captureStart = data.get('captureStart') ?? app.settings.notifications.captureStart;
    const captureEnd = data.get('captureEnd') ?? app.settings.notifications.captureEnd;
    const endInput = form.querySelector('[name="captureEnd"]');
    endInput?.setCustomValidity('');
    if (captureMode === 'interval' && captureEnd <= captureStart) {
      const message = t('La hora final debe ser posterior a la hora de inicio.', 'The end time must be later than the start time.');
      endInput?.setCustomValidity(message);
      endInput?.reportValidity();
      app.toast(message);
      return;
    }
    const button = form.querySelector('button[type=submit]:focus');
    form.querySelectorAll('button[type=submit]').forEach(item => { item.disabled = true; });
    try {
      const next = normalizeSettings({ ...app.settings,
        theme: data.get('theme'), palette: data.get('palette') ?? app.settings.palette, language: data.get('language'), currency: data.get('currency'),
        monthStartsOn: Number(data.get('monthStartsOn')), weekStartsOn: Number(data.get('weekStartsOn')),
        calendarView: data.get('calendarView'), calendarSort: data.get('calendarSort'),
        notifications: { enabled: data.has('notificationsEnabled'), reminders: data.has('notifyReminders'), medication: data.has('notifyMedication'), calendar: data.has('notifyCalendar'), credit: data.has('notifyCredit'), capture: data.has('notifyCapture'), captureTime: data.get('captureTime') ?? app.settings.notifications.captureTime, captureMode, captureEveryHours: Number(data.get('captureEveryHours') ?? app.settings.notifications.captureEveryHours), captureStart, captureEnd, exactEnabled: platform() === 'android' ? data.has('exactEnabled') : app.settings.notifications.exactEnabled },
        widget: platform() === 'ios' ? { ...app.settings.widget } : { showBalance: data.has('widgetBalance'), showHabits: data.has('widgetHabits'), showReminder: data.has('widgetReminder'), showMedication: data.has('widgetMedication'), showActivity: data.has('widgetActivity') },
      });
      const wantsNotifications = next.notifications.enabled && app.nativeNotificationStatus?.permission !== 'granted';
      if (wantsNotifications) {
        const granted = await app.nativeNotificationsEnable?.();
        if (!granted) next.notifications.enabled = false;
      }
      const saved = await app.commitState({ ...app.state, settings: next }, next.language === 'en' ? 'Settings saved' : 'Configuración guardada');
      if (saved && data.get('intent') === 'widget') await app.requestWidgetPin?.('full');
      if (saved && data.get('intent') === 'quick-widget') await app.requestWidgetPin?.('quick');
      if (saved && data.get('intent') === 'exact-settings') await app.openExactNotificationSettings?.();
      if (saved && wantsNotifications && !next.notifications.enabled) app.toast(t('No se pudieron activar los avisos. Revisa el permiso de notificaciones.', 'Notifications could not be enabled. Check notification permission.'));
    } finally {
      if (form.isConnected) form.querySelectorAll('button[type=submit]').forEach(item => { item.disabled = false; });
      button?.focus?.();
    }
  });

  const deviceAction = (name, method) => app.action(name, async (_, button) => {
    if (!native()) return;
    if (button) button.disabled = true;
    try { await app[method]?.(); }
    catch { app.toast(t('No se pudo completar la acción. Vuelve a intentarlo desde el teléfono.', 'The action could not be completed. Try again on your phone.')); }
    finally { if (button?.isConnected !== false && button) button.disabled = false; app.updateNotificationStatusUI(); }
  });
  deviceAction('notification-test', 'testNotification');
  deviceAction('notification-settings', 'openNotificationSettings');
  deviceAction('background-settings', 'openAppSettings');
  if (typeof document !== 'undefined') document.addEventListener('change', ({ target }) => {
    if (target?.name !== 'captureMode' || target.form?.dataset?.form !== 'settings-save') return;
    for (const section of target.form.querySelectorAll('[data-capture-section]')) {
      section.hidden = section.dataset.captureSection !== target.value;
      for (const field of section.querySelectorAll('input, select')) { field.disabled = section.hidden; field.setCustomValidity(''); }
    }
  });
  if (typeof document !== 'undefined') document.addEventListener('input', ({ target }) => {
    if (target?.form?.dataset?.form === 'settings-reset' && target.name === 'confirmation') target.setCustomValidity('');
    if (target?.form?.dataset?.form === 'settings-save' && ['captureStart', 'captureEnd'].includes(target.name)) target.form.querySelector('[name="captureEnd"]')?.setCustomValidity('');
  });

  app.register('reset-data', () => app.page({ title: t('Restablecer toda la app', 'Reset the whole app'), back: true, subtitle: t('Volver a MOVEN vacía y con sus ajustes iniciales.', 'Return MOVEN to empty lists and default settings.'), body: `<section class="card settings-card settings-reset-card" aria-labelledby="settings-reset-title"><h2 id="settings-reset-title">${esc(t('Se borrarán tus datos de esta instalación', 'Your data on this installation will be deleted'))}</h2><p>${esc(t('Esto elimina cuentas, movimientos, rutinas, sesiones, comidas, hábitos, medicación, recordatorios, eventos y notas. También restablece tus ajustes y retira los avisos programados de MOVEN.', 'This deletes accounts, transactions, routines, workouts, meals, habits, medication, reminders, events and notes. It also resets your settings and removes MOVEN scheduled notifications.'))}</p><p class="settings-hint">${esc(t('Exporta una copia si quieres conservar tus registros. La app volverá vacía, sin ejemplos de demostración. Esta acción no se puede deshacer desde MOVEN.', 'Export a backup if you want to keep your records. The app will return empty, without demo records. This action cannot be undone in MOVEN.'))}</p><button class="btn btn-secondary" type="button" ${nav('data-transfer')}>${icon('copy', 18)} ${esc(t('Exportar antes de borrar', 'Export before deleting'))}</button><form data-form="settings-reset"><label class="field"><span>${esc(t('Escribe BORRAR para confirmar', 'Type RESET to confirm'))}</span><input name="confirmation" required autocomplete="off" autocapitalize="characters" spellcheck="false" aria-describedby="settings-reset-help"></label><small id="settings-reset-help" class="settings-hint">${esc(t('Solo se borrarán los registros de la app que estás usando.', 'Only the records in the app you are currently using will be deleted.'))}</small><div class="form-actions"><button class="btn btn-secondary" type="button" data-action="back">${esc(t('Cancelar', 'Cancel'))}</button><button class="btn btn-danger" type="submit">${esc(t('Borrar todo y restablecer', 'Delete everything and reset'))}</button></div></form></section>` }));
  app.form('settings-reset', async (data, form) => {
    if (resetting) return;
    const expected = t('BORRAR', 'RESET');
    const input = form.querySelector('[name="confirmation"]');
    input?.setCustomValidity('');
    if (String(data.get('confirmation') ?? '').trim() !== expected) {
      const message = t('Escribe BORRAR exactamente para confirmar.', 'Type RESET exactly to confirm.');
      input?.setCustomValidity(message); input?.reportValidity(); app.toast(message); return;
    }
    resetting = true;
    form.querySelectorAll('button').forEach(button => { button.disabled = true; });
    try {
      const reset = await app.resetAllData?.();
      if (reset === true) {
        app.go('today', {}, { tab: true });
        app.toast(t('MOVEN se ha restablecido', 'MOVEN has been reset'));
      } else app.toast(t('No se pudo restablecer MOVEN. Revisa el aviso y vuelve a intentarlo.', 'MOVEN could not be reset. Check the message and try again.'));
    } catch { app.toast(t('No se pudo restablecer MOVEN. Vuelve a intentarlo.', 'MOVEN could not be reset. Try again.')); }
    finally { resetting = false; if (form.isConnected !== false) form.querySelectorAll('button').forEach(button => { button.disabled = false; }); }
  });

  app.register('home-settings', () => app.page({ title: t('Personalizar Hoy', 'Customize Today'), subtitle: t('Ordena los bloques y elige cuáles mostrar.', 'Reorder the blocks and choose which ones to show.'), body: `<div class="settings-stack"><div class="list-card">${app.settings.homeOrder.map((id, index) => {
    const label = t(...homeSectionNames[id]);
    const hidden = app.settings.hiddenHomeSections.includes(id);
    return `<div class="settings-order-row ${hidden ? 'is-hidden' : ''}"><span class="row-copy"><strong>${esc(label)}</strong><small>${esc(hidden ? t('Oculto', 'Hidden') : t('Visible', 'Visible'))}</small></span><div class="settings-order-actions"><button class="icon-btn" type="button" data-action="home-move" data-id="${id}" data-step="-1" ${index === 0 ? 'disabled' : ''} aria-label="${esc(t('Subir', 'Move up') + ': ' + label)}">${icon('arrow-up', 18)}</button><button class="icon-btn" type="button" data-action="home-move" data-id="${id}" data-step="1" ${index === HOME_SECTIONS.length - 1 ? 'disabled' : ''} aria-label="${esc(t('Bajar', 'Move down') + ': ' + label)}">${icon('arrow-down', 18)}</button><button class="icon-btn" type="button" data-action="home-visibility" data-id="${id}" aria-pressed="${!hidden}" aria-label="${esc((hidden ? t('Mostrar', 'Show') : t('Ocultar', 'Hide')) + ': ' + label)}">${icon(hidden ? 'plus' : 'check', 18)}</button></div></div>`;
  }).join('')}</div><button class="btn btn-secondary" type="button" data-action="home-reset">${esc(t('Restablecer orden y visibilidad', 'Reset order and visibility'))}</button></div>` }));
  app.action('home-move', ({ id, step }) => app.commitState({ ...app.state, settings: moveHomeSection(app.settings, id, Number(step)) }, t('Orden guardado', 'Order saved')));
  app.action('home-visibility', ({ id }) => {
    if (!HOME_SECTIONS.includes(id)) return;
    const s = normalizeSettings(app.settings);
    s.hiddenHomeSections = s.hiddenHomeSections.includes(id) ? s.hiddenHomeSections.filter(value => value !== id) : [...s.hiddenHomeSections, id];
    return app.commitState({ ...app.state, settings: s }, t('Inicio actualizado', 'Home screen updated'));
  });
  app.action('home-reset', () => app.commitState({ ...app.state, settings: { ...app.settings, homeOrder: [...HOME_SECTIONS], hiddenHomeSections: [] } }, t('Inicio restablecido', 'Home screen reset')));
}
