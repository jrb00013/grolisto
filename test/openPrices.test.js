import test from 'node:test';
import assert from 'node:assert/strict';
import { openPricesLookup } from '../src/services/scotr/openPrices.js';

test('openPricesLookup is a no-op when disabled', async () => {
  const hit = await openPricesLookup('milk', { zip: '10001' });
  assert.equal(hit, null);
});
