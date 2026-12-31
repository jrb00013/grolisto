export function validateBody(schema) {
  return (req, res, next) => {
    const parsed = schema.safeParse(req.body || {});
    if (!parsed.success) {
      res.status(400).json({
        error: 'invalid request body',
        issues: parsed.error.issues.map((i) => ({
          path: i.path.join('.'),
          message: i.message,
        })),
      });
      return;
    }
    req.body = parsed.data;
    next();
  };
}

export function validateQuery(schema) {
  return (req, res, next) => {
    const parsed = schema.safeParse(req.query || {});
    if (!parsed.success) {
      res.status(400).json({
        error: 'invalid query parameters',
        issues: parsed.error.issues.map((i) => ({
          path: i.path.join('.'),
          message: i.message,
        })),
      });
      return;
    }
    req.validatedQuery = parsed.data;
    next();
  };
}

export function validateParam(schema, name = 'id') {
  return (req, res, next) => {
    const parsed = schema.safeParse(req.params[name]);
    if (!parsed.success) {
      res.status(400).json({ error: `invalid ${name}` });
      return;
    }
    req.params[name] = parsed.data;
    next();
  };
}
