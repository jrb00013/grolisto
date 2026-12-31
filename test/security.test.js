import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { assertSafeId, isSafeId } from '../src/lib/ids.js';
import { createRateLimiter } from '../src/middleware/rateLimit.js';
import { createApp } from '../src/app.js';
import { planSchema } from '../src/lib/validation.js';

function listen(app) {
  return new Promise((resolve) => {
    const server = app.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      resolve({ server, url: `http://127.0.0.1:${port}` });
    });
  });
}

async function withApp(fn) {
  const { server, url } = await listen(createApp());
  try {
    await fn(url);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

test('safe ids reject path traversal', () => {
  assert.equal(isSafeId('../etc/passwd'), false);
  assert.equal(isSafeId('user_joe'), true);
  assert.throws(() => assertSafeId('a/b'), /invalid/);
});

test('plan schema requires budget days and meals', () => {
  const bad = planSchema.safeParse({});
  assert.equal(bad.success, false);
  const ok = planSchema.safeParse({
    budget: 80,
    days: 2,
    meals: ['dinner'],
    storeId: 'store_tj_chelsea',
  });
  assert.equal(ok.success, true);
});

test('rate limiter returns 429 after max', async () => {
  const limiter = createRateLimiter({ windowMs: 10_000, max: 2, now: () => 1_000 });
  const req = { ip: '1.1.1.1' };
  const calls = [];
  function run() {
    return new Promise((resolve) => {
      const res = {
        headers: {},
        statusCode: 200,
        setHeader(k, v) {
          this.headers[k] = v;
        },
        status(code) {
          this.statusCode = code;
          return this;
        },
        json(body) {
          calls.push({ status: this.statusCode, body });
          resolve();
        },
      };
      limiter(req, res, () => {
        calls.push({ status: 200 });
        resolve();
      });
    });
  }
  await run();
  await run();
  await run();
  assert.equal(calls[2].status, 429);
});

test('health sets security headers and mock scotr in test', async () => {
  await withApp(async (url) => {
    const res = await fetch(`${url}/api/health`);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(res.headers.get('x-frame-options'), 'DENY');
    assert.ok(res.headers.get('content-security-policy')?.includes("default-src 'self'"));
    const body = await res.json();
    assert.equal(body.ok, true);
    assert.equal(body.scotrMock, true);
  });
});

test('plan rejects invalid body', async () => {
  await withApp(async (url) => {
    const res = await fetch(`${url}/api/plan`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ budget: -1 }),
    });
    assert.equal(res.status, 400);
  });
});

test('prefs reject unsafe user ids', async () => {
  await withApp(async (url) => {
    const res = await fetch(`${url}/api/prefs/${encodeURIComponent('../secret')}`);
    assert.equal(res.status, 400);
  });
});

test('metrics endpoint is available', async () => {
  await withApp(async (url) => {
    const res = await fetch(`${url}/api/health/metrics`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.ok(body.counters);
  });
});
