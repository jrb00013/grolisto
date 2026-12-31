import test from 'node:test';
import assert from 'node:assert/strict';
import { nutritionForIngredient, nutritionForPlan } from '../src/services/nutrition/fdc.js';

test('nutritionForIngredient uses seed data offline', async () => {
  const row = await nutritionForIngredient('eggs');
  assert.ok(row.kcal > 0);
  assert.equal(row.source, 'seed');
});

test('nutritionForPlan averages daily kcal', async () => {
  const out = await nutritionForPlan({
    days: [
      {
        day: 1,
        meals: [{ meal: 'dinner', title: 'Eggs', ingredients: ['eggs', 'spinach'], estServings: 2 }],
      },
    ],
  });
  assert.ok(out.totalKcal > 0);
  assert.equal(out.avgDailyKcal, out.totalKcal);
});
