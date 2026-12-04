export const NUTRIENT_KEYS = ['calories', 'protein', 'carbs', 'fat'];
export const ACTIVITY_FACTORS = [1.4, 1.6, 1.8, 2];
export const NUTRITION_REFERENCES = { mifflin: 'https://pubmed.ncbi.nlm.nih.gov/2305711/', planner: 'https://www.niddk.nih.gov/bwp' };
const validAmount = (value) => typeof value === 'number' && Number.isFinite(value) && value >= 0;

export function estimateFood(food, catalog) {
  const entry = catalog.find(({ id }) => id === food.foodId);
  const grams = Number(food.grams);
  if (!entry || !Number.isFinite(grams) || grams <= 0) return null;
  const result = {};
  for (const key of NUTRIENT_KEYS) {
    if (!validAmount(entry.per100g?.[key])) return null;
    const amount = entry.per100g[key] * (grams / 100);
    if (!Number.isFinite(amount)) return null;
    result[key] = Math.round(amount * 100) / 100;
    if (!Number.isFinite(result[key])) return null;
  }
  return result;
}

export function estimateFoods(foods = [], catalog = []) {
  let known = 0;
  const totals = Object.fromEntries(NUTRIENT_KEYS.map((key) => [key, 0]));
  for (const food of foods) {
    const estimated = estimateFood(food, catalog);
    if (!estimated) continue;
    known += 1;
    for (const key of NUTRIENT_KEYS) totals[key] += estimated[key];
  }
  return { nutrients: known ? Object.fromEntries(NUTRIENT_KEYS.map((key) => [key, Math.round(totals[key] * 100) / 100])) : {}, known, total: foods.length, coverage: foods.length ? known / foods.length : 0, complete: foods.length > 0 && known === foods.length, estimated: true };
}

export function mealNutrition(meal, catalog = []) {
  const estimate = estimateFoods(meal.foods, catalog);
  // Legacy nutrients are manually entered values unless explicitly estimated.
  if (meal.nutrientMode !== 'estimate') {
    const values = Object.fromEntries(NUTRIENT_KEYS.filter((key) => validAmount(meal.nutrients?.[key])).map((key) => [key, meal.nutrients[key]]));
    const hasCalories = values.calories !== undefined;
    return { ...estimate, nutrients: values, estimated: false, complete: hasCalories, coverage: hasCalories ? 1 : 0 };
  }
  return estimate;
}

// Keep an offline snapshot for consumers such as the native Android widget.
// Manual nutrients and the saved manual fallback are deliberately untouched.
export function refreshNutritionSnapshots(state, catalog = []) {
  for (const entry of [...(state.meals ?? []), ...(state.mealTemplates ?? [])]) {
    if (entry.nutrientMode !== 'estimate') continue;
    const estimate = estimateFoods(entry.foods, catalog);
    entry.nutrients = { ...estimate.nutrients };
    entry.nutrientComplete = estimate.complete;
    entry.nutrientCoverage = estimate.coverage;
  }
  return state;
}

export function calculateNutritionTarget(profile = {}) {
  if (profile.mode !== 'estimate') {
    const calories = Number(profile.manualCalories);
    if (!Number.isFinite(calories) || calories <= 0) return { valid: false, calories: null, reason: 'manual' };
    if (calories < 1000) return { valid: false, calories: null, reason: 'review-manual' };
    return { valid: true, calories, estimated: false };
  }
  const age = Number(profile.age), weight = Number(profile.weightKg), height = Number(profile.heightCm), activity = Number(profile.activity), deficit = Number(profile.deficitPercent);
  if (!Number.isFinite(age) || age < 18 || age > 100 || profile.pregnant || profile.breastfeeding) return { valid: false, calories: null, reason: 'manual-required' };
  if (!Number.isFinite(weight) || weight <= 0 || !Number.isFinite(height) || height <= 0 || !['male', 'female'].includes(profile.sex) || !ACTIVITY_FACTORS.includes(activity) || !Number.isFinite(deficit) || deficit < 0 || deficit > 20) return { valid: false, calories: null, reason: 'profile' };
  const restingCalories = 10 * weight + 6.25 * height - 5 * age + (profile.sex === 'male' ? 5 : -161);
  const maintenanceCalories = restingCalories * activity;
  const calories = Math.round(maintenanceCalories * (1 - deficit / 100));
  if (!Number.isFinite(calories)) return { valid: false, calories: null, reason: 'profile' };
  if (calories < 1000) return { valid: false, calories: null, reason: 'review-manual' };
  return { valid: true, calories, restingCalories: Math.round(restingCalories), maintenanceCalories: Math.round(maintenanceCalories), estimated: true };
}

export function nutritionInsights(meals, profile, day, shift, catalog = []) {
  const days = Array.from({ length: 7 }, (_, index) => {
    const date = shift(day, index - 6);
    const consumed = meals.filter((meal) => meal.date === date && meal.consumed);
    const entries = consumed.map((meal) => mealNutrition(meal, catalog));
    const known = entries.filter((item) => item.nutrients.calories !== undefined);
    const calories = known.reduce((sum, item) => sum + item.nutrients.calories, 0);
    const coverage = entries.length ? entries.reduce((sum, item) => sum + item.coverage, 0) / entries.length : null;
    return { day: date, value: known.length ? calories : null, coverage, consumedMeals: consumed.length, complete: consumed.length > 0 && entries.every((item) => item.complete) };
  });
  const current = days.at(-1);
  const target = calculateNutritionTarget(profile);
  return { consumedCalories: current.value, targetCalories: target.valid ? target.calories : null, coverage: current.coverage, complete: current.complete, days, target, consumedMeals: current.consumedMeals };
}
