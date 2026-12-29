# StudyFlow Core API (`services/api`)

> **Status:** Implemented (Phase 1, including completion items) — NestJS API with PostgreSQL/Prisma, authentication, workspaces, member management, collections, notes, Redis-backed rate limiting, and readiness checks.

## Stack

- NestJS 11 + TypeScript (Express adapter, `/v1` global prefix)
- PostgreSQL + Prisma 6 (migrations in `prisma/migrations/`)
- Redis via ioredis (auth rate limiting + readiness dependency)
- Cookie/bearer session auth with Node `scrypt` password hashing (ADR-0006)
- Shared contracts from `@studyflow/contracts`

## Implemented surface (Phase 1)

- `GET /v1/health/live`, `GET /v1/health/ready` (reports PostgreSQL and Redis)
- `POST /v1/auth/register`, `POST /v1/auth/login` (rate limited per IP and action), `POST /v1/auth/logout`, `GET /v1/auth/me`
- `GET /v1/workspaces?q=&limit=&offset=` → `{ items, total, limit, offset }`, `POST /v1/workspaces`, `GET|PATCH|DELETE /v1/workspaces/:workspaceId`
- `GET|POST /v1/workspaces/:workspaceId/members`, `PATCH|DELETE /v1/workspaces/:workspaceId/members/:memberId` — add existing users by email, change roles, remove/leave; enforced hierarchy (`VIEWER` < `EDITOR` < `ADMIN` < `OWNER`) and last-owner invariant (`409 CONFLICT`)
- `GET|POST /v1/workspaces/:workspaceId/collections`, `PATCH|DELETE .../collections/:collectionId`
- `GET /v1/workspaces/:workspaceId/notes?collectionId=&q=&sort=&limit=&offset=` → paginated metadata (`sort`: `updated_desc` | `updated_asc` | `title_asc`), `POST .../notes`, `GET|PATCH|DELETE .../notes/:noteId` (optimistic concurrency via `version`)
- Unified `{ data, meta }` success envelope, `{ error, meta }` error envelope, `X-Request-Id` propagation, structured access logs, validation errors as `422 VALIDATION_FAILED`.

Rate limiting: fixed window in Redis, default 20 requests per 60 seconds per IP and action (`AUTH_RATE_LIMIT_MAX`, `AUTH_RATE_LIMIT_WINDOW_SECONDS`), returning `429 RATE_LIMITED` with `Retry-After`; fails open on Redis outage.

The `documents` table exists in the Prisma schema for Phase 2 (file upload / ingestion); no document endpoints exist yet.

## Commands

```bash
# Apply migrations to the local database (defaults to localhost:5433/studyflow)
pnpm --filter @studyflow/api exec prisma migrate deploy

pnpm --filter @studyflow/api start:dev   # http://localhost:3001/v1
pnpm --filter @studyflow/api build
pnpm --filter @studyflow/api test        # unit tests (15)
pnpm --filter @studyflow/api test:e2e    # needs PostgreSQL + Redis; creates studyflow_test, applies migrations, runs e2e (20)
```

Configuration comes from environment variables (see `.env.example`); development defaults in `src/config/app-config.ts` work without a `.env` file.

## Planned

- Object storage uploads/downloads, document ingestion orchestration (Phase 2)
- Redis-backed queues, session caching, AI service client + SSE relay (Phase 2–3)
- Learning plans, review schedules, sync APIs (Phase 4–5)
