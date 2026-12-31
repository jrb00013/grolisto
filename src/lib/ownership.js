export function resolveUserId(req, candidate) {
  const claimed = candidate ? String(candidate) : '';
  if (req.userId) {
    if (claimed && claimed !== req.userId && claimed !== 'default') {
      const err = new Error('user mismatch');
      err.status = 403;
      throw err;
    }
    return req.userId;
  }
  return claimed || 'default';
}

export function assertSessionAccess(session, req, claimedUserId) {
  if (!session) return;
  const requester = req.userId || claimedUserId || 'default';
  if (!session.userId || session.userId === 'default' || session.userId === requester) return;
  if (req.userId && session.userId === req.userId) return;
  const err = new Error('session belongs to another user');
  err.status = 403;
  throw err;
}

export function assertPrefsAccess(req, userId) {
  if (!req.userId) return userId;
  if (userId === req.userId || userId === 'default') return req.userId;
  const err = new Error('cannot access another user prefs');
  err.status = 403;
  throw err;
}
