import { Router } from 'express';
import {
  handleUserTurn,
  handleUserTurnStream,
  openSession,
  patchSessionContext,
} from '../services/chat/orchestrate.js';
import { loadSession, listSessions, deleteSession } from '../services/chat/sessions.js';
import { optionalAuth } from '../middleware/auth.js';
import { validateBody, validateParam } from '../middleware/validate.js';
import {
  chatMessageSchema,
  safeIdParam,
  sessionCreateSchema,
  sessionPatchSchema,
} from '../lib/validation.js';
import { assertSessionAccess, resolveUserId } from '../lib/ownership.js';

const router = Router();

function sseWrite(res, event, data) {
  res.write(`event: ${event}\n`);
  res.write(`data: ${JSON.stringify(data)}\n\n`);
}

router.post('/sessions', optionalAuth, validateBody(sessionCreateSchema), async (req, res, next) => {
  try {
    const body = req.body || {};
    const session = await openSession({
      userId: resolveUserId(req, body.userId),
      title: body.title,
      workingMemory: body.workingMemory || body.context || undefined,
    });
    res.status(201).json({
      session: {
        id: session.id,
        userId: session.userId,
        title: session.title,
        workingMemory: session.workingMemory,
        createdAt: session.createdAt,
      },
    });
  } catch (err) {
    next(err);
  }
});

router.get('/sessions', optionalAuth, async (req, res, next) => {
  try {
    const sessions = await listSessions(resolveUserId(req, req.query.userId), {
      limit: Number(req.query.limit) || 20,
    });
    res.json({ sessions });
  } catch (err) {
    next(err);
  }
});

router.get(
  '/sessions/:id',
  optionalAuth,
  validateParam(safeIdParam, 'id'),
  async (req, res, next) => {
    try {
      const session = await loadSession(req.params.id);
      if (!session) {
        res.status(404).json({ error: 'session not found' });
        return;
      }
      assertSessionAccess(session, req, req.query.userId);
      res.json({
        session: {
          id: session.id,
          userId: session.userId,
          title: session.title,
          messages: session.messages,
          workingMemory: session.workingMemory,
          pinnedFacts: session.pinnedFacts,
          rollingSummary: session.rollingSummary,
          meta: session.meta,
          updatedAt: session.updatedAt,
        },
      });
    } catch (err) {
      next(err);
    }
  },
);

router.patch(
  '/sessions/:id/context',
  optionalAuth,
  validateParam(safeIdParam, 'id'),
  validateBody(sessionPatchSchema),
  async (req, res, next) => {
    try {
      const body = req.body || {};
      const session = await patchSessionContext(req.params.id, {
        userId: resolveUserId(req, body.userId),
        workingMemory: body.workingMemory || body.context || body,
        req,
      });
      res.json({
        session: {
          id: session.id,
          workingMemory: session.workingMemory,
          title: session.title,
          updatedAt: session.updatedAt,
        },
      });
    } catch (err) {
      next(err);
    }
  },
);

router.post(
  '/sessions/:id/messages',
  optionalAuth,
  validateParam(safeIdParam, 'id'),
  validateBody(chatMessageSchema),
  async (req, res, next) => {
    try {
      const body = req.body || {};
      const result = await handleUserTurn({
        sessionId: req.params.id,
        userId: resolveUserId(req, body.userId),
        content: body.content ?? body.message,
        workingMemoryPatch: body.workingMemory || body.context || null,
        feedback: body.feedback || null,
        req,
      });
      res.json(result);
    } catch (err) {
      next(err);
    }
  },
);

router.post(
  '/sessions/:id/messages/stream',
  optionalAuth,
  validateParam(safeIdParam, 'id'),
  validateBody(chatMessageSchema),
  async (req, res, next) => {
    try {
      const body = req.body || {};
      res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('Connection', 'keep-alive');
      res.flushHeaders?.();

      await handleUserTurnStream(
        {
          sessionId: req.params.id,
          userId: resolveUserId(req, body.userId),
          content: body.content ?? body.message,
          workingMemoryPatch: body.workingMemory || body.context || null,
          feedback: body.feedback || null,
          req,
        },
        async (event, data) => {
          sseWrite(res, event, data);
        },
      );
      res.end();
    } catch (err) {
      if (res.headersSent) {
        sseWrite(res, 'error', { error: err.message || 'stream failed' });
        res.end();
        return;
      }
      next(err);
    }
  },
);

router.delete(
  '/sessions/:id',
  optionalAuth,
  validateParam(safeIdParam, 'id'),
  async (req, res, next) => {
    try {
      const session = await loadSession(req.params.id);
      if (!session) {
        res.status(404).json({ error: 'session not found' });
        return;
      }
      assertSessionAccess(session, req, req.query.userId);
      const ok = await deleteSession(req.params.id);
      if (!ok) {
        res.status(404).json({ error: 'session not found' });
        return;
      }
      res.status(204).end();
    } catch (err) {
      next(err);
    }
  },
);

router.post('/', optionalAuth, validateBody(sessionCreateSchema), async (req, res, next) => {
  try {
    const body = req.body || {};
    const userId = resolveUserId(req, body.userId);
    const session = await openSession({
      userId,
      workingMemory: body.context || body.workingMemory,
    });

    const prior = Array.isArray(body.messages) ? body.messages : [];
    const lastUser = [...prior].reverse().find((m) => m.role === 'user');
    const content =
      body.content ||
      body.message ||
      lastUser?.content ||
      prior.filter((m) => m.role === 'user').slice(-1)[0]?.content;

    if (!content) {
      res.status(400).json({ error: 'content or messages[].user required' });
      return;
    }

    if (prior.length) {
      const { appendMessage, saveSession } = await import('../services/chat/sessions.js');
      for (const m of prior) {
        if (m === lastUser) continue;
        if (m.role === 'user' || m.role === 'assistant') {
          appendMessage(session, { role: m.role, content: String(m.content || '') });
        }
      }
      await saveSession(session);
    }

    const result = await handleUserTurn({
      sessionId: session.id,
      userId,
      content,
      workingMemoryPatch: body.context || body.workingMemory || null,
      feedback: body.feedback || body.context?.feedback || null,
      req,
    });

    res.json({
      ...result,
      reply: result.reply,
    });
  } catch (err) {
    next(err);
  }
});

export default router;
