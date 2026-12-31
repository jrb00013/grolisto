import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import healthRouter from './routes/health.js';
import storesRouter from './routes/stores.js';
import planRouter from './routes/plan.js';
import chatRouter from './routes/chat.js';
import prefsRouter from './routes/prefs.js';
import authRouter from './routes/auth.js';
import weeksRouter from './routes/weeks.js';
import { logger } from './lib/logger.js';
import { config } from './lib/config.js';
import { metricsMiddleware } from './lib/metrics.js';
import { requestId } from './middleware/requestId.js';
import { securityHeaders, configureCors } from './middleware/security.js';
import { createRateLimiter, clientKey } from './middleware/rateLimit.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const publicDir = path.join(__dirname, '../public');

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  if (config.nodeEnv === 'production') app.set('trust proxy', 1);

  app.use(securityHeaders);
  app.use(configureCors());
  app.use(requestId);
  app.use(metricsMiddleware);
  app.use(
    createRateLimiter({
      windowMs: config.rateLimitWindowMs,
      max: config.rateLimitApiMax,
      keyFn: clientKey,
    }),
  );
  app.use(express.json({ limit: '256kb' }));
  app.use(express.static(publicDir));

  app.use('/api/health', healthRouter);
  app.use('/api/stores', storesRouter);
  app.use('/api/plan', planRouter);
  app.use(
    '/api/chat',
    createRateLimiter({
      windowMs: config.rateLimitWindowMs,
      max: config.rateLimitChatMax,
      keyFn: clientKey,
    }),
    chatRouter,
  );
  app.use('/api/prefs', prefsRouter);
  app.use(
    '/api/auth',
    createRateLimiter({
      windowMs: config.rateLimitWindowMs,
      max: config.rateLimitAuthMax,
      keyFn: clientKey,
    }),
    authRouter,
  );
  app.use('/api/weeks', weeksRouter);

  app.use((err, _req, res, _next) => {
    logger.error('request_error', { err: String(err?.message || err) });
    const status = err.status || err.statusCode || 500;
    const message =
      status >= 500 && config.nodeEnv === 'production'
        ? 'Internal server error'
        : err.message || 'Internal server error';
    res.status(status).json({ error: message });
  });

  return app;
}

export default createApp;
