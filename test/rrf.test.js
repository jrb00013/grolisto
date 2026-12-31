import test from 'node:test';
import assert from 'node:assert/strict';
import { reciprocalRankFusion } from '../src/lib/rrf.js';

test('RRF prefers items ranked highly on multiple lists', () => {
  const fused = reciprocalRankFusion([
    ['a', 'b', 'c'],
    ['b', 'a', 'd'],
  ]);
  assert.equal(fused[0].id === 'a' || fused[0].id === 'b', true);
  assert.ok(fused.find((x) => x.id === 'b').score > fused.find((x) => x.id === 'c').score);
});
