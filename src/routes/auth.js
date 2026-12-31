import { Router } from 'express';
import { createUser, verifyLogin, publicUser, updateProfile, findUserById } from '../services/auth/users.js';
import { signToken } from '../services/auth/tokens.js';
import { requireAuth } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { loginSchema, profilePatchSchema, signupSchema } from '../lib/validation.js';

const router = Router();

router.post('/signup', validateBody(signupSchema), async (req, res, next) => {
  try {
    const { email, password, name } = req.body || {};
    const user = await createUser({ email, password, name });
    const token = signToken(user);
    res.status(201).json({ token, user: publicUser(user) });
  } catch (err) {
    next(err);
  }
});

router.post('/login', validateBody(loginSchema), async (req, res, next) => {
  try {
    const { email, password } = req.body || {};
    const user = await verifyLogin(email, password);
    const token = signToken(user);
    res.json({ token, user: publicUser(user) });
  } catch (err) {
    next(err);
  }
});

router.get('/me', requireAuth, async (req, res, next) => {
  try {
    const user = await findUserById(req.userId);
    res.json({ user: publicUser(user) });
  } catch (err) {
    next(err);
  }
});

router.patch('/me', requireAuth, validateBody(profilePatchSchema), async (req, res, next) => {
  try {
    const user = await updateProfile(req.userId, req.body || {});
    res.json({ user: publicUser(user) });
  } catch (err) {
    next(err);
  }
});

export default router;
