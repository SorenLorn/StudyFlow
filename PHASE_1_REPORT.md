# Phase 1 Report — Workspace Foundation and Web MVP

- **Date:** 2026-12-29 (updated with Phase 1 completion items)
- **Scope:** Account/workspace foundation, member management, notes and collections, shared contracts/SDK/UI packages, and the Next.js web shell. No AI, RAG, upload, or agent functionality was implemented.

## 1. What Was Built

### Packages

| Package              | Status      | Contents                                                                                                                                                                                                                                                             |
| -------------------- | ----------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `packages/contracts` | Implemented | `openapi/public.v1.yaml` (OpenAPI 3.1 for health, auth, workspaces, members, collections, notes with pagination/search), `openapi-typescript` types in `src/generated/public.ts`, error codes + envelope + `Paginated<T>` types                                      |
| `packages/sdk`       | Implemented | `StudyFlowClient` / `createStudyFlowClient` with typed `health`, `auth`, `workspaces` (incl. `addMember`/`updateMember`/`removeMember`), `collections`, `notes` methods; pagination/search params; `StudyFlowApiError`; cookie + bearer transports; timeout handling |
| `packages/ui`        | Implemented | Design tokens (`tokens.css`, `tokens.ts`) and accessible React primitives: `Button`, `Input`, `Textarea`, `Card`, `Alert`                                                                                                                                            |

### `services/api` (NestJS 11 + Prisma 6 + PostgreSQL + Redis)

- Bootstrap: `ConfigModule`, env defaults matching `.env.example` (no `.env` required), `/v1` prefix, CORS with credentials, 2 MB JSON body limit, cookie parsing.
- Cross-cutting: `X-Request-Id` propagation, structured access logs (no bodies/tokens), unified `{ data, meta }` success envelope, unified `{ error, meta }` error envelope, `422 VALIDATION_FAILED` field errors, Prisma `P2002`/`P2025` mapping.
- Prisma schema + migration `20261229061010_init`: `users`, `sessions`, `workspaces`, `workspace_members`, `collections`, `notes`, `documents` (metadata table only, no endpoints yet).
- Auth (ADR-0006): email + password with `scrypt`, opaque 256-bit session tokens stored as SHA-256 hashes, `HttpOnly; SameSite=Lax` cookie or `Authorization: Bearer`, logout revocation.
- Rate limiting: Redis fixed-window limiter on `POST /v1/auth/register` and `POST /v1/auth/login` (default 20 requests / 60 s per IP and action; `AUTH_RATE_LIMIT_MAX`, `AUTH_RATE_LIMIT_WINDOW_SECONDS`); `429 RATE_LIMITED` with `Retry-After`; fails open when Redis is unavailable.
- Redis integration: shared ioredis client; `GET /v1/health/ready` checks PostgreSQL **and** Redis and reports each dependency.
- Authorization: membership + role hierarchy (`VIEWER` < `EDITOR` < `ADMIN` < `OWNER`) checked on every workspace-scoped request; unknown workspaces return 404, non-members 403.
- Member management: add existing users by email (ADMIN+; only OWNER may assign ADMIN; OWNER role not assignable via add), change role (ADMIN+ within rank limits, OWNER may promote/demote anyone, last-owner invariant → `409 CONFLICT`), remove member / leave workspace (ADMIN+ for others, self-leave allowed except last owner).
- List capabilities: `GET /v1/workspaces` and `GET /v1/workspaces/:id/notes` return `{ items, total, limit, offset }` (default `limit=50`, max `100`); workspace search `q` on name/description; notes search `q` on title, `sort` (`updated_desc` default, `updated_asc`, `title_asc`), `collectionId` filter; invalid query values → `422 VALIDATION_FAILED`.
- Endpoints:
  - `GET /v1/health/live`, `GET /v1/health/ready` (postgres + redis)
  - `POST /v1/auth/register` (rate limited), `POST /v1/auth/login` (rate limited), `POST /v1/auth/logout`, `GET /v1/auth/me`
  - `GET /v1/workspaces?q=&limit=&offset=`, `POST /v1/workspaces`, `GET|PATCH|DELETE /v1/workspaces/:id`
  - `GET|POST /v1/workspaces/:id/members`, `PATCH|DELETE /v1/workspaces/:id/members/:memberId`
  - `GET|POST /v1/workspaces/:id/collections`, `PATCH|DELETE .../collections/:collectionId`
  - `GET /v1/workspaces/:id/notes?collectionId=&q=&sort=&limit=&offset=`, `POST .../notes`, `GET|PATCH|DELETE .../notes/:noteId` with optimistic concurrency (`version`, 409 `CONFLICT`)

### `apps/web` (Next.js 16 App Router + React 19)

- `/login`: sign in / create account.
- `/workspaces`: workspace list, create workspace, sign out.
- `/workspaces/[workspaceId]`: collection index + filter, note list, Markdown editor with Write/Preview tabs (`react-markdown`), collection assignment, save with version check, conflict "Reload latest" recovery, note delete, responsive layout, "ink on cool paper" design tokens with a notebook margin-rule + highlighter motif.
- Adapted to the paginated list responses (`data.items`). Member management and search UI are not implemented yet (API/SDK only).

### Tooling and docs

- Root scripts: `build:packages`, `build:api`, `build:web`, `build`, `dev:api`, `dev:web`, `test:api`.
- `pnpm.onlyBuiltDependencies` allows Prisma engine/client build scripts; `ioredis` added to `services/api`.
- Fixed `scripts/check-boundaries.mjs` to resolve workspace package names (`@studyflow/*`) to repository paths instead of comparing names against paths.
- ESLint: added CJS globals and ignored `.github/modernize/.runtime/**`; Prettier: ignores generated files and `apps/web/next-env.d.ts`.
- ADR-0006 (auth & session strategy, with completion addendum for rate limiting + CSRF evaluation), ADR-0007 (task orchestration with pnpm scripts — no Turborepo in Phase 1).
- Updated ADR index, ROADMAP, ARCHITECTURE, DEVELOPMENT, API_CONTRACT, docs index, package READMEs, and root README; `.env.example` documents `AUTH_RATE_LIMIT_MAX` / `AUTH_RATE_LIMIT_WINDOW_SECONDS`.

## 2. Verification Results

All commands were run locally on Windows 11 with Node v24.14.0, pnpm 10.34.10, and the Docker Compose infrastructure (PostgreSQL 16 + pgvector, Redis 7, Qdrant 1.12.4, MinIO) running.

| Check                                               | Result                                                                                                                                                                                                                                                                                                                                  |
| --------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Docker Compose stack startup + health checks        | PASS — all 4 containers healthy; Postgres/pgvector, Redis, Qdrant, MinIO connectivity verified                                                                                                                                                                                                                                          |
| `pnpm install` (workspaces)                         | PASS (Prisma engines downloaded with `PRISMA_ENGINES_MIRROR=https://registry.npmmirror.com/-/binary/prisma` because binaries.prisma.sh was slow from this network)                                                                                                                                                                      |
| `pnpm run build` (contracts + sdk + ui + api + web) | PASS                                                                                                                                                                                                                                                                                                                                    |
| Prisma migrations                                   | PASS — `20261229061010_init` applied to local `studyflow` and `studyflow_test` databases                                                                                                                                                                                                                                                |
| `pnpm --filter @studyflow/api test`                 | PASS — 4 suites, 15 tests (password hashing, IDs/ULID, session utilities, rate limiter)                                                                                                                                                                                                                                                 |
| `pnpm --filter @studyflow/api test:e2e`             | PASS — 2 suites, 20 tests against `studyflow_test` + local Redis (health/readiness, auth, workspaces, collections, notes, optimistic concurrency, member management + role rules + last-owner invariant, search/sort/pagination, auth rate limiting 429 + Retry-After)                                                                  |
| `pnpm --filter @studyflow/web typecheck` / `build`  | PASS (Next.js 16.5.3, 6 routes)                                                                                                                                                                                                                                                                                                         |
| Browser end-to-end flow (Playwright, system Edge)   | PASS — register → create workspace → create note → save → create collection + assign → preview → reload persistence → create/delete scratch note → logout → login → data intact → stale-version save shows conflict and **Reload latest** recovers to v4; no page errors (console only logs expected 401 probes and the deliberate 409) |
| `pnpm check`                                        | PASS (skeleton + boundaries)                                                                                                                                                                                                                                                                                                            |
| `pnpm lint`                                         | PASS                                                                                                                                                                                                                                                                                                                                    |
| `pnpm format:check`                                 | PASS for all new/modified files; pre-existing untouched files fail on this Windows checkout due to CRLF line endings (`core.autocrlf=true`), not content (CI checks out LF)                                                                                                                                                             |

## 3. Not Done / Unverified

- **CI tests were added but not observed remotely.** `.github/workflows/ci.yml` now has an `api-tests` job (PostgreSQL + Redis service containers, `pnpm run build:packages`, `prisma generate`, `pnpm test:api`) in addition to `repository-check`. The workflow YAML was validated locally (parsed and Prettier-checked); a GitHub Actions run has not been observed from this environment.
- **Member management UI and search/pagination UI are not implemented** — APIs and SDK support are complete; the web client adapts to the paginated responses.
- **Email flows are not implemented** (invitations for users without accounts, password reset, email verification) — they need an email provider decision.
- **Redis currently backs rate limiting and readiness only** — session caching and queues are planned for Phase 2.
- **Documents are schema-only.** No upload, S3/MinIO integration, extraction, or ingestion endpoints (Phase 2).
- **No SDK/UI automated tests.** API paths are covered by unit + e2e tests; the browser flow script was run ad hoc from a temporary directory and is not committed.
- **No `.env` file was created.** Local runs used the development defaults in `src/config/app-config.ts`, which match `.env.example`.
- **AI service, RAG, agents, Desktop, Mobile** remain planned (Phase 2+).
