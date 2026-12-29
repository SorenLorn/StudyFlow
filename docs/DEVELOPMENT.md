# Development Guide

> **Status:** Phase 0.2 (Engineering Infrastructure & Architecture Readiness). The application workspaces are **not bootstrapped yet**; commands below install root tooling, run repository checks, or start infrastructure services. Application startup commands will be added as each phase lands.

## 1. Prerequisites

| Tool                               | Version                                      | Used for                                       | Status                                                                                   |
| ---------------------------------- | -------------------------------------------- | ---------------------------------------------- | ---------------------------------------------------------------------------------------- |
| Git                                | 2.40+                                        | Version control                                | Required now                                                                             |
| Node.js                            | `>=22.13.0`                                  | Root tooling and JS/TS workspaces              | Required now                                                                             |
| pnpm                               | `>=10` (pinned `10.34.10` in `package.json`) | JS/TS workspace manager                        | Required now                                                                             |
| Docker Engine / Docker Desktop     | Compose v2                                   | PostgreSQL, Redis, Qdrant, MinIO               | Required for infrastructure; **not installed in the Phase 0.2 verification environment** |
| Python                             | 3.12+                                        | `services/ai` (planned)                        | Phase 2                                                                                  |
| uv                                 | latest                                       | Python dependency management for `services/ai` | Phase 2; **not installed/verified in Phase 0.2**                                         |
| Rust (stable) + platform toolchain | latest stable                                | `apps/desktop` (planned)                       | Phase 5                                                                                  |
| Android Studio / Xcode             | current                                      | `apps/mobile` (planned)                        | Phase 5                                                                                  |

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
docker compose -f infrastructure/docker/docker-compose.yml --env-file .env config

# Start infrastructure in the background
docker compose -f infrastructure/docker/docker-compose.yml --env-file .env up -d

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

> **Verification status:** In Phase 0.2 the Compose file was YAML-syntax-checked, but Docker was not installed in the environment. Container startup, image pulls, and health checks are **not yet verified**; see [PHASE_0_2_REPORT.md](../PHASE_0_2_REPORT.md). MinIO bucket creation is not automated in Compose yet.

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

## 6. Planned Application Startup

The following are the **target** development commands. They will be verified and updated in [ROADMAP.md](ROADMAP.md) as workspaces are introduced.

| Workspace                | Target command                                     | Planned phase |
| ------------------------ | -------------------------------------------------- | ------------- |
| `services/api` (NestJS)  | `pnpm --filter @studyflow/api start:dev`           | Phase 1       |
| `apps/web` (Next.js)     | `pnpm --filter @studyflow/web dev`                 | Phase 1       |
| `packages/contracts`     | `pnpm --filter @studyflow/contracts build`         | Phase 1       |
| `packages/sdk`           | `pnpm --filter @studyflow/sdk build`               | Phase 1       |
| `services/ai` (FastAPI)  | `uv run uvicorn app.main:app --reload --port 8000` | Phase 2       |
| `apps/desktop` (Tauri 2) | `pnpm --filter @studyflow/desktop tauri dev`       | Phase 5       |
| `apps/mobile` (Expo)     | `pnpm --filter @studyflow/mobile start`            | Phase 5       |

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
- No database services or application builds yet.

Additional workflows (unit/integration tests, contract checks, Docker image builds, Python checks with uv) are **Planned** and should be introduced only with verified commands.

## 9. Troubleshooting

| Symptom                                | Likely cause                                     | Action                                                                              |
| -------------------------------------- | ------------------------------------------------ | ----------------------------------------------------------------------------------- |
| `port is already allocated`            | Another local service uses the port              | Override the matching `*_PORT` in `.env` and restart Compose.                       |
| `Cannot connect to the Docker daemon`  | Docker Desktop/Engine not running                | Start Docker and re-run the command.                                                |
| Qdrant unhealthy on first start        | Startup period or network probe issue            | Check `docker compose logs qdrant`; health check uses Bash `/dev/tcp` to port 6333. |
| MinIO image pull fails                 | Registry restrictions or image availability      | Try an alternate MinIO-compatible tag/mirror and record the decision in an ADR.     |
| Script says missing file/dir           | Incomplete checkout or accidental deletion       | Re-clone or restore files; do not bypass the check.                                 |
| `pnpm install --frozen-lockfile` fails | `pnpm-lock.yaml` out of sync with `package.json` | Run `pnpm install` locally and commit the updated lockfile.                         |

## 10. Environment Notes

- **Windows:** PowerShell examples use `Copy-Item`; scripts require Node.js on `PATH`. Use `pnpm.cmd` if execution policy blocks `pnpm.ps1`.
- **Proxy/registry restrictions:** configure Docker registry mirrors or proxy settings at the Docker environment level, not in the repository.
- **Secrets:** keep `.env` untracked. Only names and safe defaults belong in `.env.example`.
