import { mkdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { config } from '../../lib/config.js';
import { assertSafeId } from '../../lib/ids.js';
import { atomicWriteJson } from '../../lib/atomic.js';

function fileFor(userId) {
  return path.join(config.prefsPath, `user-${assertSafeId(userId || 'default', 'user id')}.json`);
}

export function emptyPrefs() {
  return {
    likes: [],
    dislikes: [],
    allergies: [],
    taste: {},
    recentRecipeIds: [],
    weeklyHistory: [],
    staplesCookedWell: [],
    cookingStyle: {},
    profile: {},
    memoryBlurb: '',
    seededFrom: null,
    updatedAt: null,
  };
}

export async function loadPrefs(userId = 'default') {
  await mkdir(config.prefsPath, { recursive: true });
  const fp = fileFor(userId);
  try {
    const raw = await readFile(fp, 'utf8');
    return { ...emptyPrefs(), ...JSON.parse(raw) };
  } catch (err) {
    if (err && err.code === 'ENOENT') return emptyPrefs();
    throw err;
  }
}

export async function savePrefs(userId, prefs) {
  await mkdir(config.prefsPath, { recursive: true });
  const next = {
    ...emptyPrefs(),
    ...prefs,
    updatedAt: new Date().toISOString(),
  };
  await atomicWriteJson(fileFor(userId), next);
  return next;
}
