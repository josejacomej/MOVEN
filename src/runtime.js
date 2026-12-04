import { defaultSettings, normalizeSettings } from './preferences.js';
import { ensureFinanceState } from './finance-ledger.js';
import { ensureHabitState } from './habit-progress.js';
import { ensureMedicationState } from './planning.js';
export const DATA_VERSION = 1;

export function localClock(date = new Date()) {
  const pad = value => String(value).padStart(2, '0');
  const today = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  return { today, now: `${today}T${pad(date.getHours())}:${pad(date.getMinutes())}` };
}

export function emptyState() {
  return {
    movements: [], budgets: [], notes: [], routines: [], sessions: [], meals: [],
    mealTemplates: [], reminders: [], habits: [], medication: [], medicationLog: {}, calendarEvents: [], settings: defaultSettings(),
    accounts: [], moneyCategories: [], balanceAdjustments: [], moneyTransfers: [], customExercises: [], nutritionProfile: {},
  };
}

export function validateState(state) {
  if (!state || typeof state !== 'object' || Array.isArray(state)) throw new Error('Datos no válidos.');
  const result = { ...emptyState(), ...state, settings: normalizeSettings(state.settings) };
  for (const [key, initial] of Object.entries(emptyState())) {
    if (Array.isArray(initial)) {
      if (!Array.isArray(result[key]) || result[key].some(item => !item || typeof item !== 'object' || typeof item.id !== 'string')) {
        throw new Error(`No se puede leer ${key}.`);
      }
    } else if (!result[key] || typeof result[key] !== 'object' || Array.isArray(result[key])) {
      throw new Error(`No se puede leer ${key}.`);
    }
  }
  if (result.medication.some(item => !Array.isArray(item.schedules) || !item.schedules.length ||
      item.schedules.some(schedule => typeof schedule.name !== 'string' || typeof schedule.start !== 'string' || !Array.isArray(schedule.times)))) {
    throw new Error('No se pueden leer los horarios de medicación.');
  }
  ensureFinanceState(result);
  ensureHabitState(result);
  ensureMedicationState(result);
  return result;
}

// Writes are serialized so a slower native write cannot replace a later edit.
export function createPersistence(adapter, key) {
  let queue = Promise.resolve();
  let readable = true;
  return {
    get canSave() { return readable; },
    async load(fallback) {
      try {
        const { value } = await adapter.get({ key });
        if (value === null) { readable = true; return fallback; }
        const envelope = JSON.parse(value);
        if (envelope.version !== DATA_VERSION) throw new Error('Versión de datos incompatible.');
        const state = validateState(envelope.state);
        readable = true;
        return state;
      } catch (error) {
        readable = false;
        throw error;
      }
    },
    save(state) {
      if (!readable) return Promise.reject(new Error('Recarga para recuperar tus registros antes de guardar.'));
      const value = JSON.stringify({ version: DATA_VERSION, state });
      const result = queue.then(() => adapter.set({ key, value }));
      queue = result.catch(() => {});
      return result;
    },
    reset(state) {
      // Reserved for the explicit, confirmed reset flow; ordinary writes stay blocked after a load failure.
      const value = JSON.stringify({ version: DATA_VERSION, state });
      const result = queue.then(() => adapter.set({ key, value })).then(() => { readable = true; });
      queue = result.catch(() => {});
      return result;
    },
  };
}

export function backDestination({ dialogOpen, depth, native }) {
  return dialogOpen ? 'dialog' : depth > 1 ? 'previous' : native ? 'minimize' : 'modules';
}
