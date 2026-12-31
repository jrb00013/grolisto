const counters = Object.create(null);
const startedAt = Date.now();

export function inc(name, by = 1) {
  const key = String(name || 'unknown');
  counters[key] = (counters[key] || 0) + by;
  return counters[key];
}

export function snapshot() {
  return {
    startedAt: new Date(startedAt).toISOString(),
    uptimeMs: Date.now() - startedAt,
    counters: { ...counters },
  };
}

export function resetMetrics() {
  for (const key of Object.keys(counters)) delete counters[key];
}

export function metricsMiddleware(req, res, next) {
  const start = Date.now();
  inc('http.requests');
  res.on('finish', () => {
    inc(`http.status.${res.statusCode}`);
    if (res.statusCode >= 500) inc('http.errors');
    if (Date.now() - start > 2000) inc('http.slow');
  });
  next();
}
