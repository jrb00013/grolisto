import test from 'node:test';
import assert from 'node:assert/strict';
import { loadConfig, parseBool, cleanEnv } from '../src/lib/config.js';

function baseEnv(overrides = {}) {
  return {
    PORT: '3847',
    NODE_ENV: 'test',
    OPENROUTER_BASE_URL: 'https://openrouter.ai/api/v1',
    ROUTE_SIMPLE_MODEL: 'openrouter/auto',
    ROUTE_STANDARD_MODEL: 'openrouter/auto',
    ROUTE_COMPLEX_MODEL: 'openrouter/auto',
    ROUTE_FALLBACK_MODEL: 'openrouter/auto',
    ROUTE_COMPLEXITY_SIMPLE_MAX: '0.35',
    ROUTE_COMPLEXITY_STANDARD_MAX: '0.7',
    KROGER_API_BASE: 'https://api-ce.kroger.com/v1',
    SCOTR_USE_MOCK: 'true',
    SCOTR_CACHE_TTL_MS: '300000',
    SCOTR_DEFAULT_ZIP: '10001',
    QDRANT_URL: 'http://127.0.0.1:6333',
    QDRANT_COLLECTION_RECIPES: 'grolisto_recipes',
    QDRANT_COLLECTION_INGREDIENTS: 'grolisto_ingredients',
    QDRANT_COLLECTION_PREFS: 'grolisto_prefs',
    QDRANT_COLLECTION_PLANS: 'grolisto_plans',
    EMBEDDING_MODEL: 'openrouter/auto',
    RERANK_MODEL: 'openrouter/auto',
    AUTH_JWT_SECRET: 'ci-test-secret-not-for-production-use-only',
    AUTH_JWT_TTL: '1d',
    AUTH_USERS_PATH: './data/users',
    DEFAULT_CALORIE_GOAL: '2000',
    DEFAULT_WEEKLY_BUDGET: '80',
    FDC_BASE_URL: 'https://api.nal.usda.gov/fdc/v1',
    FDC_CACHE_TTL_MS: '86400000',
    CHAT_SESSIONS_PATH: './data/chat-sessions',
    CHAT_CONTEXT_TOKEN_BUDGET: '6000',
    CHAT_RECENT_TURNS: '12',
    CHAT_SUMMARY_TRIGGER_TURNS: '16',
    CHAT_MAX_MESSAGE_CHARS: '4000',
    PREFS_PATH: './data/prefs',
    NOVELTY_DECAY: '0.85',
    NOVELTY_FLOOR: '0.25',
    ...overrides,
  };
}

test('parseBool accepts CRLF and common truthy/falsey tokens', () => {
  assert.equal(parseBool('true\r'), true);
  assert.equal(parseBool(' TRUE '), true);
  assert.equal(parseBool('false\r'), false);
  assert.equal(parseBool('off'), false);
  assert.equal(parseBool('maybe'), undefined);
});

test('cleanEnv strips CR and surrounding space', () => {
  assert.equal(cleanEnv('  ./data/prefs\r'), './data/prefs');
});

test('loadConfig treats SCOTR_USE_MOCK=true\\r as mock mode', () => {
  const cfg = loadConfig(baseEnv({ SCOTR_USE_MOCK: 'true\r' }));
  assert.equal(cfg.scotrUseMock, true);
});

test('loadConfig rejects inverted complexity thresholds', () => {
  assert.throws(
    () =>
      loadConfig(
        baseEnv({
          ROUTE_COMPLEXITY_SIMPLE_MAX: '0.8',
          ROUTE_COMPLEXITY_STANDARD_MAX: '0.2',
        }),
      ),
    /ROUTE_COMPLEXITY_STANDARD_MAX/,
  );
});
