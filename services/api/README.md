# StudyFlow Core API (`services/api`)

> **Status:** Implemented (Phase 2 initial) — NestJS API with PostgreSQL/Prisma, authentication, workspaces, collections, notes, `/v1/runs` proxy (SSE + approvals + cancel), and document upload/finalize/reindex/content/delete (Markdown/plain-text extraction; S3-compatible presigned slots).

## Stack

- NestJS 11 + TypeScript (Express adapter, `/v1` global prefix)
- PostgreSQL + Prisma 6 (migrations in `prisma/migrations/`)
- Cookie/bearer session auth with Node `scrypt` password hashing (ADR-0006)
- Shared contracts from `@studyflow/contracts`

## Implemented surface (Phase 1)

- `GET /v1/health/live`, `GET /v1/health/ready`
- `POST /v1/auth/register`, `POST /v1/auth/login`, `POST /v1/auth/logout`, `GET /v1/auth/me`
- `GET|POST /v1/workspaces`, `GET|PATCH|DELETE /v1/workspaces/:workspaceId`, `GET .../members`
- `GET|POST .../collections`, `PATCH|DELETE .../collections/:collectionId`
- `GET|POST .../notes`, `GET|PATCH|DELETE .../notes/:noteId` (optimistic concurrency via `version`)
- Unified `{ data, meta }` success envelope, `{ error, meta }` error envelope, `X-Request-Id` propagation, structured access logs, validation errors as `422 VALIDATION_FAILED`.
- S1 run endpoints: `POST /v1/runs` (optional `Idempotency-Key`, forwards `Authorization`, `X-Request-Id`, `X-Trace-Id`, `X-Workspace-Id` to `services/ai`), `GET /v1/runs/:runId`, `DELETE /v1/runs/:runId` (cancel), `POST /v1/runs/:runId/approvals`, `GET /v1/runs/:runId/stream` (SSE proxy + local `ai_runs` state tap). `AI_SERVICE_URL` and `INTERNAL_SERVICE_TOKEN` configure the upstream.
- Phase 2 initial document endpoints: `GET /v1/documents?workspaceId=...` (optional `collectionId`/`status`), `POST /v1/documents/upload-slot` (S3/MinIO presigned PUT via `S3_*` config), `GET /v1/documents/:documentId`, `POST /v1/documents/:documentId/finalize` (object check, UTF-8 extraction for Markdown/plain text, calls `POST /internal/v1/documents/index`), `GET /v1/documents/:documentId/content`, `POST /v1/documents/:documentId/reindex`, `DELETE /v1/documents/:documentId`. PDF/DOCX/EPUB extraction and the chunk lookup endpoint remain planned.

The `documents` table exists in the Prisma schema for Phase 2 (file upload / ingestion); no document endpoints exist yet.

## Commands

```bash
# Apply migrations to the local database (defaults to localhost:5433/studyflow)
pnpm --filter @studyflow/api exec prisma migrate deploy

pnpm --filter @studyflow/api start:dev   # http://localhost:3001/v1
pnpm --filter @studyflow/api build
pnpm --filter @studyflow/api test        # unit tests
pnpm --filter @studyflow/api test:e2e    # creates studyflow_test DB, applies migrations, runs e2e
```

Configuration comes from environment variables (see `.env.example`); development defaults in `src/config/app-config.ts` work without a `.env` file.

## Planned

- Object storage uploads/downloads, document ingestion orchestration (Phase 2)
- Review scheduling APIs and review tables (Phase 4)
