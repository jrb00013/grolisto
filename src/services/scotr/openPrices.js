import { config } from '../../lib/config.js';
import { logger } from '../../lib/logger.js';
import { fetchWithRetry } from '../../lib/http.js';
import { createTtlCache } from './cache.js';

const cache = createTtlCache({ ttlMs: config.scotrCacheTtlMs });

function queryTerm(ingredient) {
  if (ingredient == null) return '';
  if (typeof ingredient === 'string') return ingredient.replace(/_/g, ' ').trim();
  return String(ingredient.key ?? ingredient.name ?? ingredient.term ?? '')
    .replace(/_/g, ' ')
    .trim();
}

/**
 * Optional Open Food Facts Open Prices enricher.
 * Used when live Kroger misses a SKU and OPEN_PRICES_ENABLED=true.
 */
export async function openPricesLookup(ingredient, geo = {}) {
  if (!config.openPricesEnabled) return null;
  const base = config.openPricesBase || process.env.OPEN_PRICES_BASE;
  if (!base) return null;

  const term = queryTerm(ingredient);
  if (!term) return null;
  const cacheKey = `op:${term}:${geo.zip || ''}`;
  const hit = cache.get(cacheKey);
  if (hit !== undefined) return hit;

  try {
    const url = new URL('/api/v1/prices', base);
    url.searchParams.set('product_name', term);
    url.searchParams.set('size', '5');
    if (geo.zip) url.searchParams.set('location_osm_address_country', 'United States');

    const res = await fetchWithRetry(url, {
      headers: { Accept: 'application/json' },
      retries: Math.min(1, config.httpRetries),
    });
    if (!res.ok) {
      logger.warn('open_prices_http', { status: res.status, term });
      cache.set(cacheKey, null);
      return null;
    }
    const json = await res.json();
    const items = json.items || json.prices || json.data || [];
    const priced = items
      .map((row) => ({
        price: Number(row.price),
        currency: row.currency || 'USD',
        product: row.product_name || row.product?.product_name || term,
        observedAt: row.date || row.created || null,
      }))
      .filter((row) => Number.isFinite(row.price) && row.price > 0);
    if (!priced.length) {
      cache.set(cacheKey, null);
      return null;
    }
    priced.sort((a, b) => a.price - b.price);
    const best = priced[0];
    const out = {
      ingredient: term.toLowerCase().replace(/\s+/g, '_'),
      matchedName: best.product,
      price: best.price,
      unit: best.currency,
      product: best.product,
      inStock: true,
      observedAt: best.observedAt,
      source: 'open-prices',
      confidence: 0.45,
    };
    cache.set(cacheKey, out);
    return out;
  } catch (err) {
    logger.warn('open_prices_error', { err: String(err.message || err), term });
    return null;
  }
}
