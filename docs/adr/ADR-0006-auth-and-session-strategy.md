# ADR-0006: Auth and Session Strategy (Phase 1)

- **Status:** Accepted
- **Date:** 2026-12-29
- **Deciders:** StudyFlow maintainers (Phase 1)

## Context

ADR-0005 deferred the public authentication mechanism (session cookie vs. token) to Phase 1. The Phase 1 exit criteria require a user to sign in through the web client and keep data scoped to their account without introducing email, OAuth, or external identity infrastructure yet.

## Decision

1. **Credentials authentication** — users register and sign in with email + password. Passwords are hashed with Node's built-in `scrypt` (per-password random salt, 64-byte derived key, constant-time comparison). No native dependency is required.
2. **Opaque server-side sessions** — a successful login/registration issues a random 256-bit token. Only its SHA-256 hash is stored in the `sessions` table together with `userId` and `expiresAt` (default TTL: 30 days, `SESSION_TTL_DAYS`). Sessions are revoked by deleting the row on logout.
3. **Dual transport** — the session token is accepted either as an `Authorization: Bearer <token>` header or via the `HttpOnly; SameSite=Lax; Path=/` cookie `studyflow_session` (Secure in production). The API sets the cookie on login/register and clears it on logout; the web client relies on the cookie and never stores the token in JavaScript-readable storage.
4. **CORS** — the API enables credentials for the configured `CORS_ORIGINS` list (default `http://localhost:3000`) and exposes `X-Request-Id`.
5. **Authorization** — workspace-scoped operations check membership and minimum role (`VIEWER` < `EDITOR` < `ADMIN` < `OWNER`) in `services/api` on every request.

CSRF protection relies on `SameSite=Lax` plus the CORS allowlist for Phase 1; dedicated CSRF tokens are deferred until cookie-authenticated state-changing cross-site flows exist.

## Consequences

- Sessions can be revoked immediately (unlike stateless JWTs) and no signing secret needs rotation for Phase 1.
- Every authenticated request performs one indexed session lookup by token hash.
- Self-service password reset, email verification, OAuth, and workspace invitations are not implemented; they remain planned follow-ups.
- The existing `JWT_SECRET` / `JWT_EXPIRES_IN` placeholders in `.env.example` are unused by the current implementation.

## Phase 1 Completion Addendum

- **Rate limiting:** `POST /v1/auth/register` and `POST /v1/auth/login` are protected by a Redis-backed fixed-window rate limiter (default 20 requests per 60 seconds per IP and action; `AUTH_RATE_LIMIT_MAX`, `AUTH_RATE_LIMIT_WINDOW_SECONDS`). Exceeding it returns `429 RATE_LIMITED` with `Retry-After`. The limiter fails open if Redis is unavailable while readiness still reports Redis as unavailable.
- **CSRF evaluation:** cookie sessions keep `SameSite=Lax` and the `CORS_ORIGINS` allowlist; no cross-site cookie-authenticated write flow exists in Phase 1. Dedicated CSRF tokens are required before adding any cross-site cookie flow or a public deployment.
- **Not implemented:** password reset and email verification require an email provider decision and remain planned; the `JWT_*` placeholders stay unused.

## Alternatives Considered

- **JWT access tokens only:** revocation is harder and requires key/secret management before it is needed; the `JWT_*` placeholders can be revisited if stateless verification becomes necessary.
- **Magic link / OAuth first:** requires email or third-party identity infrastructure that is out of Phase 1 scope.
- **Local-first identity:** belongs to the Desktop/Mobile sync work (Phase 5).
