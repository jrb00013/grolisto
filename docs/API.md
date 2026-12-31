# Grolisto HTTP API

| Method | Path | Body / query | Notes |
|---|---|---|---|
| GET | `/api/health` | — | service status |
| GET | `/api/stores` | `zip`, `lat`, `lng` | Scotr nearby stores |
| POST | `/api/stores/compare` | `{ storeIds?, zip?, ingredients[] }` | basket compare |
| POST | `/api/plan` | `{ budget, days, meals[], allergies[], likes[], storeId, zip, notes?, userId? }` | meal plan |
| POST | `/api/chat/sessions` | `{ userId?, workingMemory? }` | create session |
| POST | `/api/chat/sessions/:id/messages` | `{ content, workingMemory? }` | server-owned turn |
| POST | `/api/chat/sessions/:id/messages/stream` | same as messages | SSE tokens + final reply |
| PATCH | `/api/chat/sessions/:id/context` | `{ workingMemory }` | sync plan/budget |
| POST | `/api/chat` | legacy one-shot | prefer sessions |
| GET | `/api/health/metrics` | — | in-process counters |
| POST | `/api/auth/signup` `/login` | email/password | JWT |
| GET/PATCH | `/api/auth/me` | Bearer token | profile |

See [CHAT.md](CHAT.md).
| GET/POST | `/api/prefs/:userId` | prefs JSON | continuous learning store |

Static UI: `/` (Express `public/`).

## CORS

Set `CORS_ORIGINS` to a comma-separated allowlist. Non-production also allows `http://localhost:3847` and `http://127.0.0.1:3847`. Requests without an Origin header (same-origin / curl) are accepted.

## Security

The API validates ids and request bodies, rate-limits auth/chat/API traffic, writes JSON atomically, and sends standard browser security headers. Authenticated callers can only read or mutate their own prefs and chat sessions.
