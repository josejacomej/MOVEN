import { Capacitor, registerPlugin } from '@capacitor/core';
import { App as NativeApp } from '@capacitor/app';
import { LocalNotifications } from '@capacitor/local-notifications';
import { Filesystem, Directory, Encoding } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { buildNotificationPlan, ownsNotification, shouldDismissDelivered, deepLinkDestination } from './notification-schedule.js';

const Widget = registerPlugin('MovenWidget');
const SystemBars = registerPlugin('SystemBars');

export function registerNativeFeatures(app) {
  const android = Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
  const t = (es, en) => app.t ? app.t(es, en) : app.settings?.language === 'en' ? en : es;
  let queue = Promise.resolve();
  const status = { supported: android, permission: android ? 'prompt' : 'unavailable', scheduled: 0, until: '', truncated: false, error: '' };
  app.nativeNotificationStatus = status;
  app.nativeNotificationsSupported = android;
  app.applyNativeAppearance = theme => {
    if (android) void SystemBars.setStyle({ style: theme === 'dark' ? 'DARK' : 'LIGHT' }).catch(() => {});
  };
  const navigate = route => {
    if (route === 'capture') app.openCapture?.();
    else if (route) app.go(route, {}, { tab: route === 'today' });
  };

  app.requestNotificationPermission = app.nativeNotificationsEnable = async () => {
    if (!android) {
      app.toast?.(t('Los avisos programados requieren la app Android.', 'Scheduled alerts require the Android app.'));
      return false;
    }
    try {
      // Called only by the explicit Enable button, never by launch, render, save or resume.
      let permission = await LocalNotifications.checkPermissions();
      if (permission.display !== 'granted') permission = await LocalNotifications.requestPermissions();
      status.permission = permission.display;
      status.error = '';
      return permission.display === 'granted';
    } catch (error) {
      status.error = error?.message || 'permission';
      app.toast?.(t('No se pudo solicitar el permiso de notificaciones.', 'Could not request notification permission.'));
      return false;
    }
  };

  const sync = async () => {
    if (!android) return status;
    // Refresh from persisted state after app.save has completed; widget only reads preferences.
    await Widget.refresh().catch(() => {});
    const permission = await LocalNotifications.checkPermissions();
    status.permission = permission.display;
    const plan = buildNotificationPlan(app.state, app.settings ?? app.state.settings, new Date(), { permission: permission.display });
    const pending = await LocalNotifications.getPending();
    const desired = new Set(plan.notifications.map(notification => notification.id));
    const obsolete = pending.notifications.filter(ownsNotification).filter(notification => !desired.has(notification.id)).map(({ id }) => ({ id }));
    if (obsolete.length) await LocalNotifications.cancel({ notifications: obsolete });
    const delivered = await LocalNotifications.getDeliveredNotifications();
    const dismissed = delivered.notifications.filter(notification => shouldDismissDelivered(notification, app.state, app.settings ?? app.state.settings));
    if (dismissed.length) await LocalNotifications.removeDeliveredNotifications({ notifications: dismissed });
    const existing = new Set(pending.notifications.map(notification => notification.id));
    const added = plan.notifications.filter(notification => !existing.has(notification.id));
    if (plan.notifications.length) {
      for (const [id, name, importance] of [
        ['reminders', t('Recordatorios', 'Reminders'), 3], ['medication', t('Medicación', 'Medication'), 4], ['capture', t('Registrar el día', 'Record your day'), 3],
      ]) await LocalNotifications.createChannel({ id: `moven-${id}`, name, importance, visibility: 0, vibration: true });
      // Keep bridge payloads small for unusually large medication plans.
      for (let index = 0; index < added.length; index += 60) await LocalNotifications.schedule({ notifications: added.slice(index, index + 60) });
    }
    Object.assign(status, { scheduled: plan.notifications.length, until: plan.until, truncated: plan.truncated, error: '' });
    app.updateNotificationStatusUI?.();
    return status;
  };
  app.syncNativeFeatures = () => {
    const result = queue.then(sync).catch(error => {
      status.error = error?.message || 'sync';
      app.updateNotificationStatusUI?.();
      return status;
    });
    queue = result;
    return result;
  };

  app.requestWidgetPin = async (kind = 'full') => {
    kind = kind === 'quick' ? 'quick' : 'full';
    const name = kind === 'quick' ? t('MOVEN Registrar', 'MOVEN Record') : t('MOVEN Hoy', 'MOVEN Today');
    if (!android) {
      app.toast?.(t('Añade los widgets desde MOVEN en tu teléfono Android.', 'Add widgets from MOVEN on your Android phone.'));
      return false;
    }
    try {
      const result = await Widget.requestPin({ kind });
      app.toast?.(result.supported
        ? t('Confirma el widget en el inicio de Android.', 'Confirm the widget on your Android home screen.')
        : t(`Mantén pulsado el inicio de Android y busca Widgets → ${name}.`, `Long-press your Android home screen and find Widgets → ${name}.`));
      return !!result.supported;
    } catch {
      app.toast?.(t(`Añade ${name} desde el selector de widgets de Android.`, `Add ${name} using the Android widget picker.`));
      return false;
    }
  };

  app.writeExport = async ({ name, text, mime = 'application/json' }) => {
    const safeName = String(name).replace(/[^\p{L}\p{N}._-]/gu, '_').slice(0, 150) || 'moven-export.json';
    if (android) {
      // App cache is private and shareable through the existing FileProvider; no storage permission.
      const result = await Filesystem.writeFile({ path: `exports/${safeName}`, data: text, directory: Directory.Cache, encoding: Encoding.UTF8, recursive: true });
      await Share.share({ title: safeName, files: [result.uri], dialogTitle: t('Guardar o compartir copia', 'Save or share backup') });
      return true;
    }
    const url = URL.createObjectURL(new Blob([text], { type: mime }));
    const link = document.createElement('a');
    link.href = url;
    link.download = safeName;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
    return true;
  };

  if (android) {
    NativeApp.addListener('appStateChange', ({ isActive }) => { if (isActive) void app.syncNativeFeatures(); });
    NativeApp.addListener('appUrlOpen', ({ url }) => navigate(deepLinkDestination(url)));
    NativeApp.getLaunchUrl().then(result => navigate(deepLinkDestination(result?.url))).catch(() => {});
    LocalNotifications.addListener('localNotificationActionPerformed', ({ notification }) => {
      if (ownsNotification(notification)) navigate(notification.extra?.route);
    });
  }
  return { supported: android, status, sync: app.syncNativeFeatures };
}
