import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { z } from 'zod';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '../..');

function envFlag(value) {
  if (value == null || value === '') return false;
  const normalized = String(value).trim().toLowerCase();
  return ['1', 'true', 'yes', 'on'].includes(normalized);
}

/** Load env files without overriding already-exported process env. */
export function loadEnvFiles(env = process.env) {
  const testLike =
    envFlag(env.CI) ||
    String(env.NODE_ENV || '').trim().toLowerCase() === 'test' ||
    envFlag(env.GROLISTO_SKIP_DOTENV);
  const files = testLike ? ['.env.ci'] : ['.env'];
  for (const name of files) {
    const fp = path.join(root, name);
    if (existsSync(fp)) {
      dotenv.config({ path: fp, override: false });
    }
  }
}

loadEnvFiles();

const bool = (v) => {
  if (typeof v === 'boolean') return v;
  if (v == null || v === '') return undefined;
  const normalized = String(v).replace(/\r/g, '').trim().toLowerCase();
  if (['1', 'true', 'yes', 'on'].includes(normalized)) return true;
  if (['0', 'false', 'no', 'off'].includes(normalized)) return false;
  return undefined;
};

const clean = (v) => {
  if (typeof v !== 'string') return v;
  return v.replace(/\r/g, '').trim();
};

const csv = (v) =>
  String(v || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

const schema = z.object({
  port: z.coerce.number().int().positive().default(3847),
  nodeEnv: z.string().default('development'),
  publicBaseUrl: z.string().url().optional(),

  openRouterApiKey: z.string().optional().default(''),
  openRouterBaseUrl: z.string().url().default('https://openrouter.ai/api/v1'),
  openRouterSiteUrl: z.string().optional().default(''),
  openRouterSiteName: z.string().optional().default('grolisto'),

  routeSimpleModel: z.string().min(1),
  routeStandardModel: z.string().min(1),
  routeComplexModel: z.string().min(1),
  routeFallbackModel: z.string().min(1),
  routeSimpleMax: z.coerce.number().min(0).max(1),
  routeStandardMax: z.coerce.number().min(0).max(1),

  krogerClientId: z.string().optional().default(''),
  krogerClientSecret: z.string().optional().default(''),
  krogerApiBase: z.string().url(),
  scotrUseMock: z.boolean(),
  scotrCacheTtlMs: z.coerce.number().int().positive(),
  scotrDefaultZip: z.string().min(3),
  openPricesBase: z.string().url().optional(),
  openPricesEnabled: z.boolean().default(false),

  qdrantUrl: z.string().url(),
  qdrantApiKey: z.string().optional().default(''),
  qdrantRecipes: z.string().min(1),
  qdrantIngredients: z.string().min(1),
  qdrantPrefs: z.string().min(1),
  qdrantPlans: z.string().min(1),
  embeddingModel: z.string().min(1),
  rerankModel: z.string().min(1),

  authJwtSecret: z.string().min(16),
  authJwtTtl: z.string().min(1),
  authUsersPath: z.string().min(1),
  defaultCalorieGoal: z.coerce.number().positive(),
  defaultWeeklyBudget: z.coerce.number().positive(),
  fdcApiKey: z.string().optional().default(''),
  fdcBaseUrl: z.string().url(),
  fdcCacheTtlMs: z.coerce.number().int().positive(),

  chatSessionsPath: z.string().min(1),
  chatContextTokenBudget: z.coerce.number().int().positive(),
  chatRecentTurns: z.coerce.number().int().positive(),
  chatSummaryTriggerTurns: z.coerce.number().int().positive(),
  chatMaxMessageChars: z.coerce.number().int().positive(),

  prefsPath: z.string().min(1),
  noveltyDecay: z.coerce.number().min(0).max(1),
  noveltyFloor: z.coerce.number().min(0).max(1),

  corsOrigins: z.string().optional().default(''),
  httpTimeoutMs: z.coerce.number().int().positive().default(15000),
  httpRetries: z.coerce.number().int().min(0).max(5).default(2),
  rateLimitWindowMs: z.coerce.number().int().positive().default(60000),
  rateLimitAuthMax: z.coerce.number().int().positive().default(20),
  rateLimitChatMax: z.coerce.number().int().positive().default(30),
  rateLimitApiMax: z.coerce.number().int().positive().default(120),
  planNutrition: z.boolean().default(true),
});

export function loadConfig(env = process.env) {
  const raw = {
    port: clean(env.PORT),
    nodeEnv: clean(env.NODE_ENV),
    publicBaseUrl: clean(env.PUBLIC_BASE_URL) || undefined,

    openRouterApiKey: clean(env.OPENROUTER_API_KEY),
    openRouterBaseUrl: clean(env.OPENROUTER_BASE_URL),
    openRouterSiteUrl: clean(env.OPENROUTER_SITE_URL),
    openRouterSiteName: clean(env.OPENROUTER_SITE_NAME),

    routeSimpleModel: clean(env.ROUTE_SIMPLE_MODEL),
    routeStandardModel: clean(env.ROUTE_STANDARD_MODEL),
    routeComplexModel: clean(env.ROUTE_COMPLEX_MODEL),
    routeFallbackModel: clean(env.ROUTE_FALLBACK_MODEL),
    routeSimpleMax: clean(env.ROUTE_COMPLEXITY_SIMPLE_MAX),
    routeStandardMax: clean(env.ROUTE_COMPLEXITY_STANDARD_MAX),

    krogerClientId: clean(env.KROGER_CLIENT_ID),
    krogerClientSecret: clean(env.KROGER_CLIENT_SECRET),
    krogerApiBase: clean(env.KROGER_API_BASE),
    scotrUseMock: bool(env.SCOTR_USE_MOCK),
    scotrCacheTtlMs: clean(env.SCOTR_CACHE_TTL_MS),
    scotrDefaultZip: clean(env.SCOTR_DEFAULT_ZIP),
    openPricesBase: clean(env.OPEN_PRICES_BASE) || undefined,
    openPricesEnabled: bool(env.OPEN_PRICES_ENABLED),

    qdrantUrl: clean(env.QDRANT_URL),
    qdrantApiKey: clean(env.QDRANT_API_KEY),
    qdrantRecipes: clean(env.QDRANT_COLLECTION_RECIPES),
    qdrantIngredients: clean(env.QDRANT_COLLECTION_INGREDIENTS),
    qdrantPrefs: clean(env.QDRANT_COLLECTION_PREFS),
    qdrantPlans: clean(env.QDRANT_COLLECTION_PLANS),
    embeddingModel: clean(env.EMBEDDING_MODEL),
    rerankModel: clean(env.RERANK_MODEL),

    authJwtSecret: clean(env.AUTH_JWT_SECRET),
    authJwtTtl: clean(env.AUTH_JWT_TTL),
    authUsersPath: clean(env.AUTH_USERS_PATH),
    defaultCalorieGoal: clean(env.DEFAULT_CALORIE_GOAL),
    defaultWeeklyBudget: clean(env.DEFAULT_WEEKLY_BUDGET),
    fdcApiKey: clean(env.FDC_API_KEY),
    fdcBaseUrl: clean(env.FDC_BASE_URL),
    fdcCacheTtlMs: clean(env.FDC_CACHE_TTL_MS),

    chatSessionsPath: clean(env.CHAT_SESSIONS_PATH),
    chatContextTokenBudget: clean(env.CHAT_CONTEXT_TOKEN_BUDGET),
    chatRecentTurns: clean(env.CHAT_RECENT_TURNS),
    chatSummaryTriggerTurns: clean(env.CHAT_SUMMARY_TRIGGER_TURNS),
    chatMaxMessageChars: clean(env.CHAT_MAX_MESSAGE_CHARS),

    prefsPath: clean(env.PREFS_PATH),
    noveltyDecay: clean(env.NOVELTY_DECAY),
    noveltyFloor: clean(env.NOVELTY_FLOOR),

    corsOrigins: clean(env.CORS_ORIGINS),
    httpTimeoutMs: clean(env.HTTP_TIMEOUT_MS),
    httpRetries: clean(env.HTTP_RETRIES),
    rateLimitWindowMs: clean(env.RATE_LIMIT_WINDOW_MS),
    rateLimitAuthMax: clean(env.RATE_LIMIT_AUTH_MAX),
    rateLimitChatMax: clean(env.RATE_LIMIT_CHAT_MAX),
    rateLimitApiMax: clean(env.RATE_LIMIT_API_MAX),
    planNutrition: bool(env.PLAN_NUTRITION),
  };

  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    const missing = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`);
    throw new Error(
      `Invalid config — set required env vars (see .env.example).\n${missing.join('\n')}`,
    );
  }
  const data = {
    ...parsed.data,
    corsAllowedOrigins: [
      ...csv(parsed.data.corsOrigins),
      ...csv(parsed.data.publicBaseUrl),
      ...(parsed.data.nodeEnv === 'production' ? [] : ['http://localhost:3847', 'http://127.0.0.1:3847']),
    ],
  };
  if (parsed.data.routeStandardMax < parsed.data.routeSimpleMax) {
    throw new Error('Invalid config — ROUTE_COMPLEXITY_STANDARD_MAX must be >= ROUTE_COMPLEXITY_SIMPLE_MAX');
  }
  return Object.freeze(data);
}

export const config = loadConfig();
export { bool as parseBool, clean as cleanEnv };
