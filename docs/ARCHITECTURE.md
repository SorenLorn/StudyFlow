# StudyFlow Architecture

> **Status:** Draft v0.1 (Phase 0). This document describes the target architecture. No application services are implemented yet; every module referenced below is **Planned** unless stated otherwise.

## 1. Architectural Goals

StudyFlow is designed as an independent, AI-native learning workspace with the following goals:

1. **Clear service boundaries** — keep business logic in the NestJS API and AI orchestration in the Python FastAPI service.
2. **Shared contracts** — TypeScript and Python communicate through versioned schemas rather than ad-hoc payloads.
3. **Cross-platform consistency** — Web, Desktop, and Mobile consume the same public API and SDK.
4. **Knowledge ownership** — user notes, documents, and learning progress are first-class, portable data.
5. **Grounded AI** — retrieval results carry document references so answers can be cited and verified.
6. **Incremental delivery** — start with infrastructure and contracts, then add vertical slices one phase at a time.
7. **Local-first readiness** — Desktop and Mobile are expected to tolerate intermittent connectivity and sync later.

## 2. System Context

```mermaid
flowchart LR
    User["Learner"]

    subgraph Clients["Client Applications (Planned)"]
        Web["Web App<br/>Next.js"]
        Desktop["Desktop App<br/>Tauri 2 + Rust"]
        Mobile["Mobile App<br/>React Native + Expo"]
    end

    subgraph Backend["Backend Services (Planned)"]
        API["Core API<br/>NestJS"]
        AI["AI Service<br/>FastAPI + LangGraph"]
    end

    subgraph Storage["Data Stores"]
        PG[("PostgreSQL<br/>+ pgvector option")]
        Redis[("Redis")]
        Qdrant[("Qdrant")]
    end

    User --> Web
    User --> Desktop
    User --> Mobile

    Web -->|"HTTPS / JSON / SSE"| API
    Desktop -->|"HTTPS / JSON / SSE"| API
    Mobile -->|"HTTPS / JSON / SSE"| API

    API -->|"Internal HTTP / SSE"| AI
    API --> PG
    API --> Redis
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
  api/        NestJS system of record and public API
  ai/         FastAPI + LangGraph AI orchestration and RAG
packages/
  contracts/  OpenAPI, JSON Schema, and generated shared types
  sdk/        TypeScript client for the public API
  ui/         Shared design tokens and UI primitives
infrastructure/
  docker/     Local infrastructure Compose stack
```

### Dependency Direction

- `apps/*` may depend on `packages/sdk` and `packages/ui`. Clients **must not** call `services/ai` directly.
- `packages/sdk` may depend on `packages/contracts`.
- `packages/contracts` has no dependency on runtime application code.
- `services/api` owns the public HTTP surface and calls `services/ai` over an internal versioned API.
- `services/ai` never reads or writes core user tables directly; it receives inputs from `services/api` and writes only to AI-owned storage keys/collections.
- `apps/desktop` may eventually host local Rust modules for file access, offline cache, and secure storage; those modules remain behind a Tauri command boundary.

### Boundary Enforcement (Planned)

Phase 1 will introduce workspace manifests and lint rules to enforce these rules automatically. Until then, they are reviewed manually.

## 4. Service Boundaries

### 4.1 Web Client — `apps/web`

**Status:** Planned

- Next.js (App Router) + TypeScript.
- Renders the learning workspace, knowledge editor, study dashboards, and AI chat surfaces.
- Talks to the NestJS public API; uses cookies/tokens according to the auth design once finalized.
- Shares UI primitives with Desktop via `packages/ui` where practical.

### 4.2 Desktop Client — `apps/desktop`

**Status:** Planned

- Tauri 2 shell with a Rust core.
- Responsibilities: native windowing, local file import/export, secure credential storage, local cache/offline database, and background sync.
- The Rust layer exposes a narrow command surface to the frontend; privileged operations are validated in Rust.
- Native build toolchains are **not** containerized; see [DEVELOPMENT.md](DEVELOPMENT.md).

### 4.3 Mobile Client — `apps/mobile`

**Status:** Planned

- React Native + Expo.
- Responsibilities: learning workflows on the go, review sessions, quick capture, and notification reminders.
- Designed around the public API and a future offline sync protocol.

### 4.4 Core API — `services/api`

**Status:** Planned

- NestJS + PostgreSQL + Prisma.
- **System of record** for users, workspaces, collections, documents, notes, learning plans, review schedules, and AI run metadata.
- Owns public authentication and authorization.
- Exposes `/v1` public REST endpoints and streaming endpoints for long-running AI interactions.
- Orchestrates calls to `services/ai` with internal authentication, request tracing, and idempotency.
- Owns database migrations through Prisma once schema work begins.

### 4.5 AI Service — `services/ai`

**Status:** Planned

- Python + FastAPI + LangGraph.
- Responsibilities:
  - document chunking and embedding pipeline;
  - retrieval orchestration across Qdrant or pgvector;
  - LangGraph agent graphs for tutoring, planning, quiz generation, and review;
  - citation assembly and prompt/response metadata.
- Stateless HTTP service that can scale horizontally; durable run state is stored in Redis/PostgreSQL using keys scoped by `services/api`.
- Does not store user credentials or independent account data.

### 4.6 Shared Packages

| Package | Responsibility | Status |
| --- | --- | --- |
| `packages/contracts` | OpenAPI 3.1 specs, JSON Schema models, event schemas, and generated types for TypeScript and Python. | Planned |
| `packages/sdk` | Typed fetch client, error normalization, pagination helpers, and streaming helpers for public API consumers. | Planned |
| `packages/ui` | Design tokens, theme primitives, and accessible React components shared by Web (and Desktop webview). Mobile primitives may share tokens only. | Planned |

## 5. Data Ownership and Storage

| Data | Owner | Store | Notes | Status |
| --- | --- | --- | --- | --- |
| Users, sessions, workspaces | `services/api` | PostgreSQL | Canonical records managed via Prisma. | Planned |
| Documents and notes metadata | `services/api` | PostgreSQL | Content may be stored as structured JSON/Markdown with version fields. | Planned |
| Learning plans & schedules | `services/api` | PostgreSQL | Includes spaced-repetition state and review history. | Planned |
| AI run metadata | `services/api` | PostgreSQL | Maps public run IDs to internal LangGraph execution. | Planned |
| Cached sessions, rate limits, queues | `services/api` / `services/ai` | Redis | Namespaced keys; dev data is ephemeral. | Planned |
| Document chunks & embeddings | `services/ai` | Qdrant (default) or pgvector | Vector store choice is configurable via `RAG_VECTOR_STORE`. | Planned |
| Agent checkpoints / transient state | `services/ai` | Redis / PostgreSQL | Scoped by workspace and run ID; retention policy to be defined. | Planned |

### Vector Store Strategy

- **Qdrant (default):** dedicated collection per embedding dimension/version; supports filtering by workspace and document ID.
- **pgvector (alternative):** keeps vectors in PostgreSQL for simpler single-database deployments; accepted as a fallback once retrieval benchmarks and migrations exist.

The final selection will be recorded as an ADR during Phase 2.

## 6. Planned Request Flows

### 6.1 Document Ingestion (Planned)

1. Client uploads or submits content to `services/api` (`/v1/...`).
2. `services/api` persists document metadata and content in PostgreSQL.
3. `services/api` calls `services/ai` (`/internal/v1/rag/documents`) with an idempotency key.
4. `services/ai` chunks, embeds, and upserts vectors into Qdrant or pgvector.
5. Status is exposed on the document resource; failures are retryable.

### 6.2 Retrieval-Augmented Answer (Planned)

1. Client sends a question scoped to a workspace or document set to `services/api`.
2. `services/api` authorizes access and forwards the query to `services/ai`.
3. `services/ai` retrieves relevant chunks, assembles grounded context, and returns an answer with citations.
4. `services/api` streams events to the client and records run metadata.

### 6.3 Agent Run with Streaming (Planned)

1. Client creates an agent run through the public API.
2. `services/api` calls `services/ai` to start a LangGraph run and returns a public `runId`.
3. The client subscribes to a streaming endpoint (SSE) exposed by `services/api`.
4. `services/ai` emits normalized events; `services/api` enforces authorization and forwards them.
5. Cancellation and failure states are persisted for auditability.

## 7. Security and Privacy Considerations

- **Least privilege:** the AI service is internal-only in production; public traffic terminates at `services/api`.
- **Service authentication:** internal calls require `INTERNAL_SERVICE_TOKEN` in development and a stronger mechanism (mTLS / signed service tokens) before production.
- **Authorization:** every workspace-scoped query is checked in `services/api`; the AI service receives only the minimum document context required.
- **Secrets:** `.env` files are ignored; only `.env.example` is committed.
- **Prompt injection & retrieval safety:** document content is treated as untrusted input; citations and tool permissions are validated in the AI service.
- **Data export/deletion:** workspace deletion must propagate to vector collections and cached state (Phase 6 hardening).

## 8. Deployment Topology

| Environment | Intended Setup | Status |
| --- | --- | --- |
| Local development | Host processes for apps/services + Docker Compose for PostgreSQL, Redis, Qdrant. | Compose prepared; app processes Planned |
| CI | Baseline repository check only; unit/integration pipelines added as code lands. | Baseline added |
| Production | Containerized API/AI services, managed PostgreSQL/Redis, dedicated Qdrant or managed vector store. | Planned |

## 9. Open Decisions

| Topic | Options | Target Phase |
| --- | --- | --- |
| Workspace/package manager | pnpm workspaces vs. Turborepo | Phase 1 |
| Authentication | Email magic link, OAuth, or local-first identity | Phase 1 |
| Vector store default in production | Qdrant vs. pgvector | Phase 2 |
| Sync protocol for Desktop/Mobile | CRDT vs. server-authoritative revisions | Phase 5 |
| Streaming transport | SSE vs. WebSocket | Phase 3 |
