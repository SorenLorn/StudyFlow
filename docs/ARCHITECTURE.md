# StudyFlow Architecture

> **Status:** Updated for S1 (Web vertical slice, AI-stubbed). Phase 1 implemented the NestJS core API, the web client shell, and the shared contracts/SDK/UI packages. S0 froze the public `/v1` contract for documents, agent runs, and review plus the `/internal/v1` contract in [API_CONTRACT.md](API_CONTRACT.md) §7–§8; S1 added the SDK runs/document/review clients + SSE helper, the core API `/v1/runs` proxy (`ai_runs` table), and the web chat route. `services/ai`, documents, review, Desktop, and Mobile remain **Planned**. ADR-0008 is still **Proposed** pending cross-approval by both maintainers.

## 1. Architectural Goals

StudyFlow is designed as an independent, AI-native learning workspace with the following goals:

1. **Clear service boundaries** — keep business logic in the NestJS API and AI orchestration in the Python FastAPI service.
2. **Shared contracts** — TypeScript and Python communicate through versioned OpenAPI/JSON Schema contracts rather than ad-hoc payloads.
3. **Cross-platform consistency** — Web, Desktop, and Mobile consume the same public API and SDK.
4. **Knowledge ownership** — user notes, documents, and learning progress are first-class, portable data.
5. **Grounded AI** — retrieval results carry document references so answers can be cited and verified.
6. **Incremental delivery** — start with infrastructure, tooling, and contracts, then add vertical slices one phase at a time.
7. **Local-first readiness** — Desktop and Mobile are expected to tolerate intermittent connectivity and sync later.
8. **Polyglot without tool mixing** — JS/TS workspaces use pnpm; the Python AI service uses uv independently.

## 2. System Context

```mermaid
flowchart LR
    User["Learner"]

    subgraph Clients["Client Applications (Web implemented; Desktop/Mobile planned)"]
        Web["Web App<br/>Next.js"]
        Desktop["Desktop App<br/>Tauri 2 + Rust"]
        Mobile["Mobile App<br/>React Native + Expo"]
    end

    subgraph Backend["Backend Services (API implemented; AI planned)"]
        API["Core API<br/>NestJS"]
        AI["AI Service<br/>FastAPI + LangGraph"]
    end

    subgraph Storage["Data Stores (Compose prepared)"]
        PG[("PostgreSQL<br/>+ pgvector option")]
        Redis[("Redis")]
        Qdrant[("Qdrant")]
        MinIO[("MinIO<br/>S3-compatible")]
    end

    User --> Web
    User --> Desktop
    User --> Mobile

    Web -->|"HTTPS REST / SSE"| API
    Desktop -->|"HTTPS REST / SSE"| API
    Mobile -->|"HTTPS REST / SSE"| API

    API -->|"Internal REST / SSE"| AI
    API --> PG
    API --> Redis
    API --> MinIO
    AI --> Qdrant
    AI --> PG
    AI --> Redis
```

## 3. Monorepo Layout and Dependency Rules

```text
apps/
  web/        Next.js web client
  desktop/    Tauri 2 + Rust desktop shell and core
  mobile/     React Native + Expo mobile client
services/
  api/        NestJS system of record and public API (pnpm workspace member)
  ai/         FastAPI + LangGraph AI orchestration and RAG (uv-managed Python project)
packages/
  contracts/  OpenAPI, JSON Schema, and generated shared types
  sdk/        TypeScript client for the public API
  ui/         Shared design tokens and UI primitives
infrastructure/
  docker/     Local infrastructure Compose stack
```

### Tooling Ownership

| Ecosystem | Tooling                                                                     | Scope                                                | ADR                                                         |
| --------- | --------------------------------------------------------------------------- | ---------------------------------------------------- | ----------------------------------------------------------- |
| JS/TS     | pnpm 10 workspaces, TypeScript 5.9, ESLint 10 flat config, Prettier 3       | `apps/*`, `services/api`, `packages/*`, root scripts | [ADR-0001](adr/ADR-0001-monorepo-tooling-and-boundaries.md) |
| Python    | uv + `pyproject.toml` + committed `uv.lock` (Planned Phase 2), Ruff, pytest | `services/ai` only — **not** in pnpm workspace       | [ADR-0002](adr/ADR-0002-python-dependency-management.md)    |
| Rust      | Cargo / Tauri CLI                                                           | `apps/desktop` (Planned Phase 5)                     | —                                                           |

### Dependency Direction

- `apps/*` may depend on `packages/sdk` and `packages/contracts`; `apps/web` and `apps/desktop` may also use `packages/ui`.
- `apps/mobile` must **not** depend on `packages/ui` (React DOM components); it may consume shared tokens and `packages/sdk`/`packages/contracts`.
- `packages/sdk` may depend on `packages/contracts`.
- `packages/contracts` has no dependency on runtime application code or other workspace packages.
- `packages/ui` may depend on `packages/contracts` only.
- `services/api` owns the public HTTP surface and may depend only on `packages/contracts` and `packages/sdk`; it calls `services/ai` over HTTP, never via package import.
- `services/ai` never reads or writes core user tables directly; it receives inputs from `services/api` and writes only to AI-owned storage keys/collections.
- `apps/desktop` may eventually host local Rust modules for file access, offline cache, and secure storage; those modules remain behind a Tauri command boundary.

`scripts/check-boundaries.mjs` enforces the pnpm workspace membership and these dependency rules as workspace manifests are added.

## 4. Service Boundaries

### 4.1 Web Client — `apps/web`

**Status:** Implemented (Phase 1) — login, workspaces, collections, Markdown notes editor + preview

- Next.js (App Router) + TypeScript.
- Renders the learning workspace, knowledge editor, study dashboards, and AI chat surfaces.
- Talks to the NestJS public API via `packages/sdk`; uses cookies/tokens according to the auth design once finalized.
- Shares UI primitives with Desktop via `packages/ui`.

### 4.2 Desktop Client — `apps/desktop`

**Status:** Planned (Phase 5)

- Tauri 2 shell with a Rust core.
- Responsibilities: native windowing, local file import/export, secure credential storage, local cache/offline database, and background sync.
- The Rust layer exposes a narrow command surface to the frontend; privileged operations are validated in Rust.
- Native build toolchains are **not** containerized; see [DEVELOPMENT.md](DEVELOPMENT.md).

### 4.3 Mobile Client — `apps/mobile`

**Status:** Planned (Phase 5)

- React Native + Expo.
- Responsibilities: learning workflows on the go, review sessions, quick capture, and notification reminders.
- Designed around the public API and a future offline sync protocol.

### 4.4 Core API — `services/api`

**Status:** Implemented (Phase 1 + S1) — auth, workspaces, collections, notes, health, `/v1/runs` + SSE proxy + approvals/cancel; document/upload and review endpoints planned (Phase 2–4)

- NestJS + PostgreSQL + Prisma.
- **System of record** for users, workspaces, collections, documents, notes, learning plans, review schedules, file metadata, and AI run metadata.
- Owns public authentication and authorization.
- Exposes `/v1` public REST endpoints and SSE streaming endpoints for long-running AI interactions.
- Orchestrates calls to `services/ai` with internal authentication, request tracing, and idempotency.
- Owns database migrations through Prisma once schema work begins.
- Owns file storage access: issues uploads/downloads and stores object metadata in PostgreSQL while binary content lives in S3-compatible storage (MinIO locally).

### 4.5 AI Service — `services/ai`

**Status:** Planned (Phase 2)

- Python + FastAPI + LangGraph, managed independently with uv.
- Responsibilities:
  - document chunking and embedding pipeline;
  - retrieval orchestration across Qdrant or pgvector;
  - LangGraph agent graphs for tutoring, planning, quiz generation, and review;
  - citation assembly and prompt/response metadata.
- Stateless HTTP service that can scale horizontally; durable run state is stored in Redis/PostgreSQL using keys scoped by `services/api`.
- Does not store user credentials, independent account data, or raw uploaded files.

### 4.6 Shared Packages

| Package              | Responsibility                                                                                                                     | Status                                                                                                  |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| `packages/contracts` | OpenAPI 3.1 specs, JSON Schema models, event schemas, and generated types for TypeScript (and Pydantic mapping in Python).         | Implemented (Phase 1 public API; internal AI spec planned Phase 2)                                      |
| `packages/sdk`       | Typed fetch client, error normalization, pagination helpers, and SSE streaming helpers for public API consumers.                   | Implemented (Phase 1 fetch client + error normalization; S1 runs/documents/review clients + SSE helper) |
| `packages/ui`        | Design tokens, theme primitives, and accessible React DOM components shared by Web and Desktop webview. Mobile shares tokens only. | Implemented (Phase 1 tokens + initial primitives; S1 adds ChatMessage/CitationChip/ApprovalCard)        |

## 5. Communication Patterns

| Pattern     | Use for                                                                                                                                   | Not for                                                 |
| ----------- | ----------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------- |
| REST (JSON) | CRUD resources, search, retrieval queries, configuration, short commands                                                                  | Bidirectional live collaboration; token streaming       |
| SSE         | One-way server-to-client streams: agent token deltas, run status, citations, ingestion progress                                           | Binary uploads/downloads; bidirectional messaging       |
| WebSocket   | Reserved for genuinely bidirectional, low-latency features (e.g., future collaborative editing). **Not implemented; requires a new ADR.** | Normal REST calls or one-way streams where SSE suffices |

- Public clients talk only to `services/api`. Streaming events are emitted by `services/ai` over internal SSE and re-emitted by `services/api` using the same event envelope defined in [API_CONTRACT.md](API_CONTRACT.md).
- Detailed contract, error, auth, logging, and tracing conventions are in [API_CONTRACT.md](API_CONTRACT.md), [ADR-0003](adr/ADR-0003-service-communication-and-contracts.md), and [ADR-0005](adr/ADR-0005-cross-service-conventions.md).

## 6. Data Ownership and Storage

| Data                                    | Owner                          | Store                                       | Notes                                                                  | Status                                                      |
| --------------------------------------- | ------------------------------ | ------------------------------------------- | ---------------------------------------------------------------------- | ----------------------------------------------------------- |
| Users, sessions, workspaces             | `services/api`                 | PostgreSQL                                  | Canonical records managed via Prisma.                                  | Implemented (Phase 1)                                       |
| Documents and notes metadata            | `services/api`                 | PostgreSQL                                  | Content may be stored as structured JSON/Markdown with version fields. | Partial (Phase 1): notes implemented; documents schema only |
| Learning plans & schedules              | `services/api`                 | PostgreSQL                                  | Includes spaced-repetition state and review history.                   | Planned                                                     |
| AI run metadata                         | `services/api`                 | PostgreSQL                                  | Maps public run IDs to internal LangGraph execution.                   | Planned (contract frozen in S0)                             |
| Uploaded files / attachments (binaries) | `services/api`                 | MinIO locally / S3-compatible in production | Metadata rows in PostgreSQL; objects referenced by key.                | Planned                                                     |
| Cached sessions, rate limits, queues    | `services/api` / `services/ai` | Redis                                       | Namespaced keys; dev data is ephemeral.                                | Planned                                                     |
| Document chunks & embeddings            | `services/ai`                  | Qdrant (default) or pgvector                | Vector store choice is configurable via `RAG_VECTOR_STORE`.            | Planned                                                     |
| Agent checkpoints / transient state     | `services/ai`                  | Redis / PostgreSQL                          | Scoped by workspace and run ID; retention policy to be defined.        | Planned                                                     |

### File Storage Strategy

- Binary files (uploads, attachments, exported bundles) are stored as objects in S3-compatible storage, not in PostgreSQL or Qdrant.
- Local development uses MinIO from `infrastructure/docker/docker-compose.yml`; production is expected to use an S3-compatible service with the same `S3_*` configuration keys.
- `services/api` owns access control and issues presigned URLs or proxies downloads; `services/ai` reads document text supplied by `services/api`, not raw user files.
- Bucket initialization is **Planned** (not automated in Compose yet).

### Vector Store Strategy

- **Qdrant (default):** dedicated collection per embedding dimension/version; supports filtering by workspace and document ID.
- **pgvector (alternative):** keeps vectors in PostgreSQL for simpler single-database deployments; accepted as a fallback once retrieval benchmarks and migrations exist.

The final production default will be recorded as an ADR during Phase 2.

## 7. Planned Request Flows

### 7.1 Document Upload and Ingestion (Planned)

1. Client requests an upload (or submits text) through `services/api` (`/v1/...`).
2. `services/api` stores file metadata in PostgreSQL and binary content in S3-compatible storage (MinIO locally).
3. `services/api` extracts text for supported formats (PDF, DOCX, EPUB, Markdown, plain text), then calls `services/ai` (`/internal/v1/documents/index`) with the extracted `content`, source `format`, and an idempotency key. `services/ai` never reads MinIO/S3 directly.
4. `services/ai` chunks, embeds, and upserts vectors into Qdrant or pgvector.
5. Status is exposed on the document resource; failures are retryable.

### 7.2 Retrieval-Augmented Answer (Planned)

1. Client sends a question scoped to a workspace or document set to `services/api`.
2. `services/api` authorizes access and forwards the query to `services/ai`.
3. `services/ai` retrieves relevant chunks, assembles grounded context, and returns an answer with citations.
4. `services/api` streams events to the client and records run metadata.

### 7.3 Agent Run with Streaming (Planned)

1. Client creates an agent run through the public API.
2. `services/api` calls `services/ai` to start a LangGraph run and returns a public `runId`.
3. The client subscribes to an SSE endpoint exposed by `services/api`.
4. `services/ai` emits normalized events; `services/api` enforces authorization and forwards them.
5. Cancellation and failure states are persisted for auditability.

## 8. Security and Privacy Considerations

- **Least privilege:** the AI service is internal-only in production; public traffic terminates at `services/api`.
- **Service authentication:** internal calls require `INTERNAL_SERVICE_TOKEN` in development and a stronger mechanism (short-lived signed service tokens or mTLS) before production — **Planned** Phase 6.
- **Authorization:** every workspace-scoped query is checked in `services/api`; the AI service receives only the minimum document context required.
- **Secrets:** `.env` files are ignored; only `.env.example` is committed. Local infrastructure defaults are development-only.
- **Prompt injection & retrieval safety:** document content is treated as untrusted input; citations and tool permissions are validated in the AI service.
- **Data export/deletion:** workspace deletion must propagate to PostgreSQL, S3 objects, vector collections, and cached state (Phase 6 hardening).
- **Error/log hygiene:** see [ADR-0005](adr/ADR-0005-cross-service-conventions.md) for redaction and error envelope rules.

## 9. Deployment Topology

| Environment       | Intended Setup                                                                                        | Status                                                                 |
| ----------------- | ----------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| Local development | Host processes for apps/services + Docker Compose for PostgreSQL, Redis, Qdrant, MinIO.               | Verified locally (Phase 1): all containers healthy                     |
| CI                | Root pnpm checks: skeleton, boundaries, lint, format.                                                 | Jobs for SDK, Web build, and API tests added; first remote run pending |
| Production        | Containerized API/AI services, managed PostgreSQL/Redis/S3, dedicated Qdrant or managed vector store. | Planned                                                                |

## 10. Open Decisions

| Topic                            | Options                                                                                                    | Target Phase                    |
| -------------------------------- | ---------------------------------------------------------------------------------------------------------- | ------------------------------- |
| Task orchestration               | **Decided:** pnpm root scripts only; no Turborepo (ADR-0007)                                               | Decided (Phase 1)               |
| Authentication                   | **Decided:** email + password, opaque server-side sessions, cookie or bearer (ADR-0006)                    | Decided (Phase 1)               |
| Core API ownership               | **Proposed:** client/platform maintainer owns `services/api` (ADR-0008, pending cross-approval)            | S0                              |
| S0 public/internal contract      | **Frozen:** public `public.v1.yaml` (documents/runs/review) + `API_CONTRACT.md` §7–§8 (10 SSE event names) | S0 (pending ADR cross-approval) |
| Production vector store default  | Qdrant vs. pgvector                                                                                        | Phase 2                         |
| Sync protocol for Desktop/Mobile | CRDT vs. server-authoritative revisions                                                                    | Phase 5                         |
| WebSocket adoption               | Only if a concrete bidirectional feature (e.g., collaborative editing) is prioritized                      | Future (requires ADR)           |
| Production object storage        | Managed S3-compatible provider                                                                             | Phase 6                         |
