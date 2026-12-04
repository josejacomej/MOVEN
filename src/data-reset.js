/** Reset only the selected profile. Exported files outside MOVEN remain with their owner. */
export function createDataReset({ storage, preferences, backupKey, makeState, clearNotifications, clearExportCache = async () => {}, resync = async () => {}, setBusy = () => {} }) {
  let pending;
  const run = async () => {
    setBusy(true);
    let backup, removedBackup = false;
    try {
      const state = makeState();
      if (await clearNotifications() !== true) throw new Error('No se pudieron cancelar todos los avisos.');
      await clearExportCache();
      backup = (await preferences.get({ key: backupKey })).value;
      await preferences.remove({ key: backupKey });
      removedBackup = true;
      await (storage.reset ? storage.reset(state) : storage.save(state));
      return { ok: true, state };
    } catch (error) {
      let backupRestored = true;
      if (removedBackup && backup !== null && backup !== undefined) {
        try { await preferences.set({ key: backupKey, value: backup }); }
        catch { backupRestored = false; }
      }
      return { ok: false, error, backupRestored };
    }
  };
  return {
    execute() {
      if (!pending) pending = run();
      return pending;
    },
    async finish() {
      // Caller publishes the durable state before releasing UI and native synchronization.
      pending = undefined;
      setBusy(false);
      try { await resync(); } catch { /* Status UI reports native scheduling errors. */ }
    },
  };
}
