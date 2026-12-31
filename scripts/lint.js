#!/usr/bin/env node
import { readdir } from 'node:fs/promises';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const roots = ['src', 'public', 'scripts', 'test'];

async function walk(dir, out = []) {
  const entries = await readdir(dir, { withFileTypes: true });
  for (const entry of entries) {
    const fp = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'node_modules' || entry.name === 'kustie') continue;
      await walk(fp, out);
    } else if (entry.name.endsWith('.js') || entry.name.endsWith('.mjs')) {
      out.push(fp);
    }
  }
  return out;
}

const files = [];
for (const rel of roots) {
  files.push(...(await walk(path.join(root, rel))));
}

let failed = 0;
for (const file of files) {
  const result = spawnSync(process.execPath, ['--check', file], { encoding: 'utf8' });
  if (result.status !== 0) {
    failed += 1;
    process.stderr.write(result.stderr || `syntax error: ${file}\n`);
  }
}

if (failed) {
  console.error(`lint failed: ${failed} file(s)`);
  process.exit(1);
}
console.log(`lint ok (${files.length} files)`);
