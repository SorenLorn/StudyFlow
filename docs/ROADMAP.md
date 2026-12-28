# StudyFlow Roadmap

> **Current phase:** Phase 0 — Foundation.
> **Legend:** `Done` = present in the repository and verified; `In progress` = actively being prepared; `Planned` = not started.

## Phase 0 — Foundation (Current)

Goal: establish the repository, architecture baseline, infrastructure configuration, and collaboration rules.

| Deliverable | Status | Notes |
| --- | --- | --- |
| Public GitHub repository with metadata and topics | Done | AGPL-3.0, `main` default branch, Node `.gitignore`. |
| Project skeleton (`apps/`, `services/`, `packages/`, `infrastructure/`, `docs/`, `scripts/`, `.github/workflows/`) | Done | Directories contain planning READMEs only. |
| Foundation documentation set | Done | Architecture, roadmap, contributing, API contract, development guide. |
| Infrastructure Docker Compose (PostgreSQL + pgvector, Redis, Qdrant) | Done (draft) | Prepared for local development; not yet validated in CI. |
| Environment template `.env.example` | Done | No secrets committed. |
| Baseline CI workflow | Done | Runs repository skeleton check only. |
| Repository validation script | Done | `node scripts/check-skeleton.mjs`. |

**Exit criteria:** repository skeleton, documentation, Compose draft, and baseline CI are merged on `main`.

## Phase 1 — Workspace Foundation and Web MVP (Planned)

Goal: make the first vertical slice runnable end to end: account/workspace, notes/documents, and the web shell.

| Workstream | Scope | Status |
| --- | --- | --- |
| Monorepo tooling | Workspace manifest, shared TypeScript config, lint/format pipeline. | Planned |
| `services/api` bootstrap | NestJS application skeleton, health checks, configuration module, Prisma baseline. | Planned |
| Core data model | Users, workspaces, collections, documents, notes with migrations. | Planned |
| Auth & authorization | Session strategy, workspace membership checks, API guardrails. | Planned |
| `packages/contracts` & `sdk` | Initial OpenAPI spec, generated TypeScript client, error normalization. | Planned |
| `apps/web` shell | Next.js app shell, workspace navigation, Markdown editor prototype. | Planned |
| `packages/ui` | Design tokens and initial accessible primitives. | Planned |

**Exit criteria:** a user can sign in, create a workspace, create/edit/delete notes, and reload them from PostgreSQL through the web client. Automated tests cover API unit and integration paths.

## Phase 2 — Knowledge Ingestion and RAG (Planned)

Goal: turn workspace content into retrievable knowledge with citations.

| Workstream | Scope | Status |
| --- | --- | --- |
| `services/ai` bootstrap | FastAPI app skeleton, health/readiness, internal auth middleware, contract tests. | Planned |
| Ingestion pipeline | Chunking, embedding provider abstraction, idempotent indexing. | Planned |
| Vector storage | Qdrant integration (default) and pgvector evaluation/fallback. | Planned |
| Retrieval & citations | Hybrid retrieval strategy, reranking hooks, citation payloads. | Planned |
| Document status UX | Ingestion progress, retry, re-index, deletion propagation. | Planned |

**Exit criteria:** documents are indexed reliably; RAG queries return citation-backed answers; deletion removes vectors; contract tests cover both services.

## Phase 3 — AI Agents and Tutor Workflows (Planned)

Goal: deliver LangGraph-powered study agents with safe, observable executions.

| Workstream | Scope | Status |
| --- | --- | --- |
| Agent runtime | LangGraph graph definitions, run lifecycle, cancellation, timeouts. | Planned |
| Study agents | Explainer, Socratic tutor, quiz generator, review assistant. | Planned |
| Streaming UX | SSE event contract, client stream rendering, reconnect behavior. | Planned |
| Run persistence | Run metadata, prompt/response audit fields, retention policy. | Planned |
| Safety guardrails | Tool permission boundaries, prompt-injection mitigations. | Planned |

**Exit criteria:** users can start, stream, cancel, and inspect agent runs; failures degrade gracefully; evaluation fixtures exist for core agents.

## Phase 4 — Personalized Learning Workflows (Planned)

Goal: turn knowledge interaction into structured learning outcomes.

| Workstream | Scope | Status |
| --- | --- | --- |
| Study plans | Goal setting, task breakdown, progress tracking. | Planned |
| Spaced repetition | Review scheduling algorithm, review queue, reminders. | Planned |
| Quizzes & mastery | Generated assessments, scoring, mistake review. | Planned |
| Learning analytics | Activity summaries, mastery trends, time spent. | Planned |

**Exit criteria:** a learner can create a plan, complete reviews and quizzes, and see accurate progress analytics persisted across sessions.

## Phase 5 — Desktop and Mobile Clients (Planned)

Goal: bring the core learning workflow to Tauri Desktop and Expo Mobile with offline-aware behavior.

| Workstream | Scope | Status |
| --- | --- | --- |
| `apps/desktop` | Tauri 2 shell, Rust command layer, local cache and file import/export. | Planned |
| `apps/mobile` | Expo app shell, core learning flows, push notification integration. | Planned |
| Sync design | Offline queue, conflict handling, revision strategy. | Planned |
| Packaging & signing | Installer builds, update channel design, release pipeline. | Planned |

**Exit criteria:** Desktop and Mobile support the core read/write learning loop; Desktop can operate offline for local notes; sync conflicts are resolved deterministically and documented.

## Phase 6 — Hardening, Observability, and Ecosystem (Planned)

Goal: make StudyFlow dependable and extensible for real users and contributors.

| Workstream | Scope | Status |
| --- | --- | --- |
| Observability | Structured logs, tracing, AI run metrics, dashboards. | Planned |
| Quality & evaluation | Retrieval evaluation datasets, agent regression suites, performance budgets. | Planned |
| Security review | Dependency scanning, threat model, secret rotation guidance. | Planned |
| Deployment automation | Container images for API/AI, staging/production deployment guides. | Planned |
| Extensibility | Plugin/tool interfaces and documented extension points. | Planned |

**Exit criteria:** documented operational runbooks, measurable quality gates in CI, and a stable extension contract.

## Out of Scope (for now)

- Copying or porting third-party product code, assets, or UI implementations.
- Containerizing native Tauri or React Native development toolchains.
- Hosted SaaS billing or enterprise administration in early phases.
- Multi-tenant organization complexity before the single-workspace flow is solid.
