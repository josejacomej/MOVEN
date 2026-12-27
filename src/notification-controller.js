import { buildNotificationPlan, ownsNotification, shouldDismissDelivered, NOTIFICATION_OWNER } from './notification-schedule.js';

// Reserved by notification-schedule so a diagnostic never replaces a real reminder.
export const TEST_NOTIFICATION_ID = 1999999999;
export const isTestNotification = notification => notification?.id === TEST_NOTIFICATION_ID || notification?.extra?.kind === 'test';
const list = result => Array.isArray(result?.notifications) ? result.notifications : [];
const message = error => String(error?.message || error || 'notification-sync');

/** Coordinates the OS notification plugin. No JavaScript timer delivers notifications. */
export function createNotificationController({ notifications, device, platform, getState, getSettings, now = () => new Date(), onStatus = () => {}, planBuilder = buildNotificationPlan, shouldSync = () => true }) {
  const native = platform === 'android' || platform === 'ios';
  const status = {
    supported: native, platform, permission: native ? 'prompt' : 'unavailable', exactPermission: 'unavailable',
    scheduled: 0, expected: 0, until: '', truncated: false, verified: false, inexact: false,
    blockedChannels: [], pendingTest: false, testAt: '', error: '', errorCode: '', lastError: '', lastChecked: '', device: null,
  };
  let queue = Promise.resolve();
  const emit = () => { onStatus(status); return status; };
  const t = (es, en) => getSettings()?.language === 'en' ? en : es;
  const fail = error => {
    status.error = message(error);
    status.errorCode = String(error?.code || 'notification-sync');
    status.lastError = status.error;
    status.verified = false;
    return emit();
  };
  const serial = operation => {
    const run = queue.then(operation);
    queue = run.catch(() => {});
    return run;
  };

  async function readPermissions() {
    if (!native) return status;
    status.permission = (await notifications.checkPermissions()).display;
    if (status.permission === 'granted' && notifications.areEnabled) {
      const enabled = await notifications.areEnabled();
      if (enabled?.value === false) status.permission = 'denied';
    }
    if (platform === 'android') {
      // A read never opens the special access screen. Its button is the only request path.
      status.exactPermission = (await notifications.checkExactNotificationSetting()).exact_alarm;
      if (device?.getStatus) {
        try { status.device = await device.getStatus(); } catch { status.device = null; }
      }
    }
    status.inexact = platform === 'android' && !(getSettings()?.notifications?.exactEnabled && status.exactPermission === 'granted');
    return status;
  }

  async function channels() {
    if (platform !== 'android') { status.blockedChannels = []; return; }
    for (const [id, es, en, importance] of [
      ['reminders', 'Recordatorios', 'Reminders', 3], ['medication', 'Medicación', 'Medication', 4], ['calendar', 'Calendario', 'Calendar', 3],
      ['credit', 'Pagos de tarjeta', 'Card payments', 3],
      ['capture', 'Registrar el día', 'Record your day', 3], ['test', 'Prueba de avisos', 'Notification test', 4],
    ]) {
      await notifications.createChannel({ id: `moven-${id}`, name: t(es, en), importance, visibility: 0, vibration: true });
    }
    const current = await notifications.listChannels();
    status.blockedChannels = (current?.channels ?? []).filter(channel => channel.id?.startsWith('moven-') && channel.importance === 0).map(channel => channel.id);
  }

  async function sync() {
    if (!native || !shouldSync()) return emit();
    try {
      await readPermissions();
      const state = getState();
      const settings = getSettings();
      const plan = planBuilder(state, settings, now(), {
        platform, permission: status.permission, exactPermission: status.exactPermission,
        maximum: platform === 'ios' ? 63 : 450,
      });
      Object.assign(status, { until: plan.until, truncated: !!plan.truncated, expected: plan.notifications.length, scheduled: 0, error: '', errorCode: '', verified: false });
      const before = list(await notifications.getPending());
      const desired = new Set(plan.notifications.map(notification => notification.id));
      const obsolete = before.filter(ownsNotification).filter(notification => !isTestNotification(notification) && !desired.has(notification.id));
      if (obsolete.length) await notifications.cancel({ notifications: obsolete.map(({ id }) => ({ id })) });
      const delivered = list(await notifications.getDeliveredNotifications());
      const dismissed = delivered.filter(notification => !isTestNotification(notification) && shouldDismissDelivered(notification, state, settings));
      if (dismissed.length) await notifications.removeDeliveredNotifications({ notifications: dismissed });
      if (plan.notifications.length && status.permission === 'granted') await channels();
      const existing = new Set(before.map(notification => notification.id));
      const added = plan.notifications.filter(notification => !existing.has(notification.id));
      let scheduleError;
      for (let index = 0; index < added.length; index += 30) {
        try {
          const batch = added.slice(index, index + 30);
          const result = await notifications.schedule({ notifications: batch });
          if (result?.warning) {
            status.inexact = true;
            status.lastError = message(result.warning);
          }
        } catch (error) { scheduleError = error; break; }
      }
      // The old integration reported the plan length even after partial OS scheduling.
      const after = list(await notifications.getPending());
      const actual = new Set(after.map(notification => notification.id));
      status.scheduled = plan.notifications.filter(notification => actual.has(notification.id)).length;
      status.verified = status.scheduled === plan.notifications.length && !scheduleError;
      const pendingTest = after.find(isTestNotification);
      status.pendingTest = !!pendingTest;
      const testDate = pendingTest?.schedule?.at ? new Date(pendingTest.schedule.at) : null;
      status.testAt = testDate && Number.isFinite(testDate.valueOf()) ? testDate.toISOString() : status.pendingTest ? status.testAt : '';
      status.lastChecked = now().toISOString();
      if (scheduleError) return fail(scheduleError);
      if (!status.verified) return fail(Object.assign(new Error(t('El teléfono no confirmó todos los avisos. Vuelve a sincronizar.', 'The phone did not confirm all alerts. Sync again.')), { code: 'schedule-verification' }));
      return emit();
    } catch (error) { return fail(error); }
  }

  async function requestPermission() {
    if (!native) return false;
    try {
      let permission = await notifications.checkPermissions();
      if (permission.display !== 'granted') permission = await notifications.requestPermissions();
      status.permission = permission.display;
      await readPermissions();
      status.error = ''; status.errorCode = '';
      emit();
      return status.permission === 'granted';
    } catch (error) { fail(error); return false; }
  }

  async function test() {
    if (!native) return false;
    if (!await requestPermission()) return false;
    return serial(async () => {
      try {
        await readPermissions();
        await channels();
        if (status.blockedChannels.includes('moven-test')) throw new Error(t('El canal de prueba está desactivado en Android. Ábrelo en Ajustes de notificaciones.', 'The test channel is disabled in Android. Open notification settings.'));
        const at = new Date(now().getTime() + 120000);
        const exact = platform === 'android' && getSettings()?.notifications?.exactEnabled && status.exactPermission === 'granted';
        const notification = {
          id: TEST_NOTIFICATION_ID, title: t('MOVEN · Prueba de avisos', 'MOVEN · Notification test'),
          body: t('Esta prueba se programó en el teléfono. Puedes revisarla con MOVEN en segundo plano.', 'This test was scheduled on your phone. You can check it with MOVEN in the background.'),
          schedule: { at, allowWhileIdle: true }, isExactNotification: !!exact, isExactMandatory: false,
          channelId: 'moven-test', smallIcon: 'ic_stat_moven',
          extra: { owner: NOTIFICATION_OWNER, kind: 'test', key: 'diagnostic-test', route: 'today' },
        };
        if (platform === 'ios') {
          delete notification.channelId; delete notification.smallIcon;
          delete notification.isExactNotification; delete notification.isExactMandatory;
          notification.schedule = { at };
        }
        await notifications.schedule({ notifications: [notification] });
        const pending = list(await notifications.getPending());
        status.pendingTest = pending.some(isTestNotification);
        status.testAt = status.pendingTest ? at.toISOString() : '';
        if (!status.pendingTest) throw new Error(t('El teléfono no confirmó el aviso de prueba.', 'The phone did not confirm the test notification.'));
        status.error = ''; status.errorCode = '';
        emit();
        return true;
      } catch (error) { fail(error); return false; }
    });
  }

  async function clear() {
    if (!native) return true;
    return serial(async () => {
      try {
        const pending = list(await notifications.getPending()).filter(ownsNotification);
        if (pending.length) await notifications.cancel({ notifications: pending.map(({ id }) => ({ id })) });
        const delivered = list(await notifications.getDeliveredNotifications()).filter(ownsNotification);
        if (delivered.length) await notifications.removeDeliveredNotifications({ notifications: delivered });
        const stillPending = list(await notifications.getPending()).filter(ownsNotification);
        if (stillPending.length) throw new Error(t('Quedan avisos de MOVEN por cancelar.', 'Some MOVEN notifications could not be cancelled.'));
        Object.assign(status, { scheduled: 0, expected: 0, pendingTest: false, testAt: '', verified: true, error: '', errorCode: '' });
        emit();
        return true;
      } catch (error) { fail(error); return false; }
    });
  }

  return { status, sync: () => serial(sync), readPermissions, requestPermission, test, clear, fail };
}
