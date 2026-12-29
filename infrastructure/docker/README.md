# Infrastructure — Docker

> **Status:** Draft (Phase 0.2). This directory contains the local development infrastructure stack only.
> YAML syntax has been validated locally; **container startup has not been verified** in the Phase 0.2 environment because Docker was unavailable. See [../../PHASE_0_2_REPORT.md](../../PHASE_0_2_REPORT.md).

## Contents

- `docker-compose.yml` — PostgreSQL (pgvector image), Redis, Qdrant, and MinIO with health checks, an isolated bridge network, and named volumes.

## Scope

Included:

- PostgreSQL 16 with pgvector (`pgvector/pgvector:pg16`)
- Redis 7 with append-only persistence (`redis:7-alpine`)
- Qdrant v1.12.4 (`qdrant/qdrant:v1.12.4`)
- MinIO-compatible object storage (`pgsty/minio`) for local S3-compatible file storage

Intentionally excluded:

- `apps/web`, `apps/desktop`, `apps/mobile` — application clients run on the host.
- `services/api` (NestJS) and `services/ai` (FastAPI) — container images are **Planned** for later phases.
- Native Tauri and React Native toolchains — not containerized.

## Prerequisites

- Docker Engine or Docker Desktop with Compose v2 (`docker compose`).
- A local `.env` copied from `.env.example` at the repository root.

## Quick Start

Run these commands from the repository root:

```bash
# 1. Create local environment file
cp .env.example .env            # PowerShell: Copy-Item .env.example .env

# 2. Validate the merged Compose configuration
docker compose -f infrastructure/docker/docker-compose.yml --env-file .env config

# 3. Start all infrastructure services
docker compose -f infrastructure/docker/docker-compose.yml --env-file .env up -d

# 4. Check status and health
docker compose -f infrastructure/docker/docker-compose.yml ps
```

## Common Operations

```bash
# Follow logs for all services
docker compose -f infrastructure/docker/docker-compose.yml logs -f

# Follow logs for one service (postgres | redis | qdrant | minio)
docker compose -f infrastructure/docker/docker-compose.yml logs -f postgres

# Restart one service
docker compose -f infrastructure/docker/docker-compose.yml restart qdrant

# Stop services (keeps named volumes and data)
docker compose -f infrastructure/docker/docker-compose.yml stop

# Stop and remove containers and the network (keeps named volumes)
docker compose -f infrastructure/docker/docker-compose.yml down

# Reset all local service data (removes named volumes)
docker compose -f infrastructure/docker/docker-compose.yml down -v
```

> `down -v` deletes all local database, cache, vector, and object-storage data. Use it only when you intentionally want a clean slate.

## Service Endpoints and Ports

| Service  | Host Port (default env)                              | Internal Port | Purpose                        |
| -------- | ---------------------------------------------------- | ------------- | ------------------------------ |
| postgres | `POSTGRES_PORT` (5433)                               | 5432          | Relational database + pgvector |
| redis    | `REDIS_PORT` (6379)                                  | 6379          | Cache, sessions, queues        |
| qdrant   | `QDRANT_HTTP_PORT` (6333), `QDRANT_GRPC_PORT` (6334) | 6333 / 6334   | Vector retrieval               |
| minio    | `MINIO_API_PORT` (9000), `MINIO_CONSOLE_PORT` (9001) | 9000 / 9001   | S3 API and web console         |

PostgreSQL defaults to host port **5433** because port 5432 is commonly occupied by a host-installed PostgreSQL instance (and was observed in use in the Phase 0.2 development environment). Override any port in `.env` if conflicts remain.

## Health Checks

| Service  | Probe                                               |
| -------- | --------------------------------------------------- |
| postgres | `pg_isready -U $POSTGRES_USER -d $POSTGRES_DB`      |
| redis    | `redis-cli ping`                                    |
| qdrant   | Bash `/dev/tcp` connection probe on port 6333       |
| minio    | `curl -fsS http://127.0.0.1:9000/minio/health/live` |

Health-check commands are based on the respective image contents and have **not** been runtime-verified in Phase 0.2.

## Volumes

| Volume                    | Mount Point                | Service  |
| ------------------------- | -------------------------- | -------- |
| `studyflow_postgres_data` | `/var/lib/postgresql/data` | postgres |
| `studyflow_redis_data`    | `/data`                    | redis    |
| `studyflow_qdrant_data`   | `/qdrant/storage`          | qdrant   |
| `studyflow_minio_data`    | `/data`                    | minio    |

## MinIO Bucket Bootstrap

The Compose stack does not create the `S3_BUCKET` automatically yet. For local development you can create it via the MinIO console (`http://localhost:9001`) or an `mc` client on the host. Automatic bucket initialization is **Planned** for Phase 1/2 once the API storage module exists.

## Troubleshooting

| Symptom                               | Likely cause                        | Action                                                          |
| ------------------------------------- | ----------------------------------- | --------------------------------------------------------------- |
| `port is already allocated`           | Another local service uses the port | Change the corresponding `*_PORT` in `.env` and re-run `up -d`. |
| `Cannot connect to the Docker daemon` | Docker Desktop/Engine not running   | Start Docker and retry.                                         |
| Container stays `starting`            | Health check not passing yet        | Inspect `logs <service>`; allow the start period to elapse.     |
| Image pull fails                      | Registry/proxy restrictions         | Configure Docker registry mirror/proxy outside the repository.  |
