# ADR-0004: Local Infrastructure and Object Storage

- **Status:** Accepted
- **Date:** 2026-12-29
- **Deciders:** StudyFlow maintainers (Phase 0.2)

## Context

We need a reproducible local development stack for StudyFlow's backing services: PostgreSQL with Prisma, Redis, vector retrieval (Qdrant primary, pgvector alternative), and file/object storage for learning materials and attachments. Native Tauri and React Native toolchains should not be containerized. The Phase 0.2 environment has no Docker installed, so runtime verification is not possible here.

## Decision

1. **Docker Compose covers infrastructure only**, located at `infrastructure/docker/docker-compose.yml`:
   - `postgres` — `pgvector/pgvector:pg16`
   - `redis` — `redis:7-alpine` with append-only persistence
   - `qdrant` — `qdrant/qdrant:v1.12.4`
   - `minio` — S3-compatible object storage for local file storage

2. **MinIO is included because object storage is required, not optional.**
   - Learning materials, uploaded documents, and attachments are binary objects that do not belong in PostgreSQL or Qdrant.
   - The API will access storage through the S3 API, so local MinIO and production S3-compatible storage share the same `S3_*` configuration keys.
   - Official `minio/minio` on Docker Hub returned HTTP 404 during evaluation and `quay.io/minio/minio` anonymous token retrieval returned HTTP 401. We use the community-maintained MinIO-compatible image `pgsty/minio:RELEASE.2026-08-04T00-00-00Z` pinned to an explicit tag, and record replacement with an official/validated image as a follow-up risk.
   - MinIO is local-development only; production storage is **Planned**.

3. **Ports and conflicts.**
   - Host PostgreSQL defaults to `5433` because port `5432` was in use by a host-installed PostgreSQL in the Phase 0.2 environment; the container still listens on 5432.
   - Expo dev port defaults to `8082` in `.env.example` because `8081` was occupied in the environment.
   - All service ports are configurable through `.env` (`POSTGRES_PORT`, `REDIS_PORT`, `QDRANT_HTTP_PORT`, `QDRANT_GRPC_PORT`, `MINIO_API_PORT`, `MINIO_CONSOLE_PORT`).

4. **Health checks, persistence, and environment.**
   - Each service defines a health check, a named volume, and environment variables sourced from `.env` with safe development defaults in `.env.example`.
   - An isolated bridge network `studyflow` is defined.
   - Reset procedure: `docker compose -f infrastructure/docker/docker-compose.yml down -v`.

5. **Verification honesty.**
   - YAML syntax is validated with Python's YAML parser in Phase 0.2.
   - Docker is unavailable in the environment, so image pulls, health checks, and container startup are **not verified**. This must be recorded in `PHASE_0_2_REPORT.md` and validated on a machine with Docker before relying on the stack.

## Consequences

- Complete local stack once Docker is available; no app services containerized yet.
- Image/health-check verification and MinIO bucket initialization remain follow-up tasks.
- If `pgsty/minio` is unavailable or unacceptable, alternatives are `elestio/minio`, `bitnamilegacy/minio`, or LocalStack S3; a future ADR will pin the final choice after Docker-based verification.

## Alternatives Considered

- **Skip MinIO and use local filesystem:** simpler initially, but diverges from production S3 semantics and blocks testing presigned URLs/uploads. MinIO keeps the boundary realistic.
- **LocalStack S3:** heavier and broader than needed for a single S3-compatible store.
- **Production-style managed cloud services in dev:** requires credentials and network access; unsuitable for open-source local development.
