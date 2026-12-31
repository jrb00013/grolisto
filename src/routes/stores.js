import { Router } from 'express';
import { findNearbyStores, compareStores } from '../services/scotr/index.js';
import { validateBody, validateQuery } from '../middleware/validate.js';
import { storesCompareSchema, storesQuerySchema } from '../lib/validation.js';

const router = Router();

router.get('/', validateQuery(storesQuerySchema), async (req, res, next) => {
  try {
    const { zip, lat, lng, radiusMiles, limit } = req.validatedQuery;
    const stores = await findNearbyStores({ zip, lat, lng, radiusMiles, limit });
    res.json({ stores });
  } catch (err) {
    next(err);
  }
});

router.post('/compare', validateBody(storesCompareSchema), async (req, res, next) => {
  try {
    const { storeIds, zip, lat, lng, ingredients = [] } = req.body;
    let ids = storeIds;
    if (!ids?.length) {
      const nearby = await findNearbyStores({ zip, lat, lng });
      ids = nearby.slice(0, 5).map((s) => s.id);
    }
    const comparisons = await compareStores(ids, ingredients);
    res.json({ comparisons });
  } catch (err) {
    next(err);
  }
});

export default router;
