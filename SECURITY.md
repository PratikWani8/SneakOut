# Security Policy & Architecture — SneakOut

This document describes the security controls, privacy guarantees, environment configuration, and testing procedures implemented in **SneakOut**.

## 1. Reporting a Vulnerability

If you discover a security vulnerability, **do not open a public issue**. Please report it privately to the repository maintainers with:

- A clear description of the vulnerability and potential impact.
- Steps to reproduce (or proof-of-concept).
- Any suggested remediation.

## 2. Implemented Security Controls

### Authentication & Session Management
- Passwords hashed with `bcryptjs` (cost factor `12`).
- Password strength policy enforced on registration (`8–128` characters, letters + at least one digit/symbol, common weak password blocklist).
- Equalized login timing using a dummy `bcrypt.compare` hash when an email does not exist, and identical error messages for invalid email vs. wrong password.
- JWTs signed and verified with pinned `HS256` algorithm, `issuer`, `audience`, and unique `jti`.
- Issued via both `HttpOnly; SameSite=Lax` cookie (`Secure` in production) and Bearer token response for compatibility.
- Logout and account deletion revoke tokens immediately via bounded `jti` revocation list **and** atomic `tokenVersion` increment on the `User` record.
- `password` and `claimedMatchIds` fields are excluded from Mongoose default queries (`select: false`) and stripped by `sanitizeUser`.
- Production refuses to start if `JWT_SECRET` is missing, a placeholder, or shorter than 32 characters.

### GPS & Location Privacy
- Explicit location consent prompt on `HomeScreen` and outdoor safety confirmation gate before Real GPS matches.
- `navigator.geolocation.watchPosition` is stopped immediately when a match ends, the player leaves, permission is revoked (`PERMISSION_DENIED`), or `MatchScreen` unmounts.
- Precise coordinates are **never logged** to console or returned in error messages.
- Backend validates finite latitude/longitude bounds, GPS accuracy (`GPS_MAX_ACCURACY_M`), minimum update interval (`GPS_MIN_UPDATE_INTERVAL_MS`), and maximum movement speed (`MAX_GPS_SPEED_MPS`) to block teleportation.
- Live coordinates are broadcast **only** to authorized participants inside the same active room (`socket.to('room:' + roomId)`).
- **Retention policy:** In-memory match positions are cleared immediately on `match:end` and purged periodically after `MATCH_RETENTION_MS` (default 10 minutes).

### Socket.IO & Real-Time Anti-Cheat
- `io.use(...)` handshake authentication verifies JWTs from `socket.handshake.auth.token`, `Authorization`, or `HttpOnly` cookie.
- Guest sockets are **disabled in production** (`ALLOW_GUEST_SOCKETS=false`).
- Actor identities are derived exclusively from verified socket session data; impersonating another `playerId` is rejected.
- Per-socket, per-event sliding-window rate limiting on all events and `16 KB` `maxHttpBufferSize` frame cap.
- Server-authoritative upgrade verification on `player:cloak` (`cloak_plus`), `player:scan` (`long_range_scanner`, `quick_recharge`), phase transitions (`isValidPhaseTransition`), and tagging distance (`<= 15m`).

### REST API & Database Security
- Helmet security headers with explicit CSP, `X-Content-Type-Options`, `Referrer-Policy`, `crossOriginResourcePolicy: same-site`, and production HSTS.
- Strict CORS allowlist (wildcard `*` rejected when credentials are enabled), `DELETE` method explicitly allowed.
- Global NoSQL injection & prototype pollution sanitization middleware (`sanitizeNoSqlMiddleware`).
- IDOR & membership checks on `/api/rooms/:roomId`, `/api/rooms/:roomId/leave`, `/api/matches/:matchId`, `/api/matches/:matchId/start`, and `/api/matches/:matchId/end`.
- Atomic conditional MongoDB updates (`findOneAndUpdate`) for `/api/shop/purchase`, `/api/matches/client-complete`, and `/api/achievements/claim` to prevent double-spends and duplicate claims.
- Server-side `ALLOWED_ACHIEVEMENTS` allowlist and `computeSafeLevelFromXp`.
- **Production fail-safe:** When `NODE_ENV=production`, `connectDatabase()` throws and refuses to start if MongoDB is unreachable instead of falling back to an in-memory store.
- MongoDB connection URI credentials are redacted in logs via `redactMongoUri`.

### Frontend Security
- `PuneMap.tsx` escapes all marker labels (`escapeHtml`) and validates marker hex colors (`safeHexColor`) before passing HTML to Leaflet `L.divIcon`.
- `api.ts` uses `credentials: 'include'` and `socket.ts` passes `auth: { token }` with `withCredentials: true`.
- No server-side secrets are exposed in `VITE_*` variables.

## 3. Environment Variables

See `server/.env.example` and `client/.env.example`.

| Variable | Purpose | Production Requirement |
| :--- | :--- | :--- |
| `JWT_SECRET` | HS256 signing key | **Required**, >= 32 random chars |
| `JWT_ISSUER` / `JWT_AUDIENCE` | JWT claim validation | Set to production identifiers |
| `MONGODB_URI` | MongoDB connection string | **Required**; fallback forbidden |
| `CORS_ORIGIN` | Allowed origins (comma-separated) | Exact HTTPS origins; no `*` |
| `ALLOW_GUEST_SOCKETS` | Dev-only unauthenticated sockets | `false` |
| `ALLOW_MEMORY_DB_FALLBACK` | Dev-only in-memory DB fallback | `false` |
| `MAX_GPS_SPEED_MPS` | Anti-teleport threshold (m/s) | Default `55` |
| `GPS_MAX_ACCURACY_M` | Max accepted GPS inaccuracy (m) | Default `150` |
| `MATCH_RETENTION_MS` | Max retention for live match GPS state | Default `600000` (10 min) |

## 4. Running Security Tests

From the repository root:

```bash
npm run test:security
```

Or from `server/`:

```bash
npm run test:security
```

## 5. Remaining Limitations & Recommendations

- **Distributed Revocation & Rate Limits:** Token `jti` revocation and Socket.IO rate limiting are stored in process memory (`tokenVersion` is persisted in MongoDB). For horizontal multi-instance deployments, move rate limits and `jti` revocation to Redis.
- **Dependency Audit:** Run `npm audit` in an environment with registry access before each production release.
- **Guest LocalStorage State:** Guest/offline progression in `localStorage` is client-side only and is never trusted for server-authoritative gems, XP, shop purchases, or leaderboard ranking.
- **Client Token Persistence:** For maximum XSS resilience, migrate the client away from storing the Bearer token in `localStorage` once all production deployments serve frontend and API on the same HTTPS site with `HttpOnly` cookies and CSRF double-submit tokens.
