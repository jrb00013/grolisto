import { config } from '../../lib/config.js';
import { logger } from '../../lib/logger.js';
import { inc } from '../../lib/metrics.js';
import { assertSessionAccess } from '../../lib/ownership.js';
import { routedChat, routedChatStream } from '../openrouter/modelRouter.js';
import { loadPrefs, savePrefs } from '../prefs/store.js';
import { recordFeedback } from '../prefs/learn.js';
import { retrieveRecipes } from '../rag/retrieve.js';
import {
  loadSession,
  saveSession,
  appendMessage,
  mergeWorkingMemory,
  createSession,
} from './sessions.js';
import { buildContextLayers, packMessages, detectIntent } from './contextPack.js';
import { splitAssistantPayload, maybeSummarizeSession, applyMemoryToSession } from './memory.js';

function assertMessage(content) {
  const text = String(content || '').trim();
  if (!text) {
    const err = new Error('message content required');
    err.status = 400;
    throw err;
  }
  if (text.length > config.chatMaxMessageChars) {
    const err = new Error(`message exceeds CHAT_MAX_MESSAGE_CHARS (${config.chatMaxMessageChars})`);
    err.status = 400;
    throw err;
  }
  return text;
}

async function syncPrefsFromPinned(userId, session, prefs) {
  const pinned = session.pinnedFacts || {};
  const next = {
    ...prefs,
    likes: [...new Set([...(prefs.likes || []), ...(pinned.likes || [])])],
    allergies: [...new Set([...(prefs.allergies || []), ...(pinned.allergies || [])])],
    dislikes: [...new Set([...(prefs.dislikes || []), ...(pinned.dislikes || [])])],
  };
  return savePrefs(userId, next);
}

async function prepareTurn({
  sessionId,
  userId = 'default',
  content,
  workingMemoryPatch = null,
  req = null,
}) {
  if (!config.openRouterApiKey) {
    const err = new Error('OPENROUTER_API_KEY not configured');
    err.status = 503;
    throw err;
  }

  let session = await loadSession(sessionId);
  if (!session) {
    const err = new Error('session not found');
    err.status = 404;
    throw err;
  }
  assertSessionAccess(session, req || {}, userId);
  if (session.userId === 'default' && userId && userId !== 'default') {
    session.userId = userId;
  }

  const text = assertMessage(content);
  if (workingMemoryPatch) mergeWorkingMemory(session, workingMemoryPatch);

  const intent = detectIntent(text);
  session.meta.lastIntent = intent;

  appendMessage(session, { role: 'user', content: text, meta: { intent } });
  await maybeSummarizeSession(session);

  const prefs = await loadPrefs(userId);
  let ragSnippets = [];
  try {
    ragSnippets = await retrieveRecipes({
      query: text,
      meals: session.workingMemory?.meals || [],
      allergies: [
        ...(prefs.allergies || []),
        ...(session.pinnedFacts?.allergies || []),
        ...(session.workingMemory?.allergies || []),
      ],
      likes: [...(prefs.likes || []), ...(session.workingMemory?.likes || [])],
      prefs,
      limit: 5,
    });
  } catch (err) {
    logger.warn('chat_rag_skip', { err: String(err.message || err) });
  }

  let weekCard = null;
  try {
    const { loadCurrentWeek } = await import('../weeks/load.js');
    weekCard = await loadCurrentWeek();
  } catch {
    /* optional */
  }

  const layers = buildContextLayers({ session, prefs, ragSnippets, weekCard });
  const packed = packMessages(layers);
  return { session, text, intent, prefs, packed };
}

async function finalizeTurn({ session, userId, intent, prefs, packed, routed, content, feedback }) {
  const { visible, memory } = splitAssistantPayload(content);
  applyMemoryToSession(session, memory);
  appendMessage(session, {
    role: 'assistant',
    content: visible,
    meta: {
      intent: memory?.intent || intent,
      model: routed.model,
      tier: routed.tier,
      memory: memory || null,
    },
  });

  session.meta.lastRoute = {
    model: routed.model,
    tier: routed.tier,
    complexity: routed.complexity,
  };

  await syncPrefsFromPinned(userId, session, prefs);

  if (feedback?.recipeId) {
    await recordFeedback(userId, {
      recipeId: feedback.recipeId,
      tags: feedback.tags || [],
      liked: Boolean(feedback.liked),
    });
  }

  await saveSession(session);
  inc('chat.turns');

  return {
    sessionId: session.id,
    reply: visible,
    intent: memory?.intent || intent,
    memory: memory || null,
    route: session.meta.lastRoute,
    pack: packed.usage,
    workingMemory: session.workingMemory,
    pinnedFacts: session.pinnedFacts,
    summary: session.rollingSummary || null,
  };
}

function routeTask(session, layersIntent, layers) {
  return {
    days: session.workingMemory?.days || 1,
    mealSlots: session.workingMemory?.meals || ['dinner'],
    allergyCount: layers.profile.allergies.length,
    likedCount: layers.profile.likes.length,
    chatTurns: session.messages.length,
    force: layersIntent === 'plan_edit' || layersIntent === 'swap' ? 'standard' : null,
  };
}

/**
 * Server-owned turn: append user message → pack context → model → memory → persist.
 */
export async function handleUserTurn({
  sessionId,
  userId = 'default',
  content,
  workingMemoryPatch = null,
  feedback = null,
  req = null,
}) {
  const prepared = await prepareTurn({ sessionId, userId, content, workingMemoryPatch, req });
  const routed = await routedChat({
    task: routeTask(prepared.session, prepared.intent, {
      profile: {
        allergies: [
          ...(prepared.prefs.allergies || []),
          ...(prepared.session.pinnedFacts?.allergies || []),
        ],
        likes: [...(prepared.prefs.likes || []), ...(prepared.session.workingMemory?.likes || [])],
      },
    }),
    messages: prepared.packed.messages,
    temperature: 0.4,
  });
  return finalizeTurn({
    session: prepared.session,
    userId,
    intent: prepared.intent,
    prefs: prepared.prefs,
    packed: prepared.packed,
    routed,
    content: routed.content,
    feedback,
  });
}

export async function handleUserTurnStream(opts, emit) {
  const prepared = await prepareTurn(opts);
  const task = routeTask(prepared.session, prepared.intent, {
    profile: {
      allergies: [
        ...(prepared.prefs.allergies || []),
        ...(prepared.session.pinnedFacts?.allergies || []),
      ],
      likes: [...(prepared.prefs.likes || []), ...(prepared.session.workingMemory?.likes || [])],
    },
  });

  await emit('meta', {
    sessionId: prepared.session.id,
    intent: prepared.intent,
    pack: prepared.packed.usage,
  });

  let routed;
  try {
    routed = await routedChatStream({
      task,
      messages: prepared.packed.messages,
      temperature: 0.4,
    });
    for (const chunk of routed.chunks || []) {
      await emit('token', { t: chunk });
    }
  } catch (err) {
    logger.warn('chat_stream_fallback', { err: String(err.message || err) });
    routed = await routedChat({
      task,
      messages: prepared.packed.messages,
      temperature: 0.4,
    });
    if (routed.content) await emit('token', { t: routed.content });
  }

  const result = await finalizeTurn({
    session: prepared.session,
    userId: opts.userId,
    intent: prepared.intent,
    prefs: prepared.prefs,
    packed: prepared.packed,
    routed,
    content: routed.content,
    feedback: opts.feedback,
  });
  await emit('done', result);
  return result;
}

export async function openSession({ userId, workingMemory, title } = {}) {
  return createSession({ userId, workingMemory, title });
}

export async function patchSessionContext(sessionId, { userId, workingMemory, req } = {}) {
  const session = await loadSession(sessionId);
  if (!session) {
    const err = new Error('session not found');
    err.status = 404;
    throw err;
  }
  assertSessionAccess(session, req || {}, userId);
  if (userId) session.userId = userId;
  if (workingMemory) mergeWorkingMemory(session, workingMemory);
  if (!session.title || session.title === 'Kitchen chat') {
    const bits = [
      workingMemory?.zip,
      workingMemory?.budget != null ? `$${workingMemory.budget}` : null,
    ].filter(Boolean);
    if (bits.length) session.title = `Plan ${bits.join(' · ')}`;
  }
  return saveSession(session);
}
