import { config } from '../../lib/config.js';
import { logger } from '../../lib/logger.js';
import { fetchWithRetry } from '../../lib/http.js';

function headers() {
  const h = {
    Authorization: `Bearer ${config.openRouterApiKey}`,
    'Content-Type': 'application/json',
  };
  if (config.openRouterSiteUrl) h['HTTP-Referer'] = config.openRouterSiteUrl;
  if (config.openRouterSiteName) h['X-Title'] = config.openRouterSiteName;
  return h;
}

function requireKey() {
  if (!config.openRouterApiKey) {
    throw new Error('OPENROUTER_API_KEY is not set');
  }
}

/**
 * Thin OpenRouter HTTP client. No model IDs hardcoded — caller passes model.
 */
export async function openRouterChat({ model, messages, temperature = 0.4, responseFormat }) {
  requireKey();
  if (!model) {
    throw new Error('model is required (routed via ROUTE_* model tiers)');
  }

  const body = {
    model,
    messages,
    temperature,
  };
  if (responseFormat) body.response_format = responseFormat;

  const res = await fetchWithRetry(`${config.openRouterBaseUrl}/chat/completions`, {
    method: 'POST',
    headers: headers(),
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const text = await res.text();
    logger.error('openrouter_error', { status: res.status, text: text.slice(0, 500) });
    throw new Error(`OpenRouter ${res.status}: ${text.slice(0, 200)}`);
  }

  const json = await res.json();
  const content = json?.choices?.[0]?.message?.content ?? '';
  return { content, raw: json, model };
}

export async function* openRouterChatStream({ model, messages, temperature = 0.4 }) {
  requireKey();
  if (!model) {
    throw new Error('model is required (routed via ROUTE_* model tiers)');
  }

  const res = await fetchWithRetry(`${config.openRouterBaseUrl}/chat/completions`, {
    method: 'POST',
    headers: headers(),
    body: JSON.stringify({ model, messages, temperature, stream: true }),
    retries: 0,
    timeoutMs: Math.max(config.httpTimeoutMs, 60000),
  });

  if (!res.ok) {
    const text = await res.text();
    logger.error('openrouter_stream_error', { status: res.status, text: text.slice(0, 500) });
    throw new Error(`OpenRouter ${res.status}: ${text.slice(0, 200)}`);
  }

  if (!res.body) {
    const json = await res.json().catch(() => ({}));
    const content = json?.choices?.[0]?.message?.content ?? '';
    if (content) yield content;
    return;
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() || '';
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed.startsWith('data:')) continue;
      const data = trimmed.slice(5).trim();
      if (!data || data === '[DONE]') continue;
      try {
        const json = JSON.parse(data);
        const delta = json?.choices?.[0]?.delta?.content;
        if (delta) yield delta;
      } catch {
        /* ignore malformed SSE chunks */
      }
    }
  }
}

export async function openRouterEmbed({ model, input }) {
  requireKey();
  const embedModel = model || config.embeddingModel;
  if (!embedModel) throw new Error('EMBEDDING_MODEL is not set');

  const res = await fetchWithRetry(`${config.openRouterBaseUrl}/embeddings`, {
    method: 'POST',
    headers: headers(),
    body: JSON.stringify({ model: embedModel, input }),
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`OpenRouter embeddings ${res.status}: ${text.slice(0, 200)}`);
  }
  const json = await res.json();
  return json?.data?.[0]?.embedding ?? [];
}
