const SAFE_ID = /^[A-Za-z0-9_-]{1,64}$/;

export function assertSafeId(value, label = 'id') {
  const id = String(value ?? '');
  if (!SAFE_ID.test(id)) {
    const err = new Error(`invalid ${label}`);
    err.status = 400;
    throw err;
  }
  return id;
}

export function isSafeId(value) {
  return SAFE_ID.test(String(value ?? ''));
}

export function assertSafePathSegment(value, label = 'id') {
  const id = String(value ?? '');
  if (!isSafeId(id) || id === '.' || id === '..') {
    const err = new Error(`invalid ${label}`);
    err.status = 400;
    throw err;
  }
  return id;
}
