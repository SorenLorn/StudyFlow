# API Contract — NestJS API ↔ FastAPI AI Service

> **Status:** Updated for Phase 1. The public `/v1` endpoints (health, auth, workspaces, collections, notes) are specified in [`packages/contracts/openapi/public.v1.yaml`](../packages/contracts/openapi/public.v1.yaml) and implemented in `services/api`. The internal `/internal/v1` AI endpoints described below remain **Planned** (Phase 2) — `services/ai` does not exist yet. Related decisions: [ADR-0003](adr/ADR-0003-service-communication-and-contracts.md), [ADR-0005](adr/ADR-0005-cross-service-conventions.md), [ADR-0006](adr/ADR-0006-auth-and-session-strategy.md).

This document defines how `services/api` (NestJS) and `services/ai` (FastAPI + LangGraph) communicate, and how public clients consume the API. The public client API is owned by NestJS; clients never call the Python AI service directly.

## 1. Principles

1. **Single public gateway** — `/v1/*` on NestJS is the only public HTTP surface. The FastAPI service exposes only `/internal/v1/*`.
2. **Contract-first** — schemas live in `packages/contracts` as OpenAPI 3.1 plus JSON Schema models; generated types are consumed by TypeScript and Python.
3. **Versioned** — public API uses `/v1`; internal API uses `/internal/v1`. Breaking changes require a new version path.
4. **JSON by default** — UTF-8 JSON with camelCase field names for both public and internal APIs. Timestamps use RFC 3339 UTC strings.
5. **Transport by use case** — REST for request/response, SSE for one-way server streaming, WebSocket only for genuinely bidirectional features (see §2).
6. **Idempotency** — mutating internal calls accept an `Idempotency-Key` header and echo it in logs/response metadata.
7. **Traceability** — every internal request carries `X-Request-Id` and `X-Trace-Id`; NestJS generates them if absent.

## 2. Transport Selection

| Pattern                   | Use for                                                                                                                                   | Avoid for                                                  |
| ------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| REST (JSON)               | CRUD resources, search, retrieval queries, configuration, short commands                                                                  | Live bidirectional collaboration; token-by-token streaming |
| SSE (`text/event-stream`) | One-way server-to-client streaming: agent token deltas, run status, citations, ingestion progress                                         | Binary uploads/downloads; client-to-server streams         |
| WebSocket                 | Reserved for genuinely bidirectional, low-latency features (e.g., future collaborative editing). **Not implemented; requires a new ADR.** | Normal REST calls or one-way streams where SSE suffices    |

- SSE is the default streaming transport for agent runs. It is proxy-friendly, works over HTTP/1.1 and HTTP/2, and fits the one-way event model.
- WebSocket adoption requires a concrete feature need, reconnect/backpressure design, and an ADR.

## 3. Transport and Authentication

| Concern                 | Convention                                                                                                  |
| ----------------------- | ----------------------------------------------------------------------------------------------------------- |
| Transport               | HTTP/1.1 or HTTP/2 with JSON; SSE for streaming                                                             |
| Internal base URL (dev) | `http://localhost:8000` (`AI_SERVICE_URL`)                                                                  |
| Internal authentication | `Authorization: Bearer <INTERNAL_SERVICE_TOKEN>` (development); stronger service auth is Planned (Phase 6)  |
| Public authentication   | Owned by NestJS; mechanism (session cookie vs. token) is a Phase 1 decision                                 |
| Network exposure        | `services/ai` is internal-only in production (private network / service mesh)                               |
| Timeouts                | NestJS default: 5s connect, 30s response for non-streaming, 5m idle for SSE                                 |
| Retries                 | NestJS may retry idempotent GET/POST with backoff; streaming runs are not auto-retried after partial output |
| Compression             | gzip acceptable for non-streaming responses                                                                 |

## 4. Standard Headers

### Request headers (NestJS → FastAPI)

| Header            | Required               | Description                                                                       |
| ----------------- | ---------------------- | --------------------------------------------------------------------------------- |
| `Authorization`   | Yes                    | `Bearer <INTERNAL_SERVICE_TOKEN>`                                                 |
| `Content-Type`    | Yes (body)             | `application/json`; `multipart/form-data` for uploads if added later              |
| `X-Request-Id`    | Yes                    | UUID for request correlation                                                      |
| `X-Trace-Id`      | No                     | Distributed trace identifier, forwarded when present                              |
| `Idempotency-Key` | Mutating calls         | Stable key to avoid duplicate ingestion/indexing/run creation                     |
| `X-Workspace-Id`  | Workspace-scoped calls | Workspace identifier for scoping/logging (authorization still enforced by NestJS) |
| `X-User-Id`       | Optional               | Internal user reference for audit logs, never used as sole auth                   |

### Response headers (FastAPI → NestJS)

| Header                 | Description                     |
| ---------------------- | ------------------------------- |
| `X-Request-Id`         | Echo of the incoming request ID |
| `X-AI-Service-Version` | Service build or API version    |
| `Retry-After`          | Optional, on `429`/`503`        |

## 5. Response Envelope and Errors

### Success envelope (non-streaming)

```json
{
  "data": {},
  "meta": {
    "requestId": "9f1c2e5a-5f6e-4a8e-a9d0-6b1c9c83a111",
    "aiServiceVersion": "0.1.0"
  }
}
```

Phase 1 list endpoints use `limit`/`offset` pagination: `GET /v1/workspaces` and `GET /v1/workspaces/{workspaceId}/notes` return `data: { items, total, limit, offset }` (default `limit=50`, max `100`). `GET /v1/workspaces/{workspaceId}/members` and `GET .../collections` return plain arrays. Exact query parameters (`q`, `sort`, `collectionId`) are defined in [`packages/contracts/openapi/public.v1.yaml`](../packages/contracts/openapi/public.v1.yaml).

### Unified error envelope (both services)

```json
{
  "error": {
    "code": "RETRIEVAL_EMPTY",
    "message": "No relevant document chunks were found for this query.",
    "retryable": false,
    "details": {}
  },
  "meta": {
    "requestId": "9f1c2e5a-5f6e-4a8e-a9d0-6b1c9c83a111"
  }
}
```

Rules (see [ADR-0005](adr/ADR-0005-cross-service-conventions.md)):

- `code` is a stable SCREAMING_SNAKE_CASE identifier.
- `message` is safe to show to developers; public API messages must not leak secrets, internal URLs, or stack traces.
- `details` is optional structured context (e.g., field-level validation errors).
- NestJS maps internal FastAPI errors into the same envelope, preserving `code`, `retryable`, and relevant `details`.

### Canonical error codes

| HTTP | Code                     | Meaning                                                            |
| ---- | ------------------------ | ------------------------------------------------------------------ |
| 400  | `INVALID_ARGUMENT`       | Malformed or invalid request payload                               |
| 401  | `UNAUTHENTICATED`        | Missing/invalid authentication token                               |
| 403  | `FORBIDDEN`              | Action not permitted for scope                                     |
| 404  | `NOT_FOUND`              | Referenced resource does not exist                                 |
| 409  | `CONFLICT`               | Version or state conflict (e.g., document changed during indexing) |
| 422  | `VALIDATION_FAILED`      | Schema validation error                                            |
| 429  | `RATE_LIMITED`           | Provider or service quota reached                                  |
| 503  | `DEPENDENCY_UNAVAILABLE` | Vector DB, object storage, LLM provider, or Redis unavailable      |
| 500  | `INTERNAL_ERROR`         | Unexpected server error                                            |

### Phase 1 rate limiting

`POST /v1/auth/register` and `POST /v1/auth/login` apply a Redis fixed-window rate limit per IP and action (default 20 requests per 60 seconds; `AUTH_RATE_LIMIT_MAX`, `AUTH_RATE_LIMIT_WINDOW_SECONDS`). Blocked requests receive `429 RATE_LIMITED` with `Retry-After`. The limiter fails open if Redis is unavailable while `/v1/health/ready` reports `DEPENDENCY_UNAVAILABLE`.

## 6. Logging and Tracing Conventions

- Structured JSON logs in production; human-readable logs allowed in local development.
- Required fields where available: `timestamp` (RFC 3339 UTC), `level`, `service` (`api` or `ai`), `requestId`, `traceId`, `route`, `status`, `durationMs`.
- Never log secrets, tokens, full document contents, or raw prompts by default; log redacted metadata and hashes instead.
- NestJS generates `X-Request-Id` if the client did not supply one, forwards it to FastAPI, and FastAPI echoes it in response headers and error `meta`.
- OpenTelemetry instrumentation is **Planned** (Phase 6); until then `requestId` correlation and structured logs provide traceability.

## 7. Internal Endpoints (v0.2 Draft)

All endpoints below are **Planned**. Paths are illustrative drafts and will be finalized when `packages/contracts` is created.

### 7.1 Health

| Method | Path                        | Request | Response                                                                |
| ------ | --------------------------- | ------- | ----------------------------------------------------------------------- |
| `GET`  | `/internal/v1/health/live`  | —       | `{ "status": "ok" }`                                                    |
| `GET`  | `/internal/v1/health/ready` | —       | `{ "status": "ok", "dependencies": { "qdrant": "ok", "redis": "ok" } }` |

### 7.2 Documents and Ingestion

| Method   | Path                                               | Purpose                                   |
| -------- | -------------------------------------------------- | ----------------------------------------- |
| `POST`   | `/internal/v1/documents/index`                     | Index or re-index a document (idempotent) |
| `DELETE` | `/internal/v1/documents/{documentId}/index`        | Remove all chunks/vectors for a document  |
| `GET`    | `/internal/v1/documents/{documentId}/index/status` | Query indexing state                      |

Draft index request:

```json
{
  "documentId": "doc_01HZY...",
  "workspaceId": "ws_01HZX...",
  "version": 3,
  "title": "Cell Biology — Chapter 4",
  "format": "markdown",
  "content": "# ...",
  "metadata": {
    "collectionId": "col_01HZW...",
    "source": "upload"
  }
}
```

Draft index response:

```json
{
  "data": {
    "documentId": "doc_01HZY...",
    "version": 3,
    "status": "indexed",
    "chunkCount": 42,
    "embeddingModel": "placeholder-model",
    "collection": "studyflow_chunks"
  },
  "meta": {
    "requestId": "..."
  }
}
```

### 7.3 Retrieval

| Method | Path                        | Purpose                            |
| ------ | --------------------------- | ---------------------------------- |
| `POST` | `/internal/v1/rag/retrieve` | Retrieve scored chunks for a query |

Draft request:

```json
{
  "workspaceId": "ws_01HZX...",
  "query": "How does ATP synthase rotate?",
  "topK": 8,
  "filters": {
    "documentIds": ["doc_01HZY..."],
    "collectionIds": []
  }
}
```

Draft response:

```json
{
  "data": {
    "chunks": [
      {
        "chunkId": "chk_01HZZ...",
        "documentId": "doc_01HZY...",
        "documentTitle": "Cell Biology — Chapter 4",
        "text": "...",
        "score": 0.83,
        "ordinal": 12,
        "metadata": {
          "page": null,
          "heading": "4.2 Oxidative Phosphorylation"
        }
      }
    ]
  },
  "meta": {
    "requestId": "..."
  }
}
```

### 7.4 Agent Runs and Streaming

| Method | Path                                      | Purpose                      |
| ------ | ----------------------------------------- | ---------------------------- |
| `POST` | `/internal/v1/agents/runs`                | Start a LangGraph run        |
| `GET`  | `/internal/v1/agents/runs/{runId}/stream` | Stream run events via SSE    |
| `POST` | `/internal/v1/agents/runs/{runId}/cancel` | Request cancellation         |
| `GET`  | `/internal/v1/agents/runs/{runId}`        | Get final status and summary |

Draft start-run request:

```json
{
  "runId": "run_01J0...",
  "workspaceId": "ws_01HZX...",
  "agent": "tutor",
  "input": {
    "message": "Quiz me on cellular respiration.",
    "documentIds": ["doc_01HZY..."]
  },
  "options": {
    "model": null,
    "locale": "en",
    "maxSteps": 8
  }
}
```

`runId` is generated by NestJS and passed in so both services can correlate records without a round trip.

## 8. SSE Event Contract

The event stream uses standard SSE frames with a JSON `data` payload. Event names are:

| Event name                  | When                                  | Key fields                                           |
| --------------------------- | ------------------------------------- | ---------------------------------------------------- |
| `run.started`               | Run accepted                          | `runId`, `agent`, `startedAt`                        |
| `message.delta`             | Incremental assistant text            | `runId`, `textDelta`                                 |
| `tool.call` / `tool.result` | Agent tool activity (Planned details) | `runId`, `tool`, `status`                            |
| `citation`                  | Retrieval citation emitted            | `runId`, `documentId`, `chunkId`, `title`, `ordinal` |
| `run.completed`             | Successful end                        | `runId`, `status`, `usage`, `finishedAt`             |
| `run.failed`                | Terminal failure                      | `runId`, `error`                                     |
| `run.cancelled`             | Cancelled by user                     | `runId`, `finishedAt`                                |

Example frames:

```text
event: run.started
data: {"runId":"run_01J0...","agent":"tutor","startedAt":"2026-12-29T00:00:00Z"}

event: message.delta
data: {"runId":"run_01J0...","textDelta":"Cellular respiration has three main stages:"}

event: run.completed
data: {"runId":"run_01J0...","status":"succeeded","finishedAt":"2026-12-29T00:00:04Z"}
```

Rules:

- Every stream ends with exactly one terminal event (`run.completed`, `run.failed`, or `run.cancelled`).
- Clients must deduplicate by `runId` and treat unknown event names as forward-compatible no-ops.
- SSE keep-alive comments (`: ping`) may be sent every 15 seconds.
- NestJS re-emits events to the public client under `/v1/...` preserving event names and payloads, adding public authorization and redaction if needed.

## 9. Object Storage (Public API — Planned)

Binary files are stored in S3-compatible storage (MinIO locally), not in PostgreSQL or Qdrant. The concrete public endpoints are **Planned** for Phase 2; the intended flow is:

1. Client requests an upload slot from `services/api` (returns a presigned PUT URL and object key, or accepts a direct upload depending on final design).
2. Client uploads the object directly to S3-compatible storage.
3. Client notifies `services/api` to finalize metadata in PostgreSQL and trigger extraction/indexing.
4. Downloads use short-lived presigned GET URLs or an authenticated proxy; authorization is always enforced by `services/api`.

## 10. OpenAPI and TypeScript Type Generation (Implemented for public API in Phase 1)

- Canonical specs live in `packages/contracts/openapi/*.yaml`. The public API spec is `packages/contracts/openapi/public.v1.yaml` (implemented in Phase 1); the internal AI API spec is Planned (Phase 2).
- TypeScript types are generated from the OpenAPI specs using `openapi-typescript` into `packages/contracts/src/generated/`. Generated files are build artifacts and must not be hand-edited.
- `packages/sdk` imports generated types and exposes a typed fetch client plus SSE streaming helpers.
- Python models in `services/ai` mirror the same schemas with Pydantic; contract tests validate request/response fixtures in both services.
- Schema governance: any contract change updates this document, the schema files, and tests in both services. Automated compatibility checks in CI are **Planned**.

## 11. Idempotency and Concurrency

- `POST /internal/v1/documents/index` and `POST /internal/v1/agents/runs` require `Idempotency-Key`; repeating the same key returns the original result or current run handle.
- Document indexing is version-aware: a request for an older `version` than the already indexed version returns `409 CONFLICT`.
- Deleting a document index while an indexing job is in flight should result in eventual removal; implementation details are Planned.
