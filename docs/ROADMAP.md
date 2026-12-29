# StudyFlow Roadmap

> **Current phase:** Phase 1 (Workspace Foundation and Web MVP) is implemented and verified locally; S1 (Web vertical slice with AI stubbed) has initial SDK/API/Web chat scaffolding in place. The S0 contract freeze is prepared on `docs/s0-contract-freeze` (ADR-0008 **Proposed**, pending cross-approval); real `services/ai` integration is S2.
> **Legend:** `Done` = present in the repository and verified; `In progress` = actively being prepared; `Planned` = not started; `Not verified` = configuration exists but runtime verification was not possible in the current environment.

## Phase 0.1 — Foundation

Goal: establish the repository, architecture baseline, infrastructure configuration, and collaboration rules.

| Deliverable                                                                                                        | Status       | Notes                                                                 |
| ------------------------------------------------------------------------------------------------------------------ | ------------ | --------------------------------------------------------------------- |
| Public GitHub repository with metadata and topics                                                                  | Done         | AGPL-3.0, `main` default branch, Node `.gitignore`.                   |
| Project skeleton (`apps/`, `services/`, `packages/`, `infrastructure/`, `docs/`, `scripts/`, `.github/workflows/`) | Done         | Directories contain planning READMEs only.                            |
| Foundation documentation set                                                                                       | Done         | Architecture, roadmap, contributing, API contract, development guide. |
| Infrastructure Docker Compose (PostgreSQL + pgvector, Redis, Qdrant)                                               | Done (draft) | Prepared for local development; not yet validated in CI.              |
| Environment template `.env.example`                                                                                | Done         | No secrets committed.                                                 |
| Baseline CI workflow                                                                                               | Done         | Runs repository skeleton check only.                                  |
| Repository validation script                                                                                       | Done         | `node scripts/check-skeleton.mjs`.                                    |

## Phase 0.2 — Engineering Infrastructure & Architecture Readiness (Current)

Goal: make the repository ready for Phase 1 implementation without adding business code.

| Deliverable                                                                               | Status                                 | Notes                                                                                                             |
| ----------------------------------------------------------------------------------------- | -------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| pnpm workspace (`pnpm-workspace.yaml`, root `package.json`, `pnpm-lock.yaml`)             | Done                                   | `services/ai` intentionally excluded; ADR-0001.                                                                   |
| Shared TypeScript / ESLint / Prettier / EditorConfig configuration                        | Done                                   | Root tooling installed; `pnpm lint` and `pnpm format:check` verified locally.                                     |
| Workspace boundary validation script                                                      | Done                                   | `scripts/check-boundaries.mjs`; part of `pnpm check`.                                                             |
| Python dependency management plan (uv)                                                    | Done (decision)                        | Documented in ADR-0002; `uv` not installed in Phase 0.2 environment, no Python project yet.                       |
| Architecture & communication specification                                                | Done                                   | REST/SSE/WebSocket applicability, OpenAPI/TS generation, error/auth/log/trace rules; ADR-0003, ADR-0005.          |
| Docker Compose infrastructure (PostgreSQL, Redis, Qdrant, MinIO)                          | Done (config) / Not verified (runtime) | YAML syntax validated; container startup not verified because Docker is unavailable in the environment; ADR-0004. |
| GitHub collaboration assets (PR template, issue templates, SECURITY.md, draft CODEOWNERS) | Done                                   | CODEOWNERS intentionally has no active rules until both maintainer accounts are confirmed.                        |
| ADR directory and initial decisions                                                       | Done                                   | ADR-0001 – ADR-0005.                                                                                              |
| Updated baseline CI (install, check, lint, format)                                        | Done                                   | Workflow updated; local commands verified; remote CI run result recorded in `PHASE_0_2_REPORT.md`.                |
| Phase 0.2 report                                                                          | Done                                   | `PHASE_0_2_REPORT.md`.                                                                                            |

**Exit criteria:** tooling configuration and lockfile are committed, local checks pass, documentation is consistent, and remaining unverified items (Docker runtime, `uv`) are explicitly recorded.

## Phase 1 — Workspace Foundation and Web MVP (Implemented, verified locally)

Goal: make the first vertical slice runnable end to end: account/workspace, notes/documents, and the web shell.

| Workstream                   | Scope                                                                                    | Status |
| ---------------------------- | ---------------------------------------------------------------------------------------- | ------ |
| Task orchestration           | Decide whether pnpm scripts alone suffice or Turborepo is warranted.                     | Done   | Root pnpm `--filter` scripts; no Turborepo in Phase 1 (ADR-0007).                                                                                           |
| `services/api` bootstrap     | NestJS application skeleton, health checks, configuration module, Prisma baseline.       | Done   | NestJS 11, `/v1` prefix, health live/ready, config module, Prisma 6 baseline.                                                                               |
| Core data model              | Users, workspaces, collections, documents, notes with migrations.                        | Done   | Migration `20261229061010_init`: users, sessions, workspaces, workspace_members, collections, notes, documents (documents: schema only, endpoints Phase 2). |
| Auth & authorization         | Session strategy, workspace membership checks, API guardrails.                           | Done   | Email + password (scrypt), opaque sessions (cookie/bearer), membership + role checks (ADR-0006). Invitations and member management UI pending.              |
| `packages/contracts` & `sdk` | Initial OpenAPI spec, generated TypeScript types, generated client, error normalization. | Done   | `openapi/public.v1.yaml`, generated types, typed SDK client with `StudyFlowApiError`.                                                                       |
| `apps/web` shell             | Next.js app shell, workspace navigation, Markdown editor prototype.                      | Done   | Login, workspaces, collections, Markdown editor with preview, optimistic-concurrency save and conflict recovery, note delete.                               |
| `packages/ui`                | Design tokens and initial accessible primitives.                                         | Done   | Tokens + Button, Input, Textarea, Card, Alert.                                                                                                              |

**Exit criteria (met locally):** a user can sign in, create a workspace, create/edit/delete notes, and reload them from PostgreSQL through the web client. Automated tests cover API unit and integration paths (`pnpm test:api`: 12 unit + 15 e2e tests; plus a browser flow). See [PHASE_1_REPORT.md](../PHASE_1_REPORT.md). Tests are not yet wired into CI.

## S0 — Contract Freeze (Pre-Phase 2; branch prepared, pending cross-approval)

Goal: freeze the seams between clients, the core API, and the AI service so S1 (Web vertical slice) and S2 (AI service skeleton) can proceed in parallel.

| Deliverable                                                                       | Status               | Notes                                                                                                                                   |
| --------------------------------------------------------------------------------- | -------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| ADR-0008: core API ownership and S0 contract freeze                               | Proposed             | Pending confirmation by both maintainers; `services/api` proposed to the client/platform maintainer.                                    |
| Public `/v1` contract expansion for documents, runs (SSE + approvals), and review | Done (contract only) | `packages/contracts/openapi/public.v1.yaml`; generated types updated; runs proxy implemented in S1; documents/review still **Planned**. |
| Internal `/internal/v1` paths and SSE event contract                              | Done (contract only) | `docs/API_CONTRACT.md` §7–§8; 10 event names including `tool.approval.required` and `tool.approval.resolved`.                           |
| Contract generation and repository checks                                         | Done                 | `pnpm --filter @studyflow/contracts build`, `pnpm check`.                                                                               |

**Exit criteria:** both maintainers cross-approve ADR-0008 and the contract PR; generated types match `public.v1.yaml`; remaining open follow-ups are recorded in `docs/API_CONTRACT.md` §12.

## S1 — Web Vertical Slice (In progress; AI service stubbed)

Goal: make the Web client the contract validator for the run/SSE flow before the real AI service is available.

| Deliverable                                    | Status       | Notes                                                                                                                                                |
| ---------------------------------------------- | ------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| SDK runs/documents/review methods + SSE helper | Done         | `packages/sdk` `runs.subscribe` / `subscribeRun` with Last-Event-ID, dedupe, terminal handling, reconnect, AbortController; 6 SDK tests pass.        |
| API `/v1/runs` proxy + persistence             | Done (S1)    | `ai_runs` migration; create/get/cancel/approvals/SSE proxy; idempotency key; `503 DEPENDENCY_UNAVAILABLE` when AI is down; 7 new API e2e tests pass. |
| Web chat shell                                 | Done (S1)    | `/workspaces/[workspaceId]/chat`: agent/policy selection, streaming text, citations, cancel, approval card; shared components live in `packages/ui`. |
| End-to-end against real `services/ai`          | Planned (S2) | FastAPI + LangGraph + PostgreSQL/Redis checkpointer, weekend merge.                                                                                  |

**Exit criteria:** Web renders a complete SSE stream from a stubbed or real internal service and ends with exactly one terminal event; `pnpm check` and API/SDK tests pass.

> Follow-ups already added to `public.v1.yaml` (implementation Planned, Phase 2): `GET /v1/documents/{documentId}/content`, `GET /v1/documents/{documentId}/chunks/{chunkId}`, and `POST /v1/documents/{documentId}/reindex`.

## Phase 2 — Knowledge Ingestion and RAG (Planned)

Goal: turn workspace content into retrievable knowledge with citations.

| Workstream              | Scope                                                                                                                             | Status                                                                                                         |
| ----------------------- | --------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| `services/ai` bootstrap | uv project (`pyproject.toml`, committed `uv.lock`), FastAPI skeleton, health/readiness, internal auth middleware, contract tests. | Planned                                                                                                        |
| File storage            | S3-compatible client in `services/api` (MinIO locally), upload/download/presigned URL flow, bucket initialization.                | Partial: presigned upload-slot/finalize/reindex/content/delete implemented; bucket init + chunk lookup pending |
| Ingestion pipeline      | Chunking, embedding provider abstraction, idempotent indexing.                                                                    | Planned                                                                                                        |
| Vector storage          | Qdrant integration (default) and pgvector evaluation/fallback.                                                                    | Planned                                                                                                        |
| Retrieval & citations   | Hybrid retrieval strategy, reranking hooks, citation payloads.                                                                    | Planned                                                                                                        |
| Document status UX      | Ingestion progress, retry, re-index, deletion propagation.                                                                        | Planned                                                                                                        |

**Exit criteria:** documents are indexed reliably; RAG queries return citation-backed answers; deletion removes vectors and objects; contract tests cover both services.

> Phase 2 initial backend slice landed in `services/api`: upload-slot, finalize, reindex, content, delete, `documents`/`ai_runs` migrations. Markdown/plain-text extraction is implemented; PDF/DOCX/EPUB extraction and the chunk lookup endpoint remain planned.

## Phase 3 — AI Agents and Tutor Workflows (Planned)

Goal: deliver LangGraph-powered study agents with safe, observable executions.

| Workstream        | Scope                                                               | Status  |
| ----------------- | ------------------------------------------------------------------- | ------- |
| Agent runtime     | LangGraph graph definitions, run lifecycle, cancellation, timeouts. | Planned |
| Study agents      | Explainer, Socratic tutor, quiz generator, review assistant.        | Planned |
| Streaming UX      | SSE event contract, client stream rendering, reconnect behavior.    | Planned |
| Run persistence   | Run metadata, prompt/response audit fields, retention policy.       | Planned |
| Safety guardrails | Tool permission boundaries, prompt-injection mitigations.           | Planned |

**Exit criteria:** users can start, stream, cancel, and inspect agent runs; failures degrade gracefully; evaluation fixtures exist for core agents.

## Phase 4 — Personalized Learning Workflows (Planned)

Goal: turn knowledge interaction into structured learning outcomes.

| Workstream         | Scope                                                 | Status  |
| ------------------ | ----------------------------------------------------- | ------- |
| Study plans        | Goal setting, task breakdown, progress tracking.      | Planned |
| Spaced repetition  | Review scheduling algorithm, review queue, reminders. | Planned |
| Quizzes & mastery  | Generated assessments, scoring, mistake review.       | Planned |
| Learning analytics | Activity summaries, mastery trends, time spent.       | Planned |

**Exit criteria:** a learner can create a plan, complete reviews and quizzes, and see accurate progress analytics persisted across sessions.

## Phase 5 — Desktop and Mobile Clients (Planned)

Goal: bring the core learning workflow to Tauri Desktop and Expo Mobile with offline-aware behavior.

| Workstream          | Scope                                                                  | Status  |
| ------------------- | ---------------------------------------------------------------------- | ------- |
| `apps/desktop`      | Tauri 2 shell, Rust command layer, local cache and file import/export. | Planned |
| `apps/mobile`       | Expo app shell, core learning flows, push notification integration.    | Planned |
| Sync design         | Offline queue, conflict handling, revision strategy.                   | Planned |
| Packaging & signing | Installer builds, update channel design, release pipeline.             | Planned |

**Exit criteria:** Desktop and Mobile support the core read/write learning loop; Desktop can operate offline for local notes; sync conflicts are resolved deterministically and documented.

## Phase 6 — Hardening, Observability, and Ecosystem (Planned)

Goal: make StudyFlow dependable and extensible for real users and contributors.

| Workstream                        | Scope                                                                        | Status  |
| --------------------------------- | ---------------------------------------------------------------------------- | ------- |
| Observability                     | Structured logs, OpenTelemetry tracing, AI run metrics, dashboards.          | Planned |
| Service-to-service auth hardening | Replace static internal token with short-lived service credentials or mTLS.  | Planned |
| Quality & evaluation              | Retrieval evaluation datasets, agent regression suites, performance budgets. | Planned |
| Security review                   | Dependency scanning, threat model, secret rotation guidance.                 | Planned |
| Deployment automation             | Container images for API/AI, staging/production deployment guides.           | Planned |
| Extensibility                     | Plugin/tool interfaces and documented extension points.                      | Planned |

**Exit criteria:** documented operational runbooks, measurable quality gates in CI, and a stable extension contract.

## Out of Scope (for now)

- Copying or porting third-party product code, assets, or UI implementations.
- Containerizing native Tauri or React Native development toolchains.
- Hosted SaaS billing or enterprise administration in early phases.
- Multi-tenant organization complexity before the single-workspace flow is solid.
