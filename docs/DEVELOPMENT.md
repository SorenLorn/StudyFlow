# Development Guide

> **Status:** Phase 0 (Foundation). The application workspaces are **not bootstrapped yet**; commands below either perform repository checks or start infrastructure services. Application startup commands will be added as each phase lands.

## 1. Prerequisites

| Tool | Version | Used for | Status |
| --- | --- | --- | --- |
| Git | 2.40+ | Version control | Required now |
| Node.js | 22+ | Repository scripts; planned JS/TS workspaces | Required now |
| Docker Engine / Docker Desktop | Compose v2 | PostgreSQL, Redis, Qdrant | Required for infrastructure |
| Python | 3.12+ | `services/ai` (planned) | Phase 2 |
| Rust (stable) + platform toolchain | latest stable | `apps/desktop` (planned) | Phase 5 |
| Android Studio / Xcode | current | `apps/mobile` (planned) | Phase 5 |
| pnpm | latest | Workspace package manager (decision pending) | Phase 1 |

## 2. Clone and Configure

```bash
git clone https://github.com/SorenLorn/StudyFlow.git
cd StudyFlow

# Copy the environment template (never commit .env)
cp .env.example .env
```

On Windows PowerShell:

```powershell
Copy-Item .env.example .env
```

Adjust credentials in `.env` for your machine as needed. The defaults work for local development.

## 3. Repository Health Check

Runs with zero dependencies:

```bash
node scripts/check-skeleton.mjs
```

This verifies the planned directory structure, foundation docs, `.env.example` keys, and Compose service declarations. It is the same check used by the baseline CI workflow.

## 4. Infrastructure with Docker Compose

The Compose file lives at `infrastructure/docker/docker-compose.yml` and starts only backing services:

| Service | Image | Purpose | Dev Port (default) |
| --- | --- | --- | --- |
| `postgres` | `pgvector/pgvector:pg16` | Primary relational database with pgvector available | `5432` |
| `redis` | `redis:7-alpine` | Cache, sessions, queues | `6379` |
| `qdrant` | `qdrant/qdrant:v1.12.4` | Vector database for RAG | `6333` HTTP / `6334` gRPC |

Native Tauri and React Native toolchains are intentionally **not** containerized.

### Common commands

```bash
# Validate Compose configuration
docker compose -f infrastructure/docker/docker-compose.yml --env-file .env config

# Start infrastructure in the background
docker compose -f infrastructure/docker/docker-compose.yml --env-file .env up -d

# Check container health
docker compose -f infrastructure/docker/docker-compose.yml ps

# Follow logs for one service
docker compose -f infrastructure/docker/docker-compose.yml logs -f postgres

# Stop services (keeps named volumes)
docker compose -f infrastructure/docker/docker-compose.yml down

# Stop and remove local data volumes
docker compose -f infrastructure/docker/docker-compose.yml down -v
```

Quick connectivity checks once running:

- PostgreSQL: `psql "postgresql://studyflow:studyflow_dev@localhost:5432/studyflow" -c "select 1;"`
- Redis: `redis-cli -p 6379 ping`
- Qdrant: open `http://localhost:6333/dashboard` or request `http://localhost:6333/readyz`

If a port is already in use, override `POSTGRES_PORT`, `REDIS_PORT`, `QDRANT_HTTP_PORT`, or `QDRANT_GRPC_PORT` in `.env`.

## 5. Planned Application Startup

The following are the **target** development commands. They will be verified and updated in [ROADMAP.md](ROADMAP.md) as workspaces are introduced.

| Workspace | Target command | Planned phase |
| --- | --- | --- |
| `services/api` (NestJS) | `pnpm --filter @studyflow/api start:dev` | Phase 1 |
| `apps/web` (Next.js) | `pnpm --filter @studyflow/web dev` | Phase 1 |
| `packages/contracts` | `pnpm --filter @studyflow/contracts build` | Phase 1 |
| `packages/sdk` | `pnpm --filter @studyflow/sdk build` | Phase 1 |
| `services/ai` (FastAPI) | `uv run uvicorn app.main:app --reload --port 8000` | Phase 2 |
| `apps/desktop` (Tauri 2) | `pnpm --filter @studyflow/desktop tauri dev` | Phase 5 |
| `apps/mobile` (Expo) | `pnpm --filter @studyflow/mobile start` | Phase 5 |

Port allocation (defaults in `.env.example`):

```text
Web            http://localhost:3000
Core API       http://localhost:3001
AI Service     http://localhost:8000 (internal)
PostgreSQL     localhost:5432
Redis          localhost:6379
Qdrant         http://localhost:6333
```

## 6. Native Toolchains (Planned, Not Containerized)

### Desktop — Tauri 2 + Rust

Expected prerequisites on macOS/Windows/Linux:

- Rust stable (`rustup`)
- Tauri system dependencies for the target OS
- Node.js/pnpm for the frontend shell

### Mobile — React Native + Expo

Expected prerequisites:

- Expo tooling via project workspace (`npx expo`)
- Android SDK for Android builds; Xcode + CocoaPods for iOS (macOS only)

## 7. CI Overview

Baseline workflow: `.github/workflows/ci.yml`

- Runs on pushes and pull requests targeting `main`.
- Executes `node scripts/check-skeleton.mjs` on Ubuntu with Node.js 22.
- No database services or application builds yet.

Additional workflows (lint, tests, contract checks, Docker image builds) are **Planned** and should be introduced only with verified commands.

## 8. Troubleshooting

| Symptom | Likely cause | Action |
| --- | --- | --- |
| `port is already allocated` | Another local service uses the port | Override the matching `*_PORT` in `.env` and restart Compose. |
| `Cannot connect to the Docker daemon` | Docker Desktop/Engine not running | Start Docker and re-run the command. |
| Qdrant unhealthy on first start | Volume permission issues | Check `docker compose logs qdrant`; on Linux ensure the volume is writable. |
| Script says missing file/dir | Incomplete checkout or accidental deletion | Re-clone or restore files; do not bypass the check. |

## 9. Environment Notes

- **Windows:** PowerShell examples use `Copy-Item`; scripts require Node.js on `PATH`. Ensure Git preserves line endings (`.gitattributes` can normalize text files if needed).
- **Proxy/registry restrictions:** configure Docker registry mirrors or proxy settings at the Docker environment level, not in the repository.
- **Secrets:** keep `.env` untracked. Only names and safe defaults belong in `.env.example`.
