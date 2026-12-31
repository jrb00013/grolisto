import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { fetchWithRetry } from '../src/lib/http.js';

test('fetchWithRetry retries a 503 then succeeds', async () => {
  let hits = 0;
  const server = http.createServer((_req, res) => {
    hits += 1;
    if (hits < 2) {
      res.statusCode = 503;
      res.end('nope');
      return;
    }
    res.setHeader('content-type', 'application/json');
    res.end(JSON.stringify({ ok: true }));
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  try {
    const res = await fetchWithRetry(`http://127.0.0.1:${port}/`, { retries: 2, timeoutMs: 2000 });
    assert.equal(res.ok, true);
    assert.equal(hits, 2);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('fetchWithRetry times out slow servers', async () => {
  const server = http.createServer((_req, res) => {
    setTimeout(() => res.end('late'), 200);
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  try {
    await assert.rejects(
      () => fetchWithRetry(`http://127.0.0.1:${port}/`, { retries: 0, timeoutMs: 30 }),
      /timeout|aborted|AbortError/i,
    );
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
