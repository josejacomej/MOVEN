// MOVEN's basic movements. Names entered by a user are never translated.
export const EXERCISE_CATALOG = [
  { id: 'bench-press', name: 'Press de banca', nameEn: 'Bench press', muscle: 'Pecho', muscleEn: 'Chest', pattern: 'press' },
  { id: 'overhead-press', name: 'Press militar', nameEn: 'Overhead press', muscle: 'Hombros', muscleEn: 'Shoulders', pattern: 'overhead' },
  { id: 'push-up', name: 'Flexiones', nameEn: 'Push-up', muscle: 'Pecho', muscleEn: 'Chest', pattern: 'pushup' },
  { id: 'dumbbell-row', name: 'Remo con mancuerna', nameEn: 'Dumbbell row', muscle: 'Espalda', muscleEn: 'Back', pattern: 'row' },
  { id: 'lat-pulldown', name: 'Jalón al pecho', nameEn: 'Lat pulldown', muscle: 'Espalda', muscleEn: 'Back', pattern: 'pull' },
  { id: 'squat', name: 'Sentadilla', nameEn: 'Squat', muscle: 'Piernas', muscleEn: 'Legs', pattern: 'squat' },
  { id: 'romanian-deadlift', name: 'Peso muerto rumano', nameEn: 'Romanian deadlift', muscle: 'Isquiotibiales', muscleEn: 'Hamstrings', pattern: 'hinge' },
  { id: 'lunge', name: 'Zancadas', nameEn: 'Lunge', muscle: 'Piernas', muscleEn: 'Legs', pattern: 'lunge' },
  { id: 'hip-thrust', name: 'Elevación de cadera', nameEn: 'Hip thrust', muscle: 'Glúteos', muscleEn: 'Glutes', pattern: 'bridge' },
  { id: 'calf-raise', name: 'Elevación de talones', nameEn: 'Calf raise', muscle: 'Pantorrillas', muscleEn: 'Calves', pattern: 'calf' },
  { id: 'biceps-curl', name: 'Curl de bíceps', nameEn: 'Biceps curl', muscle: 'Bíceps', muscleEn: 'Biceps', pattern: 'curl' },
  { id: 'triceps-extension', name: 'Extensión de tríceps', nameEn: 'Triceps extension', muscle: 'Tríceps', muscleEn: 'Triceps', pattern: 'extension' },
  { id: 'lateral-raise', name: 'Elevaciones laterales', nameEn: 'Lateral raise', muscle: 'Hombros', muscleEn: 'Shoulders', pattern: 'raise' },
  { id: 'plank', name: 'Plancha', nameEn: 'Plank', muscle: 'Core', muscleEn: 'Core', pattern: 'core' },
  { id: 'crunch', name: 'Abdominales', nameEn: 'Crunch', muscle: 'Core', muscleEn: 'Core', pattern: 'crunch' },
];

const plan = (ids) => ids.map((exerciseId) => ({ exerciseId, name: EXERCISE_CATALOG.find(({ id }) => id === exerciseId).name, sets: 3 }));
export const ROUTINE_TEMPLATES = [
  { id: 'upper', title: 'Tren superior', titleEn: 'Upper body', label: 'Upper', exercises: plan(['bench-press', 'dumbbell-row', 'overhead-press', 'lat-pulldown', 'biceps-curl']) },
  { id: 'lower', title: 'Tren inferior', titleEn: 'Lower body', label: 'Lower', exercises: plan(['squat', 'romanian-deadlift', 'lunge', 'calf-raise', 'plank']) },
  { id: 'push', title: 'Empuje', titleEn: 'Push', label: 'Push', exercises: plan(['bench-press', 'overhead-press', 'lateral-raise', 'triceps-extension']) },
  { id: 'pull', title: 'Tirón', titleEn: 'Pull', label: 'Pull', exercises: plan(['dumbbell-row', 'lat-pulldown', 'biceps-curl']) },
  { id: 'legs', title: 'Piernas', titleEn: 'Legs', label: 'Legs', exercises: plan(['squat', 'romanian-deadlift', 'hip-thrust', 'calf-raise']) },
  { id: 'full-body', title: 'Cuerpo completo', titleEn: 'Full body', label: 'Full Body', exercises: plan(['squat', 'bench-press', 'dumbbell-row', 'romanian-deadlift', 'plank']) },
];

export const exerciseKey = (name = '') => String(name).trim().toLocaleLowerCase('es');
export const plannedExercises = (routine) => (routine.exercises ?? []).map((exercise) => typeof exercise === 'string' ? { name: exercise, sets: 1 } : { ...exercise, sets: Math.max(1, Math.min(12, Number(exercise.sets) || 1)) });
export function findExercise(name, custom = []) {
  const key = exerciseKey(name);
  return [...EXERCISE_CATALOG, ...custom].find((item) => exerciseKey(item.name) === key || exerciseKey(item.nameEn) === key);
}
export function previousWeight(sessions, name, exerciseId) {
  for (const session of [...sessions].sort((a, b) => String(b.date).localeCompare(String(a.date)))) {
    const exercise = session.exercises?.find((item) => (exerciseId && (item.exerciseId === exerciseId || findExercise(item.name)?.id === exerciseId)) || exerciseKey(item.name) === exerciseKey(name));
    const set = exercise?.sets?.findLast((item) => Number.isFinite(item.kg));
    if (set) return set.kg;
  }
  return null;
}

export function gymInsights(sessions, day, shift) {
  const days = Array.from({ length: 7 }, (_, index) => ({ day: shift(day, index - 6), value: 0, volumeKg: 0 }));
  const volume = (session) => (session.exercises ?? []).reduce((sum, ex) => sum + (ex.sets ?? []).reduce((total, set) => total + (Number.isFinite(set.kg) && Number.isFinite(set.reps) ? set.kg * set.reps : 0), 0), 0);
  for (const session of sessions) {
    const entry = days.find((item) => item.day === session.date);
    if (entry) { entry.value += 1; entry.volumeKg += volume(session); }
  }
  const records = new Map();
  for (const session of [...sessions].filter((item) => item.date <= day).sort((a, b) => String(a.date).localeCompare(String(b.date)))) {
    const sessionRecords = new Map();
    for (const exercise of session.exercises ?? []) {
      const valid = (exercise.sets ?? []).filter((set) => Number.isFinite(set.kg) && Number.isFinite(set.reps) && set.reps > 0);
      if (!valid.length) continue;
      const max = Math.max(...valid.map((set) => set.kg));
      const key = exercise.exerciseId || findExercise(exercise.name)?.id || exerciseKey(exercise.name);
      const current = sessionRecords.get(key);
      sessionRecords.set(key, { name: exercise.name, kg: Math.max(current?.kg ?? 0, max) });
    }
    for (const [key, exercise] of sessionRecords) {
      const previous = records.get(key);
      records.set(key, { name: exercise.name, kg: Math.max(previous?.kg ?? 0, exercise.kg), previousKg: previous?.kg ?? null, latestKg: exercise.kg, date: session.date, improved: previous ? exercise.kg > previous.kg : null });
    }
  }
  return { weeklySessions: days.reduce((sum, item) => sum + item.value, 0), totalVolumeKg: days.reduce((sum, item) => sum + item.volumeKg, 0), days, records: [...records.values()], sessionCount: sessions.filter((item) => item.date <= day).length };
}
