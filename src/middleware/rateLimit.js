export function createRateLimiter({
  windowMs = 60000,
  max = 60,
  keyFn = (req) => req.ip || 'unknown',
  now = Date.now,
  maxKeys = 5000,
} = {}) {
  const buckets = new Map();

  function prune(current) {
    for (const [key, times] of buckets) {
      const fresh = times.filter((t) => t > current - windowMs);
      if (fresh.length) buckets.set(key, fresh);
      else buckets.delete(key);
    }
    while (buckets.size > maxKeys) {
      const oldest = buckets.keys().next().value;
      buckets.delete(oldest);
    }
  }

  return function rateLimit(req, res, next) {
    const current = now();
    const key = String(keyFn(req) || 'unknown');
    const times = (buckets.get(key) || []).filter((t) => t > current - windowMs);
    const resetMs = times.length ? times[0] + windowMs - current : windowMs;

    res.setHeader('RateLimit-Limit', String(max));
    res.setHeader('RateLimit-Reset', String(Math.ceil(resetMs / 1000)));

    if (times.length >= max) {
      res.setHeader('RateLimit-Remaining', '0');
      res.setHeader('Retry-After', String(Math.ceil(resetMs / 1000)));
      res.status(429).json({ error: 'too many requests', retryAfterMs: resetMs });
      return;
    }

    times.push(current);
    buckets.set(key, times);
    if (buckets.size > maxKeys) prune(current);
    res.setHeader('RateLimit-Remaining', String(max - times.length));
    next();
  };
}

export function clientKey(req) {
  return `${req.ip || req.socket?.remoteAddress || 'unknown'}:${req.userId || 'anon'}`;
}
