import { config } from './config.js';
import { logger } from './logger.js';

const RETRY_STATUSES = new Set([408, 425, 429, 500, 502, 503, 504]);

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function backoffMs(attempt) {
  return Math.min(2000, 150 * 2 ** attempt) + Math.floor(Math.random() * 80);
}

export class HttpError extends Error {
  constructor(message, { status, body, url } = {}) {
    super(message);
    this.name = 'HttpError';
    this.status = status;
    this.body = body;
    this.url = url;
  }
}

/**
 * Fetch with timeout + limited retries. Caller still inspects response.ok
 * unless `throwOnHttpError` is set.
 */
export async function fetchWithRetry(url, options = {}) {
  const {
    timeoutMs = config.httpTimeoutMs,
    retries = config.httpRetries,
    throwOnHttpError = false,
    retryOn = RETRY_STATUSES,
    ...fetchOpts
  } = options;

  let lastErr;
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    if (fetchOpts.signal) {
      fetchOpts.signal.addEventListener('abort', () => controller.abort(), { once: true });
    }
    try {
      const res = await fetch(url, { ...fetchOpts, signal: controller.signal });
      clearTimeout(timer);
      if (throwOnHttpError && !res.ok) {
        const body = await res.text().catch(() => '');
        const err = new HttpError(`HTTP ${res.status} for ${url}`, {
          status: res.status,
          body: body.slice(0, 500),
          url,
        });
        if (attempt < retries && retryOn.has(res.status)) {
          lastErr = err;
          await sleep(backoffMs(attempt));
          continue;
        }
        throw err;
      }
      if (!res.ok && attempt < retries && retryOn.has(res.status)) {
        lastErr = new HttpError(`HTTP ${res.status} for ${url}`, { status: res.status, url });
        await sleep(backoffMs(attempt));
        continue;
      }
      return res;
    } catch (err) {
      clearTimeout(timer);
      const aborted = err?.name === 'AbortError';
      lastErr = aborted ? new Error(`timeout after ${timeoutMs}ms: ${url}`) : err;
      if (attempt >= retries) break;
      logger.warn('http_retry', {
        url: String(url).slice(0, 180),
        attempt: attempt + 1,
        err: String(lastErr.message || lastErr),
      });
      await sleep(backoffMs(attempt));
    }
  }
  throw lastErr;
}

export async function fetchJson(url, options = {}) {
  const res = await fetchWithRetry(url, { ...options, throwOnHttpError: true });
  return res.json();
}
