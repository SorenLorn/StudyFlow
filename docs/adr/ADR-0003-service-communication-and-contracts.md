# ADR-0003: Service Communication and API Contracts

- **Status:** Accepted
- **Date:** 2026-12-29
- **Deciders:** StudyFlow maintainers (Phase 0.2)

## Context

StudyFlow has a public-facing NestJS API (`services/api`), an internal FastAPI + LangGraph AI service (`services/ai`), and multiple clients (Web, Desktop, Mobile) that share contracts and an SDK. We need to standardize transport choices, schema ownership, and TypeScript type generation before Phase 1 implementation begins.

## Decision

### 1. Public and internal API ownership

- `services/api` (NestJS) owns the **public** `/v1` HTTP API and is the only service exposed to clients.
- `services/ai` (FastAPI) exposes `/internal/v1` only; it is internal-network-only and authenticated with `INTERNAL_SERVICE_TOKEN` in development (stronger service auth is Planned for production).
- Clients never call `services/ai` directly.
- `services/ai` never directly reads or writes core user tables; it receives minimum required inputs from `services/api` and owns only AI-scoped data (vector collections, run checkpoints/cache keys).

### 2. Transport applicability

| Pattern                  | Use for                                                                                                                    | Avoid for                                                                 |
| ------------------------ | -------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| REST (JSON)              | CRUD resources, search, retrieval queries, configuration, short-lived commands                                             | High-frequency bidirectional UI collaboration; long-running token streams |
| SSE (Server-Sent Events) | One-way server-to-client streaming: agent run tokens (`message.delta`), status events, citations, ingestion progress       | Bidirectional channels; binary streams                                    |
| WebSocket                | Reserved for genuinely bidirectional, low-latency features (e.g., future collaborative editing or live multi-user session) | Normal REST calls, one-way streams where SSE is sufficient                |

- Public streaming endpoints are exposed by `services/api` and proxied from `services/ai` SSE streams with the same event envelope (see [docs/API_CONTRACT.md](../API_CONTRACT.md)).
- WebSocket is **not implemented** and requires a new ADR before adoption.

### 3. Contract-first with OpenAPI

- Canonical schemas live in `packages/contracts` as OpenAPI 3.1 documents and JSON Schema models.
- **TypeScript type generation (Planned Phase 1):** use `openapi-typescript` to generate types from `packages/contracts/openapi/*.yaml` into `packages/contracts/src/generated/`. Generated files are build artifacts and must not be hand-edited.
- **Python model mapping (Planned Phase 2):** FastAPI Pydantic models mirror the same JSON Schema/OpenAPI definitions; contract tests in both services validate request/response shapes against fixtures in `packages/contracts`.
- `packages/sdk` wraps the generated TypeScript types with a typed HTTP client and streaming helpers.
- Breaking changes require a new API version path; additive changes within `/v1` are allowed.

### 4. Shared UI scope limits

- `packages/ui` is for React DOM-based clients (Web and Desktop webview). React Native does not consume DOM components; Mobile may only share design tokens and contract types.
- `packages/contracts` and `packages/sdk` are platform-agnostic TypeScript and can be used by all TypeScript clients.

### 5. Error, auth, logging, tracing conventions

Captured in [ADR-0005](ADR-0005-cross-service-conventions.md) and `docs/API_CONTRACT.md`.

## Consequences

- Single OpenAPI source reduces client/server drift.
- Generating types requires Node tooling only; Python consumes schemas via generated Pydantic or contract tests.
- SSE keeps streaming simple and proxy-friendly; WebSocket deferred until a concrete bidirectional need arises.
- Contract compatibility checks are not yet implemented; planned in Phase 1/2 CI.

## Alternatives Considered

- **tRPC end to end:** great for a single TypeScript stack, but excludes Python and non-TypeScript clients; not suitable.
- **GraphQL:** adds schema/federation complexity without a current need; REST + OpenAPI is sufficient.
- **WebSocket for all streaming:** more infrastructure and reconnect complexity than SSE for token streaming.
- **Generating Python clients from OpenAPI now:** unnecessary in Phase 0.2; FastAPI + contract tests suffice initially.
