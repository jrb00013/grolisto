import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { isSafeId } from '../../lib/ids.js';

const weeksDir = path.join(path.dirname(fileURLToPath(import.meta.url)), '../../../data/seed/weeks');

function isoDate(value = new Date()) {
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return new Date().toISOString().slice(0, 10);
  return d.toISOString().slice(0, 10);
}

export async function loadWeeks() {
  let files = [];
  try {
    files = (await readdir(weeksDir)).filter((f) => f.endsWith('.json'));
  } catch {
    return [];
  }
  const weeks = [];
  for (const f of files) {
    try {
      weeks.push(JSON.parse(await readFile(path.join(weeksDir, f), 'utf8')));
    } catch {
      /* skip corrupt week cards */
    }
  }
  return weeks.sort((a, b) => String(b.start).localeCompare(String(a.start)));
}

export async function loadWeekById(id) {
  if (!isSafeId(id) && !/^[\w.-]{1,80}$/.test(String(id || ''))) return null;
  const weeks = await loadWeeks();
  return weeks.find((w) => w.id === id) || null;
}

/**
 * Prefer the card whose [start, end] contains `now`.
 * Else nearest upcoming start, else most recently ended.
 */
export async function loadCurrentWeek(now = new Date()) {
  const weeks = await loadWeeks();
  if (!weeks.length) return null;
  const today = isoDate(now);

  const active = weeks.find((w) => {
    const start = w.start || '';
    const end = w.end || w.start || '';
    return start && start <= today && today <= end;
  });
  if (active) return active;

  const upcoming = weeks
    .filter((w) => w.start && w.start > today)
    .sort((a, b) => String(a.start).localeCompare(String(b.start)))[0];
  if (upcoming) return upcoming;

  return [...weeks].sort((a, b) =>
    String(b.end || b.start || '').localeCompare(String(a.end || a.start || '')),
  )[0];
}
