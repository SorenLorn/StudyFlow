# Phase 0.2 Report — Engineering Infrastructure & Architecture Readiness

- **Date:** 2026-12-29
- **Repository:** https://github.com/SorenLorn/StudyFlow
- **Scope:** Monorepo tooling, architecture and communication specification, Docker infrastructure, GitHub collaboration assets, documentation consistency. No business functionality was implemented.

## 1. Modified and Created Files

### Created

| File                                                                       | Reason                                                                                                                          |
| -------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `package.json`                                                             | Root private package with pinned `packageManager`, Node/pnpm engines, and `check` / `lint` / `format` / `format:check` scripts. |
| `pnpm-workspace.yaml`                                                      | Declares JS/TS workspace members (`apps/*`, `services/api`, `packages/*`) and explicitly excludes `services/ai`.                |
| `pnpm-lock.yaml`                                                           | Committed JS/TS lockfile for reproducible root tooling installs.                                                                |
| `tsconfig.base.json`                                                       | Shared strict TypeScript baseline for future workspace `tsconfig.json` files.                                                   |
| `eslint.config.mjs`                                                        | Shared ESLint flat config (`@eslint/js` + `typescript-eslint`).                                                                 |
| `.prettierrc.json`, `.prettierignore`                                      | Shared Prettier formatting rules and ignore list.                                                                               |
| `.editorconfig`                                                            | Cross-editor indentation, line ending, and whitespace defaults.                                                                 |
| `scripts/check-boundaries.mjs`                                             | Validates pnpm workspace membership (including `services/ai` exclusion) and dependency direction rules.                         |
| `SECURITY.md`                                                              | Private vulnerability reporting policy via GitHub Security Advisories.                                                          |
| `.github/pull_request_template.md`                                         | PR summary, scope/status honesty, verification commands, and checklist.                                                         |
| `.github/ISSUE_TEMPLATE/bug_report.md`, `feature_request.md`, `config.yml` | Bug and feature issue forms; disables blank issues and links to private security reporting.                                     |
| `.github/CODEOWNERS`                                                       | Draft placeholder; no active ownership rules until both maintainer accounts are confirmed.                                      |
| `docs/adr/README.md`                                                       | ADR index and template.                                                                                                         |
| `docs/adr/ADR-0001-monorepo-tooling-and-boundaries.md`                     | Decision: pnpm workspace, shared TS/ESLint/Prettier config, package boundaries.                                                 |
| `docs/adr/ADR-0002-python-dependency-management.md`                        | Decision: `uv` for `services/ai`, committed `uv.lock`, excluded from pnpm.                                                      |
| `docs/adr/ADR-0003-service-communication-and-contracts.md`                 | Decision: REST/SSE/WebSocket applicability, OpenAPI contract ownership, TypeScript type generation, shared package limits.      |
| `docs/adr/ADR-0004-local-infrastructure-and-object-storage.md`             | Decision: Compose services (PostgreSQL, Redis, Qdrant, MinIO), ports, health checks, reset procedure, verification limits.      |
| `docs/adr/ADR-0005-cross-service-conventions.md`                           | Decision: unified error envelope, auth boundaries, structured logging, request tracing, idempotency.                            |
| `PHASE_0_2_REPORT.md`                                                      | This report.                                                                                                                    |

### Modified

| File                                                                                                                                         | Reason                                                                                                                                                                         |
| -------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `.env.example`                                                                                                                               | Added MinIO/S3 variables (`MINIO_*`, `S3_*`), changed default PostgreSQL host port to 5433 and Expo dev port to 8082 to avoid observed conflicts, documented port rationale.   |
| `.gitignore`                                                                                                                                 | Stopped ignoring `uv.lock` (Python lockfile must be committed per ADR-0002).                                                                                                   |
| `infrastructure/docker/docker-compose.yml`                                                                                                   | Added `minio` service, isolated `studyflow` bridge network, health checks for all services, named MinIO volume, PostgreSQL host port 5433 default, verification-status header. |
| `infrastructure/docker/README.md`                                                                                                            | Added MinIO, prerequisites, start/stop/logs/reset instructions, endpoints, health checks, volumes, troubleshooting, explicit unverified status.                                |
| `.github/workflows/ci.yml`                                                                                                                   | Upgraded baseline CI to install pnpm tooling with `--frozen-lockfile` and run `pnpm check`, `pnpm lint`, `pnpm format:check`; added concurrency and minimal permissions.       |
| `scripts/check-skeleton.mjs`                                                                                                                 | Extended required files (tooling configs, ADRs, GitHub templates, SECURITY, CODEOWNERS) and env/Compose assertions (MinIO/S3).                                                 |
| `README.md`                                                                                                                                  | Updated status to Phase 0.2, stack/architecture (MinIO), repository structure, prerequisites, quick start, docs links, project status.                                         |
| `docs/README.md`                                                                                                                             | Updated phase, added ADR index link, documented "Not verified" convention.                                                                                                     |
| `docs/ARCHITECTURE.md`                                                                                                                       | Updated to v0.2: tooling ownership, dependency rules, REST/SSE/WebSocket applicability, MinIO/file storage ownership, error/auth/log/trace references, open decisions.         |
| `docs/ROADMAP.md`                                                                                                                            | Added Phase 0.1/0.2 status tables; clarified Phase 2 Python/uv and file-storage workstreams; aligned Desktop/Mobile to Phase 5.                                                |
| `docs/CONTRIBUTING.md`                                                                                                                       | Updated phase, linked ADR directory and SECURITY.md, documented pnpm/uv tooling standards and PR verification commands.                                                        |
| `docs/API_CONTRACT.md`                                                                                                                       | Updated to v0.2: transport selection, unified error envelope, logging/tracing, object storage flow, OpenAPI/TypeScript generation plan, idempotency.                           |
| `docs/DEVELOPMENT.md`                                                                                                                        | Updated prerequisites (pnpm, uv, Docker), root tooling commands, Compose commands including MinIO, ports, Python tooling plan, troubleshooting, explicit unverified notes.     |
| `scripts/README.md`                                                                                                                          | Documented `check-boundaries.mjs` and root pnpm scripts.                                                                                                                       |
| `apps/README.md`, `apps/desktop/README.md`, `apps/mobile/README.md`, `apps/web/README.md`, `services/ai/README.md`, `services/api/README.md` | Aligned phase references (Desktop/Mobile Phase 5), noted uv for `services/ai`, S3/MinIO and contract tooling for `services/api`/`apps/web`.                                    |
| `packages/README.md`, `services/README.md`                                                                                                   | Reformatted by Prettier; no content change beyond formatting.                                                                                                                  |

No existing business code, other repositories, or unrelated files were modified.

## 2. Final Technical Architecture and Dependency Boundaries

### Tooling ownership

| Ecosystem | Tooling                                                                                                            | Scope                                                |
| --------- | ------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------- |
| JS/TS     | pnpm `10.34.10` workspaces, TypeScript `5.9.3`, ESLint `10.17.0` + `typescript-eslint` `8.79.0`, Prettier `3.10.3` | `apps/*`, `services/api`, `packages/*`, root scripts |
| Python    | `uv` + `pyproject.toml` + committed `uv.lock` (planned Phase 2)                                                    | `services/ai` only; **not** in pnpm workspace        |
| Rust      | Cargo / Tauri CLI (planned Phase 5)                                                                                | `apps/desktop`                                       |

- `pnpm-workspace.yaml` includes `apps/*`, `services/api`, `packages/*`; `services/ai` is explicitly excluded and is validated by `scripts/check-boundaries.mjs`.
- TypeScript is pinned to `^5.9.3` because `typescript-eslint@8.x` declares a peer range below TypeScript 6.1 (the initially resolved `typescript@7.1.2` produced unmet-peer warnings).

### Dependency boundaries (documented in ADR-0001 and enforced when manifests exist)

| Workspace            | Allowed workspace dependencies                      | Forbidden                                                  |
| -------------------- | --------------------------------------------------- | ---------------------------------------------------------- |
| `apps/web`           | `packages/ui`, `packages/sdk`, `packages/contracts` | `services/*`, other apps                                   |
| `apps/desktop`       | `packages/ui`, `packages/sdk`, `packages/contracts` | `services/*`, other apps                                   |
| `apps/mobile`        | `packages/sdk`, `packages/contracts`                | `packages/ui` (DOM), `services/*`, other apps              |
| `services/api`       | `packages/contracts`, `packages/sdk`                | `apps/*`, `packages/ui`, `services/ai` (runtime HTTP only) |
| `packages/contracts` | none                                                | everything else                                            |
| `packages/sdk`       | `packages/contracts`                                | apps, services, `packages/ui`                              |
| `packages/ui`        | `packages/contracts`                                | apps, services, `packages/sdk`                             |

### Service boundaries and communication

- `services/api` (NestJS, Planned Phase 1) owns the public `/v1` REST + SSE API, authentication/authorization, PostgreSQL/Prisma system of record, file metadata + S3 object storage access, and AI run metadata.
- `services/ai` (FastAPI + LangGraph, Planned Phase 2) is internal-only (`/internal/v1`), owns chunking/embedding/retrieval and agent graphs, uses Qdrant (default) or pgvector, and never directly owns user tables or raw files.
- Clients never call `services/ai` directly; internal calls use `INTERNAL_SERVICE_TOKEN` in development (stronger service auth Planned Phase 6).
- REST for CRUD/queries; SSE for one-way streaming (agent tokens, citations, status); WebSocket reserved for future bidirectional features and not implemented (requires a new ADR).
- Contract-first: OpenAPI 3.1 + JSON Schema in `packages/contracts`; TypeScript types generated with `openapi-typescript` (Planned Phase 1); Python mirrors schemas with Pydantic and contract tests (Planned Phase 2).
- Unified error envelope, structured logging fields, request/trace ID propagation, and idempotency rules are documented in `docs/API_CONTRACT.md` and ADR-0005.
- Shared package limits: `packages/ui` is React DOM only (Web + Desktop webview); Mobile shares tokens/contracts/SDK only.

### Infrastructure

- Docker Compose services: `postgres` (`pgvector/pgvector:pg16`), `redis` (`redis:7-alpine`), `qdrant` (`qdrant/qdrant:v1.12.4`), `minio` (`pgsty/minio:RELEASE.2026-08-04T00-00-00Z`), all with health checks, named volumes, `restart: unless-stopped`, and a dedicated `studyflow` bridge network.
- Default host ports: PostgreSQL 5433, Redis 6379, Qdrant 6333/6334, MinIO 9000/9001, API 3001, Web 3000, AI 8000, Tauri 1420, Expo 8082.

## 3. Docker Verification Results

### Verified

| Check                                                                                                                                        | Result                                                                                                                                                                                                                                               |
| -------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| YAML syntax parse of `infrastructure/docker/docker-compose.yml`, `.github/workflows/ci.yml`, `pnpm-workspace.yaml` (Python `yaml.safe_load`) | PASS                                                                                                                                                                                                                                                 |
| Parsed Compose services                                                                                                                      | `minio`, `postgres`, `qdrant`, `redis`                                                                                                                                                                                                               |
| Parsed Compose volumes                                                                                                                       | `studyflow_minio_data`, `studyflow_postgres_data`, `studyflow_qdrant_data`, `studyflow_redis_data`                                                                                                                                                   |
| Parsed Compose networks                                                                                                                      | `studyflow`                                                                                                                                                                                                                                          |
| `scripts/check-skeleton.mjs` assertions for `S3_*`/`MINIO_*` keys and `minio:` service                                                       | PASS                                                                                                                                                                                                                                                 |
| Local port inspection before changing defaults                                                                                               | `5432` occupied by host `postgres` (PID 6448) → changed Compose default host port to `5433`; `8081` occupied by `java` (PID 19176) → changed `EXPO_DEV_PORT` to `8082`; 3000, 3001, 6379, 6333, 6334, 8000, 9000, 9001, 1420 were free at check time |
| Image tag metadata lookup (Docker Hub API)                                                                                                   | `pgvector/pgvector:pg16`, `redis:7-alpine`, `qdrant/qdrant:v1.12.4` exist; `pgsty/minio:RELEASE.2026-08-04T00-00-00Z` exists                                                                                                                         |
| MinIO official image evaluation                                                                                                              | `minio/minio` returned HTTP 404 on Docker Hub; `quay.io/minio/minio` anonymous token request returned HTTP 401; community image `pgsty/minio` selected and recorded in ADR-0004                                                                      |

### NOT verified

| Check                                                    | Status                                                                                                                                     |
| -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `docker --version` / `docker compose config`             | NOT RUN — `docker` command is not installed in the Phase 0.2 environment (not on PATH, no Docker Desktop/Program Files installation found) |
| Container image pull                                     | NOT RUN                                                                                                                                    |
| `docker compose up -d`, health checks, container startup | NOT RUN                                                                                                                                    |
| MinIO bucket creation / S3 connectivity                  | NOT RUN (not automated yet)                                                                                                                |

No container startup or health-check success is claimed. These items must be verified on a machine with Docker before depending on the stack (recommended before Phase 2).

## 4. CI Verification Results

### Local verification (executed in this environment)

| Command                                                      | Result                                                                                     |
| ------------------------------------------------------------ | ------------------------------------------------------------------------------------------ |
| `node --version` / `pnpm --version`                          | Node `v26.13.1`, pnpm `10.34.10`                                                           |
| `pnpm install --frozen-lockfile`                             | PASS (lockfile up to date)                                                                 |
| `pnpm check` (`check-skeleton.mjs` + `check-boundaries.mjs`) | PASS — 36 required files / 12 directories; workspace manifests scanned: 0 (none exist yet) |
| `pnpm lint` (`eslint .`)                                     | PASS — 0 errors, 0 warnings                                                                |
| `pnpm format:check` (`prettier --check .`)                   | PASS — all matched files formatted                                                         |
| Python YAML parse of Compose / CI / workspace files          | PASS                                                                                       |
| `uv --version`                                               | NOT AVAILABLE — `uv` is not installed in this environment; uv commands were not executed   |

### Remote GitHub Actions

- Run for commit `89b9820`: **completed / success** — [CI run 52429028160](https://github.com/SorenLorn/StudyFlow/actions/runs/52429028160).
- CI job steps executed: `pnpm install --frozen-lockfile`, `pnpm check`, `pnpm lint`, `pnpm format:check` on `ubuntu-latest` with Node.js 22 and pnpm `10.34.10`.
- Earlier baseline run for commit `33a3cbd` also succeeded ([run 52339160724](https://github.com/SorenLorn/StudyFlow/actions/runs/52339160724)).
- The follow-up commit that updates this report re-runs the same CI workflow; the report content change does not alter code or configuration.

## 5. Remaining Risks and Unfinished Items

| Item                                                                          | Risk / Impact                                                                                                                          | Mitigation / Next step                                                                                                                |
| ----------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| Docker runtime unverified                                                     | Compose may fail on image pull, health check, or volume permissions on first run                                                       | Verify `docker compose config`, `up -d`, `ps`, and logs on a Docker-enabled machine before Phase 2; record results in the next report |
| MinIO image is community `pgsty/minio`                                        | Official MinIO image was not reachable from the evaluation environment; community image may lag or change                              | Validate image provenance and behavior with Docker; replace with official/validated image if available and update ADR-0004            |
| MinIO bucket bootstrap not automated                                          | First file-storage test needs manual bucket creation                                                                                   | Add init job/client in Phase 1/2 when storage module exists                                                                           |
| `uv` not installed/verified                                                   | Python tooling workflow and lockfile not yet exercised on team machines                                                                | Install `uv` and verify `uv lock` / `uv sync --frozen` in Phase 2                                                                     |
| CODEOWNERS has no active rules                                                | GitHub cannot auto-request reviewers until both maintainer accounts are confirmed                                                      | Confirm both GitHub accounts and uncomment rules                                                                                      |
| Branch protection / required reviews not configured                           | Two-maintainer cross-review rule is documented but not enforced by GitHub                                                              | Configure branch protection for `main` once both accounts are confirmed                                                               |
| TypeScript pinned to 5.9.x                                                    | Cannot use TypeScript 6/7 features until `typescript-eslint` supports them                                                             | Revisit dependency versions in Phase 1                                                                                                |
| Contract generation and compatibility checks not implemented                  | OpenAPI/TS type generation is a documented plan only                                                                                   | Implement in Phase 1 (`openapi-typescript` + contract tests)                                                                          |
| No automated tests for scripts                                                | `check-skeleton.mjs` and `check-boundaries.mjs` have no unit tests; boundary enforcement has not been exercised against real manifests | Add fixture-based tests when workspace manifests appear                                                                               |
| CI runs Node 22 while local Node is 26                                        | Minor runtime differences in tooling                                                                                                   | Acceptable; CI is the source of truth for Node 22                                                                                     |
| Production auth hardening (mTLS/short-lived tokens), OpenTelemetry, WebSocket | Documented as Planned; not implemented                                                                                                 | Address in Phase 3/6 with ADRs                                                                                                        |
| Application workspaces remain placeholders                                    | No runnable app/service yet                                                                                                            | Begin Phase 1: NestJS bootstrap, contracts/sdk, web shell                                                                             |

## 6. Readiness for Phase 1

**Conditionally ready.**

Phase 1 can begin on the JS/TS side now: pnpm workspace, shared TypeScript/ESLint/Prettier configuration, lockfile, boundary checks, ADRs, collaboration templates, and local/CI checks are in place. Before relying on backend infrastructure or the Python service, the following conditions should be satisfied:

1. Verify Docker Compose startup/health on a Docker-enabled machine (can run in parallel with early Phase 1 NestJS/web work that uses SQLite-free unit tests or after Docker verification).
2. Confirm both maintainer GitHub accounts and populate `CODEOWNERS`; enable branch protection for `main`.
3. Install `uv` and verify the Python toolchain when Phase 2 starts.

No business functionality has been implemented in Phase 0.2, and no unexecuted test is marked as PASS.
