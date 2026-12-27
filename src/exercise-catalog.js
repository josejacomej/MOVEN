// Equipment belongs to this specific variant, never to its shared drawing.
const equipmentById = {
  'bench-press': ['Sin especificar', 'Unspecified'],
  'overhead-press': ['Sin especificar', 'Unspecified'],
  'push-up': ['Peso corporal', 'Bodyweight'],
  'dumbbell-row': ['Mancuernas', 'Dumbbells'],
  'lat-pulldown': ['Polea', 'Cable'],
  squat: ['Sin especificar', 'Unspecified'],
  'romanian-deadlift': ['Sin especificar', 'Unspecified'],
  lunge: ['Sin especificar', 'Unspecified'],
  'hip-thrust': ['Sin especificar', 'Unspecified'],
  'calf-raise': ['Sin especificar', 'Unspecified'],
  'biceps-curl': ['Sin especificar', 'Unspecified'],
  'triceps-extension': ['Sin especificar', 'Unspecified'],
  'lateral-raise': ['Sin especificar', 'Unspecified'],
  plank: ['Peso corporal', 'Bodyweight'],
  crunch: ['Peso corporal', 'Bodyweight'],
  'incline-press': ['Mancuernas', 'Dumbbells'],
  'dumbbell-press': ['Mancuernas', 'Dumbbells'],
  'chest-fly': ['Sin especificar', 'Unspecified'],
  'seated-row': ['Polea', 'Cable'],
  'barbell-row': ['Barra', 'Barbell'],
  'pull-up': ['Barra de dominadas', 'Pull-up bar'],
  'face-pull': ['Sin especificar', 'Unspecified'],
  'goblet-squat': ['Mancuerna o pesa rusa', 'Dumbbell or kettlebell'],
  'leg-press': ['Máquina', 'Machine'],
  'split-squat': ['Banco', 'Bench'],
  'step-up': ['Banco', 'Bench'],
  deadlift: ['Sin especificar', 'Unspecified'],
  'glute-bridge': ['Peso corporal', 'Bodyweight'],
  'hammer-curl': ['Sin especificar', 'Unspecified'],
  'triceps-pushdown': ['Polea', 'Cable'],
  'front-raise': ['Sin especificar', 'Unspecified'],
  'side-plank': ['Peso corporal', 'Bodyweight'],
};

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
  { id:'incline-press',name:'Press inclinado con mancuernas',nameEn:'Incline dumbbell press',muscle:'Pecho',muscleEn:'Chest',pattern:'press' },
  { id:'dumbbell-press',name:'Press plano con mancuernas',nameEn:'Dumbbell bench press',muscle:'Pecho',muscleEn:'Chest',pattern:'press' },
  { id:'chest-fly',name:'Aperturas de pecho',nameEn:'Chest fly',muscle:'Pecho',muscleEn:'Chest',pattern:'raise' },
  { id:'seated-row',name:'Remo sentado en polea',nameEn:'Seated cable row',muscle:'Espalda',muscleEn:'Back',pattern:'row' },
  { id:'barbell-row',name:'Remo con barra',nameEn:'Barbell row',muscle:'Espalda',muscleEn:'Back',pattern:'row' },
  { id:'pull-up',name:'Dominadas',nameEn:'Pull-up',muscle:'Espalda',muscleEn:'Back',pattern:'pull' },
  { id:'face-pull',name:'Face pull',nameEn:'Face pull',muscle:'Hombros',muscleEn:'Shoulders',pattern:'pull' },
  { id:'goblet-squat',name:'Sentadilla goblet',nameEn:'Goblet squat',muscle:'Piernas',muscleEn:'Legs',pattern:'squat' },
  { id:'leg-press',name:'Prensa de piernas',nameEn:'Leg press',muscle:'Piernas',muscleEn:'Legs',pattern:'squat' },
  { id:'split-squat',name:'Sentadilla búlgara',nameEn:'Bulgarian split squat',muscle:'Piernas',muscleEn:'Legs',pattern:'lunge' },
  { id:'step-up',name:'Subida al banco',nameEn:'Step-up',muscle:'Piernas',muscleEn:'Legs',pattern:'lunge' },
  { id:'deadlift',name:'Peso muerto',nameEn:'Deadlift',muscle:'Cadena posterior',muscleEn:'Posterior chain',pattern:'hinge' },
  { id:'glute-bridge',name:'Puente de glúteos',nameEn:'Glute bridge',muscle:'Glúteos',muscleEn:'Glutes',pattern:'bridge' },
  { id:'hammer-curl',name:'Curl martillo',nameEn:'Hammer curl',muscle:'Bíceps',muscleEn:'Biceps',pattern:'curl' },
  { id:'triceps-pushdown',name:'Jalón de tríceps',nameEn:'Triceps pushdown',muscle:'Tríceps',muscleEn:'Triceps',pattern:'extension' },
  { id:'front-raise',name:'Elevación frontal',nameEn:'Front raise',muscle:'Hombros',muscleEn:'Shoulders',pattern:'raise' },
  { id:'side-plank',name:'Plancha lateral',nameEn:'Side plank',muscle:'Core',muscleEn:'Core',pattern:'core' },
].map(exercise => ({ ...exercise, equipment: equipmentById[exercise.id][0], equipmentEn: equipmentById[exercise.id][1] }));

export function filterExercises(exercises, { muscle = '', equipment = '', q = '' } = {}) {
  const normalized = value => String(value ?? '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLocaleLowerCase('es').trim();
  const query = normalized(q);
  return exercises.filter(exercise => (!muscle || exercise.muscle === muscle)
    && (!equipment || (exercise.equipment?.trim() || 'Sin especificar') === equipment)
    && (!query || normalized([exercise.name, exercise.nameEn, exercise.muscle, exercise.muscleEn, exercise.equipment, exercise.equipmentEn].join(' ')).includes(query)));
}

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
