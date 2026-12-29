# Phase 1 Report — Workspace Foundation and Web MVP

- **Date:** 2026-12-29
- **Scope:** Account/workspace foundation, notes and collections, shared contracts/SDK/UI packages, and the Next.js web shell. No AI, RAG, upload, or agent functionality was implemented.

## 1. What Was Built

### Packages

| Package              | Status      | Contents                                                                                                                                                                                                      |
| -------------------- | ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `packages/contracts` | Implemented | `openapi/public.v1.yaml` (OpenAPI 3.1 for health, auth, workspaces, collections, notes), `openapi-typescript`-generated types in `src/generated/public.ts`, error codes + envelope types in `src/envelope.ts` |
| `packages/sdk`       | Implemented | `StudyFlowClient` / `createStudyFlowClient` with typed `health`, `auth`, `workspaces`, `collections`, `notes` methods; `StudyFlowApiError`; cookie + bearer transports; timeout handling                      |
| `packages/ui`        | Implemented | Design tokens (`tokens.css`, `tokens.ts`) and accessible React primitives: `Button`, `Input`, `Textarea`, `Card`, `Alert`                                                                                     |

### `services/api` (NestJS 11 + Prisma 6 + PostgreSQL)

- Bootstrap: `ConfigModule`, env defaults matching `.env.example` (no `.env` required), `/v1` prefix, CORS with credentials, 2 MB JSON body limit, cookie parsing.
- Cross-cutting: `X-Request-Id` propagation, structured access logs (no bodies/tokens), unified `{ data, meta }` success envelope, unified `{ error, meta }` error envelope, `422 VALIDATION_FAILED` field errors, Prisma `P2002`/`P2025` mapping.
- Prisma schema + migration `20261229061010_init`: `users`, `sessions`, `workspaces`, `workspace_members`, `collections`, `notes`, `documents` (metadata table only, no endpoints yet).
- Auth (ADR-0006): email + password with `scrypt`, opaque 256-bit session tokens stored as SHA-256 hashes, `HttpOnly; SameSite=Lax` cookie or `Authorization: Bearer`, logout revocation.
- Authorization: membership + role hierarchy (`VIEWER` < `EDITOR` < `ADMIN` < `OWNER`) checked on every workspace-scoped request; unknown workspaces return 404, non-members 403.
- Endpoints:
  - `GET /v1/health/live`, `GET /v1/health/ready`
  - `POST /v1/auth/register`, `POST /v1/auth/login`, `POST /v1/auth/logout`, `GET /v1/auth/me`
  - `GET|POST /v1/workspaces`, `GET|PATCH|DELETE /v1/workspaces/:id`, `GET /v1/workspaces/:id/members`
  - `GET|POST /v1/workspaces/:id/collections`, `PATCH|DELETE .../collections/:collectionId`
  - `GET|POST /v1/workspaces/:id/notes`, `GET|PATCH|DELETE .../notes/:noteId` with optimistic concurrency (`version`, 409 `CONFLICT`)

### `apps/web` (Next.js 16 App Router + React 19)

- `/login`: sign in / create account.
- `/workspaces`: workspace list, create workspace, sign out.
- `/workspaces/[workspaceId]`: collection index + filter, note list, Markdown editor with Write/Preview tabs (`react-markdown`), collection assignment, save with version check, conflict "Reload latest" recovery, note delete, responsive layout, "ink on cool paper" design tokens with a notebook margin-rule + highlighter motif.

### Tooling and docs

- Root scripts: `build:packages`, `build:api`, `build:web`, `build`, `dev:api`, `dev:web`, `test:api`.
- `pnpm.onlyBuiltDependencies` allows Prisma engine/client build scripts.
- Fixed `scripts/check-boundaries.mjs` to resolve workspace package names (`@studyflow/*`) to repository paths instead of comparing names against paths.
- ESLint: added CJS globals and ignored `.github/modernize/.runtime/**`; Prettier: ignores generated files and `apps/web/next-env.d.ts`.
- ADR-0006 (auth & session strategy), ADR-0007 (task orchestration with pnpm scripts — no Turborepo in Phase 1).
- Updated ADR index, ROADMAP, ARCHITECTURE, DEVELOPMENT, API_CONTRACT header, docs index, package READMEs, and root README.

## 2. Verification Results

All commands were run locally on Windows 11 with Node v24.14.0, pnpm 10.34.10, and the Docker Compose infrastructure (PostgreSQL 16 + pgvector, Redis 7, Qdrant 1.12.4, MinIO) running.

| Check                                              | Result                                                                                                                                                                                                                                                                                                                                  |
| -------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Docker Compose stack startup + health checks       | PASS — all 4 containers healthy; Postgres/pgvector, Redis, Qdrant, MinIO connectivity verified                                                                                                                                                                                                                                          |
| `pnpm install` (workspaces)                        | PASS (Prisma engines downloaded with `PRISMA_ENGINES_MIRROR=https://registry.npmmirror.com/-/binary/prisma` because binaries.prisma.sh was slow from this network)                                                                                                                                                                      |
| `pnpm run build:packages`                          | PASS (contracts generate + tsc, sdk tsc, ui tsc)                                                                                                                                                                                                                                                                                        |
| `pnpm --filter @studyflow/api typecheck` / `build` | PASS                                                                                                                                                                                                                                                                                                                                    |
| `prisma migrate dev --name init`                   | PASS — migration applied to local `studyflow` database; 7 domain tables + `_prisma_migrations`                                                                                                                                                                                                                                          |
| `pnpm --filter @studyflow/api test`                | PASS — 3 suites, 12 tests (password hashing, IDs/ULID, session utilities)                                                                                                                                                                                                                                                               |
| `pnpm --filter @studyflow/api test:e2e`            | PASS — 1 suite, 15 tests against `studyflow_test` DB (real PostgreSQL)                                                                                                                                                                                                                                                                  |
| `pnpm --filter @studyflow/web typecheck` / `build` | PASS (Next.js 16.5.3, 5 routes)                                                                                                                                                                                                                                                                                                         |
| Browser end-to-end flow (Playwright, system Edge)  | PASS — register → create workspace → create note → save → create collection + assign → preview → reload persistence → create/delete scratch note → logout → login → data intact → stale-version save shows conflict and **Reload latest** recovers to v4; no page errors (console only logs expected 401 probes and the deliberate 409) |
| `pnpm check`                                       | PASS (skeleton + boundaries)                                                                                                                                                                                                                                                                                                            |
| `pnpm lint`                                        | PASS after config updates                                                                                                                                                                                                                                                                                                               |
| `pnpm format:check`                                | PASS for all new/modified files; pre-existing files fail on this Windows checkout due to CRLF line endings (`core.autocrlf=true`), not content (CI checks out LF)                                                                                                                                                                       |

## 3. Not Done / Unverified

- **CI was not modified.** `.github/workflows/ci.yml` still runs only `check`, `lint`, and `format:check`. Wiring API unit/e2e tests (and a PostgreSQL service container) into CI requires a CI configuration change and was left for maintainer approval.
- **Invitations / role management APIs and UI are not implemented.** Only the workspace creator is added as `OWNER`; role checks exist in the service layer for future members.
- **Documents are schema-only.** No upload, S3/MinIO integration, extraction, or ingestion endpoints (Phase 2).
- **No SDK/UI automated tests.** API paths are covered by unit + e2e tests; the browser flow script was run ad hoc from a temporary directory and is not committed.
- **No `.env` file was created.** Local runs used the development defaults in `src/config/app-config.ts`, which match `.env.example`. `JWT_SECRET` / `JWT_EXPIRES_IN` placeholders are unused under ADR-0006.
- **AI service, RAG, agents, Desktop, Mobile** remain planned (Phase 2+).
