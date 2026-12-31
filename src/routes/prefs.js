import { Router } from 'express';
import { loadPrefs, savePrefs } from '../services/prefs/store.js';
import { optionalAuth } from '../middleware/auth.js';
import { validateBody, validateParam } from '../middleware/validate.js';
import { prefsWriteSchema, safeIdParam } from '../lib/validation.js';
import { assertPrefsAccess } from '../lib/ownership.js';

const router = Router();

router.get('/:userId', optionalAuth, validateParam(safeIdParam, 'userId'), async (req, res, next) => {
  try {
    const userId = assertPrefsAccess(req, req.params.userId);
    res.json(await loadPrefs(userId));
  } catch (err) {
    next(err);
  }
});

router.post(
  '/:userId',
  optionalAuth,
  validateParam(safeIdParam, 'userId'),
  validateBody(prefsWriteSchema),
  async (req, res, next) => {
    try {
      const userId = assertPrefsAccess(req, req.params.userId);
      const current = await loadPrefs(userId);
      const body = req.body || {};
      const merged = {
        ...current,
        ...body,
        likes: body.likes ?? current.likes,
        allergies: body.allergies ?? current.allergies,
        dislikes: body.dislikes ?? current.dislikes,
        taste: body.taste ?? current.taste,
      };
      res.json(await savePrefs(userId, merged));
    } catch (err) {
      next(err);
    }
  },
);

export default router;
