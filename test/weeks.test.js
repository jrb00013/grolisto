import test from 'node:test';
import assert from 'node:assert/strict';
import { loadCurrentWeek, loadWeeks } from '../src/services/weeks/load.js';

test('loadWeeks returns seeded cards', async () => {
  const weeks = await loadWeeks();
  assert.ok(weeks.length >= 1);
  assert.ok(weeks[0].id);
});

test('loadCurrentWeek prefers a card covering the given date', async () => {
  const week = await loadCurrentWeek('2026-11-24');
  assert.ok(week);
  assert.equal(week.id, 'week_nov_23_26_2026');
});

test('loadCurrentWeek falls back when no card covers today', async () => {
  const week = await loadCurrentWeek('2026-12-29');
  assert.ok(week);
  assert.ok(week.id);
});
