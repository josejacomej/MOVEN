import { CURRENCIES, HOME_SECTIONS, normalizeSettings, moveHomeSection } from './preferences.js';

export const homeSectionNames = {
  attention: ['Por atender', 'Needs attention'], money: ['Dinero', 'Money'], gym: ['Próxima rutina', 'Next workout'],
  nutrition: ['Siguiente comida', 'Next meal'], agenda: ['Agenda de hoy', "Today's agenda"], fit: ['Vida Fit', 'Fit Life'],
  completed: ['Hábitos completados', 'Completed habits'],
  progress: ['Tu progreso', 'Your progress'],
};

export function registerSettings(app) {
  const { esc, icon, nav } = app;
  const t = (es, en) => app.t(es, en);
  const options = (items, value) => items.map(([id, label]) => `<option value="${esc(id)}" ${id === value ? 'selected' : ''}>${esc(label)}</option>`).join('');
  const select = (name, label, items, value, help = '') => `<label class="field"><span>${esc(label)}</span><select name="${name}">${options(items, value)}</select>${help ? `<small>${esc(help)}</small>` : ''}</label>`;
  const check = (name, label, checked, help = '') => `<label class="settings-check"><input type="checkbox" name="${name}" ${checked ? 'checked' : ''}><span><strong>${esc(label)}</strong>${help ? `<small>${esc(help)}</small>` : ''}</span></label>`;
  const card = (title, body, description = '') => `<section class="card settings-card"><h2>${esc(title)}</h2>${description ? `<p class="settings-hint">${esc(description)}</p>` : ''}${body}</section>`;
  const notificationStatus = () => {
    const status = app.nativeNotificationStatus;
    if (!app.isNative) return '';
    if (!app.settings.notifications.enabled) return t('Avisos desactivados.', 'Notifications are disabled.');
    if (status?.error) return t('No se pudieron programar los avisos. Revisa los permisos de MOVEN en Android y vuelve a abrir la app.', 'Notifications could not be scheduled. Check MOVEN permissions in Android and reopen the app.');
    if (status?.permission !== 'granted') return t('Falta el permiso de notificaciones de Android.', 'Android notification permission is missing.');
    if (!status.until) return t('Comprobando avisos…', 'Checking notifications…');
    const count = status.scheduled || 0;
    return `${count} ${t('avisos programados. Las tomas y el registro diario se preparan para los próximos 90 días y se renuevan al usar MOVEN.', 'notifications scheduled. Doses and daily logging are prepared for the next 90 days and renewed when you use MOVEN.')}${status.truncated ? ' ' + t('Se priorizaron los 450 avisos más próximos.', 'The nearest 450 notifications were prioritized.') : ''}`;
  };
  app.updateNotificationStatusUI = () => {
    const element = document.querySelector('#settings-native-status');
    if (element) element.textContent = notificationStatus();
  };

  app.register('settings', () => {
    const s = app.settings;
    return app.page({ title: t('Configuración', 'Settings'), subtitle: t('Haz que MOVEN se adapte a tu día.', 'Make MOVEN work for your day.'), body: `
      <form class="settings-stack" data-form="settings-save">
        ${card(t('Apariencia e idioma', 'Appearance and language'), `
          ${select('theme', t('Tema', 'Theme'), [['system', t('Como el teléfono', 'Use device setting')], ['light', t('Claro', 'Light')], ['dark', t('Oscuro', 'Dark')]], s.theme)}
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
          ${check('notifyCapture', t('Recordarme registrar mi día', 'Remind me to log my day'), s.notifications.capture)}
          <label class="field"><span>${esc(t('Hora del recordatorio diario', 'Daily reminder time'))}</span><input type="time" name="captureTime" required value="${esc(s.notifications.captureTime)}"></label>
          <p id="settings-native-status" class="settings-hint" role="status">${esc(notificationStatus())}</p>
        `)}
        ${card(t('Widget de Android', 'Android widget'), `
          <p class="settings-hint">${esc(t('Un resumen de Hoy en la pantalla de inicio de tu teléfono.', "Today's summary on your phone's home screen."))}</p>
          ${check('widgetBalance', t('Mostrar balance', 'Show balance'), s.widget.showBalance)}
          ${check('widgetHabits', t('Mostrar hábitos', 'Show habits'), s.widget.showHabits)}
          ${check('widgetReminder', t('Mostrar próximo recordatorio', 'Show next reminder'), s.widget.showReminder)}
          ${check('widgetMedication', t('Mostrar medicación y cuidados', 'Show medication and care'), s.widget.showMedication)}
          ${check('widgetActivity', t('Mostrar actividad y nutrición', 'Show activity and nutrition'), s.widget.showActivity)}
          <button class="btn btn-secondary" type="submit" name="intent" value="widget">${icon('grid', 18)} ${esc(t('Guardar y añadir widget', 'Save and add widget'))}</button>
          <button class="btn btn-secondary" type="submit" name="intent" value="quick-widget">${icon('plus', 18)} ${esc(t('Guardar y añadir botón + de 1×1', 'Save and add 1×1 + button'))}</button>
        `)}
        ${card(t('Tus datos', 'Your data'), `<p class="settings-hint">${esc(t('Exporta todo y restaura tus registros desde una copia.', 'Export everything and restore your records from a backup.'))}</p><button class="btn btn-secondary" type="button" ${nav('data-transfer')}>${icon('copy', 18)} ${esc(t('Exportar e importar', 'Export and import'))}</button>`)}
        <div class="form-actions"><button class="btn btn-secondary" type="button" data-action="back">${esc(t('Cancelar', 'Cancel'))}</button><button class="btn btn-primary" type="submit">${esc(t('Guardar configuración', 'Save settings'))}</button></div>
      </form>` });
  });

  app.form('settings-save', async (data, form) => {
    const button = form.querySelector('button[type=submit]:focus');
    form.querySelectorAll('button[type=submit]').forEach(item => { item.disabled = true; });
    try {
      const next = normalizeSettings({ ...app.settings,
        theme: data.get('theme'), language: data.get('language'), currency: data.get('currency'),
        monthStartsOn: Number(data.get('monthStartsOn')), weekStartsOn: Number(data.get('weekStartsOn')),
        calendarView: data.get('calendarView'), calendarSort: data.get('calendarSort'),
        notifications: { enabled: data.has('notificationsEnabled'), reminders: data.has('notifyReminders'), medication: data.has('notifyMedication'), capture: data.has('notifyCapture'), captureTime: data.get('captureTime') },
        widget: { showBalance: data.has('widgetBalance'), showHabits: data.has('widgetHabits'), showReminder: data.has('widgetReminder'), showMedication: data.has('widgetMedication'), showActivity: data.has('widgetActivity') },
      });
      const wantsNotifications = next.notifications.enabled && app.nativeNotificationStatus?.permission !== 'granted';
      if (wantsNotifications) {
        const granted = await app.nativeNotificationsEnable?.();
        if (!granted) next.notifications.enabled = false;
      }
      const saved = await app.commitState({ ...app.state, settings: next }, next.language === 'en' ? 'Settings saved' : 'Configuración guardada');
      if (saved && data.get('intent') === 'widget') await app.requestWidgetPin?.('full');
      if (saved && data.get('intent') === 'quick-widget') await app.requestWidgetPin?.('quick');
      if (saved && wantsNotifications && !next.notifications.enabled) app.toast(t('No se pudieron activar los avisos. Revisa el permiso de notificaciones.', 'Notifications could not be enabled. Check notification permission.'));
    } finally {
      if (form.isConnected) form.querySelectorAll('button[type=submit]').forEach(item => { item.disabled = false; });
      button?.focus?.();
    }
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
