import { Router } from 'express';
import { allocatePlan } from '../services/planner/allocate.js';
import { optionalAuth } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { planSchema } from '../lib/validation.js';
import { resolveUserId } from '../lib/ownership.js';

const router = Router();

router.post('/', optionalAuth, validateBody(planSchema), async (req, res, next) => {
  try {
    const userId = resolveUserId(req, req.body.userId);
    const result = await allocatePlan({ ...req.body, userId });
    res.json(result);
  } catch (err) {
    next(err);
  }
});

export default router;
