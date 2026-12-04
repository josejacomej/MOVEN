const positive = (value, fallback = 1) => Number.isFinite(Number(value)) && Number(value) > 0 ? Number(value) : fallback;
const nonnegative = (value) => Number.isFinite(Number(value)) ? Math.max(0, Number(value)) : 0;
const unitOf = (value, fallback = 'vez') => typeof value === 'string' && value.trim() ? value.trim() : fallback;
const tidy = (value) => Number(Number(value).toPrecision(12));
const shift = (day, offset) => new Date(new Date(`${day}T12:00:00Z`).getTime() + offset * 86_400_000).toISOString().slice(0, 10);
const validDay = (day) => typeof day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(day) && !Number.isNaN(Date.parse(`${day}T12:00:00Z`)) && shift(day, 0) === day;

/** Old completion dates remain 1-of-1 snapshots; titles never imply quantities. */
export function ensureHabitState(state) {
  state.habits = Array.isArray(state.habits) ? state.habits : [];
  for (const habit of state.habits) {
    habit.history = [...new Set((Array.isArray(habit.history) ? habit.history : []).filter(validDay))];
    habit.target = positive(habit.target);
    habit.unit = unitOf(habit.unit);
    habit.step = positive(habit.step);
    habit.logs = habit.logs && typeof habit.logs === 'object' && !Array.isArray(habit.logs) ? habit.logs : {};
    for (const day of habit.history) {
      if (!Object.hasOwn(habit.logs, day)) habit.logs[day] = { value: 1, target: 1, unit: 'vez' };
    }
    for (const [day, entry] of Object.entries(habit.logs)) {
      if (!validDay(day) || !entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
      habit.logs[day] = { ...entry, value: nonnegative(entry.value), target: positive(entry.target, habit.target), unit: unitOf(entry.unit, habit.unit) };
      const index = habit.history.indexOf(day);
      if (habit.logs[day].value >= habit.logs[day].target && index < 0) habit.history.push(day);
      else if (habit.logs[day].value < habit.logs[day].target && index >= 0) habit.history.splice(index, 1);
    }
  }
  return state;
}

export function habitStatus(habit, day) {
  const entry = habit.logs?.[day];
  const legacy = !entry && habit.history?.includes(day);
  const target = legacy ? 1 : positive(entry?.target, positive(habit.target));
  const value = legacy ? 1 : nonnegative(entry?.value);
  const unit = legacy ? 'vez' : unitOf(entry?.unit, unitOf(habit.unit));
  return { value, target, unit, percent: Math.min(100, tidy(value / target * 100)), completed: value >= target, step: positive(habit.step) };
}

export function setHabitProgress(habit, day, amount) {
  if (!validDay(day)) return habitStatus(habit, day);
  ensureHabitState({ habits: [habit] });
  const status = habitStatus(habit, day);
  habit.logs[day] = { ...habit.logs[day], value: tidy(nonnegative(amount)), target: status.target, unit: status.unit };
  const completed = habit.logs[day].value >= status.target;
  habit.history = habit.history.filter((date) => date !== day);
  if (completed) habit.history.push(day);
  return habitStatus(habit, day);
}

export function incrementHabit(habit, day, amount) {
  const delta = Number(amount ?? habitStatus(habit, day).step);
  return setHabitProgress(habit, day, habitStatus(habit, day).value + (Number.isFinite(delta) ? delta : 0));
}

function streakFor(habit, today) {
  const completed = new Set([...(habit.history ?? []), ...Object.keys(habit.logs ?? {})].filter((day) => validDay(day) && day <= today && habitStatus(habit, day).completed));
  let end = completed.has(today) ? today : shift(today, -1);
  let streak = 0;
  while (completed.has(end)) { streak += 1; end = shift(end, -1); }
  let longestStreak = 0;
  let run = 0;
  let previous;
  for (const day of [...completed].sort()) {
    run = previous && day === shift(previous, 1) ? run + 1 : 1;
    longestStreak = Math.max(longestStreak, run);
    previous = day;
  }
  return { streak, longestStreak };
}

/** Daily averages include partial progress and never exceed 100 percent. */
export function habitWeekStats(habits, today) {
  const total = habits.length;
  const average = (day) => total ? tidy(habits.reduce((sum, habit) => sum + habitStatus(habit, day).percent, 0) / total) : 0;
  const days = Array.from({ length: 7 }, (_, index) => { const day = shift(today, index - 6); return { day, value: average(day) }; });
  const perHabit = habits.map((habit) => ({ id: habit.id, ...streakFor(habit, today), completedDays: days.filter(({ day }) => habitStatus(habit, day).completed).length, completionRate: tidy(days.reduce((sum, { day }) => sum + habitStatus(habit, day).percent, 0) / 7) }));
  return { completionRate: average(today), completed: habits.filter((habit) => habitStatus(habit, today).completed).length, total, days, weeklyCompletionRate: tidy(days.reduce((sum, day) => sum + day.value, 0) / 7), perHabit, streak: perHabit.length === 1 ? perHabit[0].streak : 0, longestStreak: perHabit.length === 1 ? perHabit[0].longestStreak : 0 };
}
