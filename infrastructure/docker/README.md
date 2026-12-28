# Infrastructure — Docker

> **Status:** Draft (Phase 0). This directory contains the local development infrastructure stack only. It has not been validated in CI yet.

## Contents

- `docker-compose.yml` — PostgreSQL (pgvector image), Redis, and Qdrant services with health checks and named volumes.

## Scope

Included:

- PostgreSQL 16 with pgvector available (`pgvector/pgvector:pg16`)
- Redis 7 (append-only persistence)
- Qdrant v1.12.4 (HTTP + gRPC)

Intentionally excluded:

- `apps/web`, `apps/desktop`, `apps/mobile` — application clients run on the host.
- `services/api` (NestJS) and `services/ai` (FastAPI) — container images are **Planned** for later phases.
- Tauri and React Native native toolchains — not containerized.

## Usage

From the repository root:

```bash
docker compose -f infrastructure/docker/docker-compose.yml --env-file .env config
docker compose -f infrastructure/docker/docker-compose.yml --env-file .env up -d
docker compose -f infrastructure/docker/docker-compose.yml ps
docker compose -f infrastructure/docker/docker-compose.yml down
```

See [../../docs/DEVELOPMENT.md](../../docs/DEVELOPMENT.md) for prerequisites, port configuration, and troubleshooting.

## Volumes

Named volumes `studyflow_postgres_data`, `studyflow_redis_data`, and `studyflow_qdrant_data` persist local development data. Use `down -v` only when you intend to discard local data.
