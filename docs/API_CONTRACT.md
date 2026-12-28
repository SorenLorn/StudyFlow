# API Contract — NestJS API ↔ FastAPI AI Service

> **Status:** Draft v0.1 (Phase 0). These conventions are documented ahead of implementation; neither service exists yet. Both services are **Planned** for Phase 1/Phase 2.

This document defines how `services/api` (NestJS) and `services/ai` (FastAPI + LangGraph) communicate. The public client API is owned by NestJS; clients never call the Python AI service directly.

## 1. Principles

1. **Single public gateway** — `/v1/*` on NestJS is the only public HTTP surface. The FastAPI service exposes only `/internal/v1/*`.
2. **Contract-first** — schemas live in `packages/contracts` as OpenAPI 3.1 plus JSON Schema models; generated types are consumed by TypeScript and Python.
3. **Versioned** — public API uses `/v1`; internal API uses `/internal/v1`. Breaking changes require a new version path.
4. **JSON by default** — UTF-8 JSON with camelCase field names for public API and camelCase for internal API as well, to minimize translation layers. Timestamps use RFC 3339 UTC strings.
5. **Streaming** — server-sent events (SSE) with a typed event envelope for long-running AI operations.
6. **Idempotency** — mutating internal calls accept an `Idempotency-Key` header and echo it in logs/response metadata.
7. **Traceability** — every internal request carries `X-Request-Id` and `X-Trace-Id`; NestJS generates them if absent.

## 2. Transport and Authentication

| Concern | Convention |
| --- | --- |
| Transport | HTTP/1.1 or HTTP/2 with JSON; SSE for streaming |
| Base URL (dev) | `http://localhost:8000` (`AI_SERVICE_URL`) |
| Authentication | `Authorization: Bearer <INTERNAL_SERVICE_TOKEN>` |
| Network exposure | Internal-only in production (private network / service mesh) |
| Timeouts | NestJS default: 5s connect, 30s response for non-streaming, 5m idle for SSE |
| Retries | NestJS may retry idempotent GET/POST with backoff; streaming runs are not auto-retried after partial output |
| Compression | gzip acceptable for non-streaming responses |

> Production should replace a static shared token with short-lived signed service tokens or mTLS. That upgrade is **Planned** (Phase 6).

## 3. Standard Headers

### Request headers (NestJS → FastAPI)

| Header | Required | Description |
| --- | --- | --- |
| `Authorization` | Yes | `Bearer <INTERNAL_SERVICE_TOKEN>` |
| `Content-Type` | Yes (body) | `application/json`; `multipart/form-data` for uploads if added later |
| `X-Request-Id` | Yes | UUID for request correlation |
| `X-Trace-Id` | No | Distributed trace identifier |
| `Idempotency-Key` | Mutating calls | Stable key to avoid duplicate ingestion/indexing |
| `X-Workspace-Id` | Workspace-scoped calls | Workspace identifier for scoping/logging (authorization still enforced by NestJS) |
| `X-User-Id` | Optional | Internal user reference for audit logs, never used as sole auth |

### Response headers (FastAPI → NestJS)

| Header | Description |
| --- | --- |
| `X-Request-Id` | Echo of the incoming request ID |
| `X-AI-Service-Version` | Service build or API version |
| `Retry-After` | Optional, on `429`/`503` |

## 4. Response Envelope and Errors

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

### Error envelope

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

### Canonical error codes

| HTTP | Code | Meaning |
| --- | --- | --- |
| 400 | `INVALID_ARGUMENT` | Malformed or invalid request payload |
| 401 | `UNAUTHENTICATED` | Missing/invalid internal service token |
| 403 | `FORBIDDEN` | Action not permitted for scope |
| 404 | `NOT_FOUND` | Referenced resource does not exist |
| 409 | `CONFLICT` | Version or state conflict (e.g., document changed during indexing) |
| 422 | `VALIDATION_FAILED` | Schema validation error |
| 429 | `RATE_LIMITED` | Provider or service quota reached |
| 503 | `DEPENDENCY_UNAVAILABLE` | Vector DB, LLM provider, or Redis unavailable |
| 500 | `INTERNAL_ERROR` | Unexpected server error |

NestJS translates internal errors into its own public error format while preserving `code`, `retryable`, and relevant `details`.

## 5. Internal Endpoints (v0.1 Draft)

All endpoints below are **Planned**. Paths are illustrative drafts and will be finalized when `packages/contracts` is created.

### 5.1 Health

| Method | Path | Request | Response |
| --- | --- | --- | --- |
| `GET` | `/internal/v1/health/live` | — | `{ "status": "ok" }` |
| `GET` | `/internal/v1/health/ready` | — | `{ "status": "ok", "dependencies": { "qdrant": "ok", "redis": "ok" } }` |

### 5.2 Documents and Ingestion

| Method | Path | Purpose |
| --- | --- | --- |
| `POST` | `/internal/v1/documents/index` | Index or re-index a document (idempotent) |
| `DELETE` | `/internal/v1/documents/{documentId}/index` | Remove all chunks/vectors for a document |
| `GET` | `/internal/v1/documents/{documentId}/index/status` | Query indexing state |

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

### 5.3 Retrieval

| Method | Path | Purpose |
| --- | --- | --- |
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

### 5.4 Agent Runs and Streaming

| Method | Path | Purpose |
| --- | --- | --- |
| `POST` | `/internal/v1/agents/runs` | Start a LangGraph run |
| `GET` | `/internal/v1/agents/runs/{runId}/stream` | Stream run events via SSE |
| `POST` | `/internal/v1/agents/runs/{runId}/cancel` | Request cancellation |
| `GET` | `/internal/v1/agents/runs/{runId}` | Get final status and summary |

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

## 6. SSE Event Contract

Event stream uses standard SSE frames with a JSON `data` payload. Event names are:

| Event name | When | Key fields |
| --- | --- | --- |
| `run.started` | Run accepted | `runId`, `agent`, `startedAt` |
| `message.delta` | Incremental assistant text | `runId`, `textDelta` |
| `tool.call` / `tool.result` | Agent tool activity (Planned details) | `runId`, `tool`, `status` |
| `citation` | Retrieval citation emitted | `runId`, `documentId`, `chunkId`, `title`, `ordinal` |
| `run.completed` | Successful end | `runId`, `status`, `usage`, `finishedAt` |
| `run.failed` | Terminal failure | `runId`, `error` |
| `run.cancelled` | Cancelled by user | `runId`, `finishedAt` |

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

## 7. Idempotency and Concurrency

- `POST /internal/v1/documents/index` and `POST /internal/v1/agents/runs` require `Idempotency-Key`; repeating the same key returns the original result or current run handle.
- Document indexing is version-aware: a request for an older `version` than the already indexed version returns `409 CONFLICT`.
- Deleting a document index while an indexing job is in flight should result in eventual removal; implementation details are Planned.

## 8. Schema Governance

- Canonical schemas live in `packages/contracts` (`openapi/*.yaml`, `schemas/*.json`) once Phase 1 starts.
- Generated TypeScript types and Python models are build artifacts; do not hand-edit generated files.
- Any contract change requires updating this document, the schema files, and tests in both services.
- Contract compatibility check in CI is **Planned** (Phase 1/2).
