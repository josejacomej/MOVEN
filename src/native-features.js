import { Capacitor, registerPlugin } from '@capacitor/core';
import { App as NativeApp } from '@capacitor/app';
import { LocalNotifications } from '@capacitor/local-notifications';
import { Filesystem, Directory, Encoding } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { ownsNotification, deepLinkDestination } from './notification-schedule.js';
import { createNotificationController, isTestNotification } from './notification-controller.js';

const Widget = registerPlugin('MovenWidget');
const SystemBars = registerPlugin('SystemBars');
const Device = registerPlugin('MovenDevice');

export function registerNativeFeatures(app) {
  const platform = Capacitor.isNativePlatform() ? Capacitor.getPlatform() : 'web';
  const android = platform === 'android';
  const native = android || platform === 'ios';
  const t = (es, en) => app.t ? app.t(es, en) : app.settings?.language === 'en' ? en : es;
  const controller = createNotificationController({
    notifications: LocalNotifications, device: android ? Device : null, platform,
    getState: () => app.state, getSettings: () => app.settings ?? app.state.settings,
    onStatus: () => app.updateNotificationStatusUI?.(),
    shouldSync: () => !app.dataResetInProgress,
  });
  const { status } = controller;
  app.nativeNotificationStatus = status;
  app.nativeNotificationsSupported = native;
  app.nativePlatform = platform;
  app.applyNativeAppearance = theme => {
    if (android) void SystemBars.setStyle({ style: theme === 'dark' ? 'DARK' : 'LIGHT' }).catch(() => {});
  };
  const navigate = (route, params = {}) => {
    if (route === 'capture') app.openCapture?.();
    else if (route) app.go(route, params, { tab: route === 'today' });
  };

  app.requestNotificationPermission = app.nativeNotificationsEnable = async () => {
    if (!native) {
      app.toast?.(t('Configura y prueba los avisos desde MOVEN en tu teléfono.', 'Set up and test alerts from MOVEN on your phone.'));
      return false;
    }
    // Only an explicit settings action calls this; launch, save and resume never prompt.
    return controller.requestPermission();
  };

  app.syncNativeFeatures = async () => {
    if (android) await Widget.refresh().catch(() => {});
    return controller.sync();
  };
  app.clearNativeNotifications = () => controller.clear();
  app.clearExportCache = async () => {
    if (!native) return;
    const contents = await Filesystem.readdir({ directory: Directory.Cache, path: '' });
    if (contents.files.some(file => file.name === 'exports' && file.type === 'directory')) {
      await Filesystem.rmdir({ directory: Directory.Cache, path: 'exports', recursive: true });
    }
  };
  app.openExactNotificationSettings = async () => {
    if (!android) return false;
    try {
      // User presses the dedicated button before this settings screen can open.
      await LocalNotifications.changeExactNotificationSetting();
      await controller.sync();
      return status.exactPermission === 'granted';
    } catch (error) {
      controller.fail(error);
      app.toast?.(t('No se pudo abrir Alarmas y recordatorios. Revisa los permisos de MOVEN en Ajustes.', 'Could not open Alarms and reminders. Check MOVEN permissions in Settings.'));
      return false;
    }
  };
  app.openNotificationSettings = async () => {
    if (android) {
      try { await Device.openNotificationSettings(); return true; } catch (error) { controller.fail(error); }
    }
    app.toast?.(platform === 'ios'
      ? t('Abre Ajustes → Notificaciones → MOVEN en tu iPhone.', 'Open Settings → Notifications → MOVEN on your iPhone.')
      : t('Abre los ajustes de notificaciones de MOVEN en tu teléfono.', 'Open MOVEN notification settings on your phone.'));
    return false;
  };
  app.openAppSettings = async () => {
    if (android) {
      try { await Device.openAppSettings(); return true; } catch (error) { controller.fail(error); }
    }
    app.toast?.(t('Abre los ajustes de MOVEN en tu teléfono.', 'Open MOVEN settings on your phone.'));
    return false;
  };
  app.testNotification = async () => {
    if (!native) {
      app.toast?.(t('Prueba los avisos desde MOVEN en tu teléfono.', 'Test notifications from MOVEN on your phone.'));
      return false;
    }
    const scheduled = await controller.test();
    app.toast?.(scheduled
      ? status.inexact
        ? t('Prueba guardada para dentro de 2 minutos; Android puede retrasarla. Deja MOVEN en segundo plano.', 'Test saved for 2 minutes from now; Android may delay it. Leave MOVEN in the background.')
        : t('Prueba guardada para dentro de 2 minutos. Deja MOVEN en segundo plano.', 'Test saved for 2 minutes from now. Leave MOVEN in the background.')
      : t('No se pudo confirmar la prueba. Revisa el estado de los avisos.', 'Could not confirm the test. Check notification status.'));
    return scheduled;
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
    if (native) {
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

  if (native) {
    NativeApp.addListener('appStateChange', ({ isActive }) => { if (isActive) void app.syncNativeFeatures(); });
    NativeApp.addListener('appUrlOpen', ({ url }) => navigate(deepLinkDestination(url)));
    NativeApp.getLaunchUrl().then(result => navigate(deepLinkDestination(result?.url))).catch(() => {});
    LocalNotifications.addListener('localNotificationActionPerformed', ({ notification }) => {
      if (!ownsNotification(notification)) return;
      const extra = notification.extra ?? {};
      if (extra.kind === 'calendar' && app.state.calendarEvents?.some(event => event.id === extra.recordId)) {
        navigate('record-detail', { collection: 'calendarEvents', id: extra.recordId });
      } else if (extra.kind === 'reminders' && app.state.reminders?.some(record => record.id === extra.recordId)) {
        navigate('record-detail', { collection: 'reminders', id: extra.recordId });
      } else if (extra.kind === 'credit' && app.state.accounts?.some(record => record.id === extra.recordId)) {
        navigate('record-detail', { collection: 'accounts', id: extra.recordId });
      } else navigate(extra.route);
    });
    LocalNotifications.addListener('localNotificationReceived', notification => {
      if (isTestNotification(notification)) {
        status.pendingTest = false;
        app.updateNotificationStatusUI?.();
      }
    });
  }
  return { supported: native, status, sync: app.syncNativeFeatures };
}
