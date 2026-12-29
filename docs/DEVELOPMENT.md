# Development Guide

> **Status:** Phase 1 (Workspace Foundation and Web MVP). `services/api` and `apps/web` are bootstrapped and runnable locally; shared packages live in `packages/*`. `services/ai`, `apps/desktop`, and `apps/mobile` are still planned.

## 1. Prerequisites

| Tool                               | Version                                      | Used for                                       | Status                                             |
| ---------------------------------- | -------------------------------------------- | ---------------------------------------------- | -------------------------------------------------- |
| Git                                | 2.40+                                        | Version control                                | Required now                                       |
| Node.js                            | `>=22.13.0`                                  | Root tooling and JS/TS workspaces              | Required now                                       |
| pnpm                               | `>=10` (pinned `10.34.10` in `package.json`) | JS/TS workspace manager                        | Required now                                       |
| Docker Engine / Docker Desktop     | Compose v2                                   | PostgreSQL, Redis, Qdrant, MinIO               | Required; stack verified healthy locally (Phase 1) |
| Python                             | 3.12+                                        | `services/ai` (planned)                        | Phase 2                                            |
| uv                                 | latest                                       | Python dependency management for `services/ai` | Phase 2; **not installed/verified in Phase 0.2**   |
| Rust (stable) + platform toolchain | latest stable                                | `apps/desktop` (planned)                       | Phase 5                                            |
| Android Studio / Xcode             | current                                      | `apps/mobile` (planned)                        | Phase 5                                            |

## 2. Clone and Install Root Tooling

```bash
git clone https://github.com/SorenLorn/StudyFlow.git
cd StudyFlow

# Install root JS/TS tooling from the committed lockfile
pnpm install --frozen-lockfile

# Copy the environment template (never commit .env)
cp .env.example .env            # PowerShell: Copy-Item .env.example .env
```

`pnpm-workspace.yaml` includes `apps/*`, `services/api`, and `packages/*`. `services/ai` is a Python service managed with `uv` and is **not** part of the pnpm workspace (see [ADR-0002](adr/ADR-0002-python-dependency-management.md)).

## 3. Repository Checks

Run from the repository root:

```bash
pnpm check          # skeleton + workspace boundary checks
pnpm lint           # ESLint (flat config)
pnpm format:check   # Prettier check
pnpm format         # Prettier write (apply formatting)
```

- `scripts/check-skeleton.mjs` verifies the planned directory structure, foundation docs, GitHub templates, tooling configuration files, `.env.example` keys, and Compose service declarations.
- `scripts/check-boundaries.mjs` verifies workspace membership and dependency direction rules.
- Both scripts use Node.js built-ins only.

## 4. Infrastructure with Docker Compose

The Compose file lives at `infrastructure/docker/docker-compose.yml` and starts only backing services:

| Service    | Image                                      | Purpose                                             | Dev Host Port (default)     |
| ---------- | ------------------------------------------ | --------------------------------------------------- | --------------------------- |
| `postgres` | `pgvector/pgvector:pg16`                   | Primary relational database with pgvector available | `5433` (`POSTGRES_PORT`)    |
| `redis`    | `redis:7-alpine`                           | Cache, sessions, queues                             | `6379` (`REDIS_PORT`)       |
| `qdrant`   | `qdrant/qdrant:v1.12.4`                    | Vector database for RAG                             | `6333` HTTP / `6334` gRPC   |
| `minio`    | `pgsty/minio:RELEASE.2026-08-04T00-00-00Z` | S3-compatible object storage for files/attachments  | `9000` API / `9001` console |

Port notes:

- PostgreSQL uses host port **5433** by default because 5432 is commonly occupied by a host-installed PostgreSQL (observed in the Phase 0.2 environment).
- Expo dev port defaults to **8082** in `.env.example` because 8081 was occupied in the environment.
- Native Tauri and React Native toolchains are intentionally **not** containerized.

### Common commands

```bash
# Validate Compose configuration
docker compose -f infrastructure/docker/docker-compose.yml config

# Start infrastructure in the background
docker compose -f infrastructure/docker/docker-compose.yml up -d

# Check container health
docker compose -f infrastructure/docker/docker-compose.yml ps

# Follow logs for all services or one service
docker compose -f infrastructure/docker/docker-compose.yml logs -f
docker compose -f infrastructure/docker/docker-compose.yml logs -f postgres

# Stop services (keeps named volumes)
docker compose -f infrastructure/docker/docker-compose.yml down

# Stop and remove local data volumes (reset all data)
docker compose -f infrastructure/docker/docker-compose.yml down -v
```

Quick connectivity checks once running:

- PostgreSQL: `psql "postgresql://studyflow:studyflow_dev@localhost:5433/studyflow" -c "select 1;"`
- Redis: `redis-cli -p 6379 ping`
- Qdrant: open `http://localhost:6333/dashboard` or request `http://localhost:6333/readyz`
- MinIO: console at `http://localhost:9001`, health at `http://localhost:9000/minio/health/live`

> **Verification status:** Verified locally in Phase 1 — images pulled, all four containers started and reported `healthy`, and PostgreSQL/pgvector, Redis, Qdrant, and MinIO connectivity was confirmed. Compose defaults match `.env.example`, so `--env-file .env` is optional when no `.env` exists. MinIO bucket creation is not automated in Compose yet.

## 5. Python Service Tooling (Planned Phase 2)

`services/ai` will use `uv` independently of pnpm:

```bash
# Planned commands once services/ai is bootstrapped:
cd services/ai
uv sync --frozen        # install from committed uv.lock
uv run uvicorn app.main:app --reload --port 8000
uv run ruff check .
uv run pytest
```

Do not add Python dependencies to `package.json` or run `pip install` inside the repository root. If `uv` is unavailable on a machine, use a local venv as a temporary fallback for debugging only; CI will use `uv sync --frozen`.

## 6. Application Startup (Phase 1 — verified locally)

Phase 1 runnable workspaces and their verified commands:

```bash
# One-time: install workspace dependencies and build shared packages
pnpm install
pnpm run build:packages

# Apply Prisma migrations to the local PostgreSQL (host port 5433; defaults
# match .env.example, so no .env file is required for local development)
pnpm --filter @studyflow/api exec prisma migrate deploy

# Run the API (http://localhost:3001/v1) and the web client (http://localhost:3000)
pnpm dev:api
pnpm dev:web
```

| Workspace                | Command                                            | Status                                                                                            |
| ------------------------ | -------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| `packages/contracts`     | `pnpm --filter @studyflow/contracts build`         | Phase 1 — implemented                                                                             |
| `packages/sdk`           | `pnpm --filter @studyflow/sdk build`               | Phase 1 — implemented                                                                             |
| `packages/ui`            | `pnpm --filter @studyflow/ui build`                | Phase 1 — implemented                                                                             |
| `services/api` (NestJS)  | `pnpm --filter @studyflow/api start:dev`           | Phase 1 — implemented                                                                             |
| `apps/web` (Next.js)     | `pnpm --filter @studyflow/web dev`                 | Phase 1 — implemented                                                                             |
| API unit tests           | `pnpm --filter @studyflow/api test`                | Phase 1 — verified (15)                                                                           |
| API e2e tests            | `pnpm --filter @studyflow/api test:e2e`            | Phase 1 — verified (20); needs PostgreSQL + Redis from Compose; creates/migrates `studyflow_test` |
| `services/ai` (FastAPI)  | `uv run uvicorn app.main:app --reload --port 8000` | Phase 2 — planned                                                                                 |
| `apps/desktop` (Tauri 2) | `pnpm --filter @studyflow/desktop tauri dev`       | Phase 5 — planned                                                                                 |
| `apps/mobile` (Expo)     | `pnpm --filter @studyflow/mobile start`            | Phase 5 — planned                                                                                 |

Authentication uses an `HttpOnly` session cookie or `Authorization: Bearer <token>` (ADR-0006). `NEXT_PUBLIC_API_URL` overrides the API origin used by the web client (default `http://localhost:3001`). Auth endpoints are rate limited through Redis (`AUTH_RATE_LIMIT_MAX` default 20 per `AUTH_RATE_LIMIT_WINDOW_SECONDS` = 60, per IP and action); `/v1/health/ready` checks both PostgreSQL and Redis.

Port allocation (defaults in `.env.example`):

```text
Web            http://localhost:3000
Core API       http://localhost:3001
AI Service     http://localhost:8000 (internal)
PostgreSQL     localhost:5433 (container: 5432)
Redis          localhost:6379
Qdrant         http://localhost:6333
MinIO API      http://localhost:9000
MinIO Console  http://localhost:9001
Tauri dev      http://localhost:1420
Expo dev       http://localhost:8082
```

## 7. Native Toolchains (Planned, Not Containerized)

### Desktop — Tauri 2 + Rust

Expected prerequisites on macOS/Windows/Linux:

- Rust stable (`rustup`)
- Tauri system dependencies for the target OS
- Node.js/pnpm for the frontend shell

### Mobile — React Native + Expo

Expected prerequisites:

- Expo tooling via project workspace (`npx expo`)
- Android SDK for Android builds; Xcode + CocoaPods for iOS (macOS only)

## 8. CI Overview

Baseline workflow: `.github/workflows/ci.yml`

- Runs on pushes and pull requests targeting `main`.
- Uses pnpm `10.34.10` and Node.js 22 with `pnpm install --frozen-lockfile`.
- Runs `pnpm check`, `pnpm lint`, and `pnpm format:check`.
- `api-tests` job: starts PostgreSQL (`pgvector/pgvector:pg16` on 5433) and Redis (`redis:7-alpine` on 6379) service containers, builds shared packages, generates the Prisma client, and runs `pnpm test:api` (unit + e2e).

Additional workflows (contract compatibility checks, Docker image builds, Python checks with uv) are **Planned**.

## 9. Troubleshooting

| Symptom                                | Likely cause                                     | Action                                                                                                                                                        |
| -------------------------------------- | ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `port is already allocated`            | Another local service uses the port              | Override the matching `*_PORT` in `.env` and restart Compose.                                                                                                 |
| `Cannot connect to the Docker daemon`  | Docker Desktop/Engine not running                | Start Docker and re-run the command.                                                                                                                          |
| Qdrant unhealthy on first start        | Startup period or network probe issue            | Check `docker compose logs qdrant`; health check uses Bash `/dev/tcp` to port 6333.                                                                           |
| MinIO image pull fails                 | Registry restrictions or image availability      | Try an alternate MinIO-compatible tag/mirror and record the decision in an ADR.                                                                               |
| Script says missing file/dir           | Incomplete checkout or accidental deletion       | Re-clone or restore files; do not bypass the check.                                                                                                           |
| `pnpm install --frozen-lockfile` fails | `pnpm-lock.yaml` out of sync with `package.json` | Run `pnpm install` locally and commit the updated lockfile.                                                                                                   |
| Prisma engine download stalls          | `binaries.prisma.sh` is slow/blocked             | Set `PRISMA_ENGINES_MIRROR=https://registry.npmmirror.com/-/binary/prisma` (or another mirror) before `pnpm install`.                                         |
| Prisma client not generated            | Build scripts skipped by pnpm                    | Root `package.json` allows `@prisma/client`, `@prisma/engines`, `prisma` in `pnpm.onlyBuiltDependencies`; run `pnpm --filter @studyflow/api prisma:generate`. |
| API cannot connect to PostgreSQL       | Infrastructure not started or wrong port         | Start Compose; default URL is `postgresql://studyflow:studyflow_dev@localhost:5433/studyflow`.                                                                |

## 10. Environment Notes

- **Windows:** PowerShell examples use `Copy-Item`; scripts require Node.js on `PATH`. Use `pnpm.cmd` if execution policy blocks `pnpm.ps1`.
- **Proxy/registry restrictions:** configure Docker registry mirrors or proxy settings at the Docker environment level, not in the repository.
- **Secrets:** keep `.env` untracked. Only names and safe defaults belong in `.env.example`.
