# API Contract — NestJS API ↔ FastAPI AI Service

> **Status:** Updated for S0 (contract freeze). The public `/v1` contract in [`packages/contracts/openapi/public.v1.yaml`](../packages/contracts/openapi/public.v1.yaml) covers the Phase 1 endpoints implemented in `services/api` (health, auth, workspaces, collections, notes) plus the **contract-frozen, Planned** endpoints for documents, agent runs (SSE + approvals), and review. §7 (`/internal/v1` paths) and §8 (SSE event contract) are frozen by S0; `services/ai` does not exist yet and remains **Planned** (Phase 2). Related decisions: [ADR-0003](adr/ADR-0003-service-communication-and-contracts.md), [ADR-0005](adr/ADR-0005-cross-service-conventions.md), [ADR-0006](adr/ADR-0006-auth-and-session-strategy.md), [ADR-0008](adr/ADR-0008-core-api-ownership-and-contract-freeze.md).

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

| Concern                 | Convention                                                                                                                 |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| Transport               | HTTP/1.1 or HTTP/2 with JSON; SSE for streaming                                                                            |
| Internal base URL (dev) | `http://localhost:8000` (`AI_SERVICE_URL`)                                                                                 |
| Internal authentication | `Authorization: Bearer <INTERNAL_SERVICE_TOKEN>` (development); stronger service auth is Planned (Phase 6)                 |
| Public authentication   | Decided (ADR-0006): email + password with opaque sessions, sent as an `HttpOnly` session cookie or `Authorization: Bearer` |
| Network exposure        | `services/ai` is internal-only in production (private network / service mesh)                                              |
| Timeouts                | NestJS default: 5s connect, 30s response for non-streaming, 5m idle for SSE                                                |
| Retries                 | NestJS may retry idempotent GET/POST with backoff; streaming runs are not auto-retried after partial output                |
| Compression             | gzip acceptable for non-streaming responses                                                                                |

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

## 6. Logging and Tracing Conventions

- Structured JSON logs in production; human-readable logs allowed in local development.
- Required fields where available: `timestamp` (RFC 3339 UTC), `level`, `service` (`api` or `ai`), `requestId`, `traceId`, `route`, `status`, `durationMs`.
- Never log secrets, tokens, full document contents, or raw prompts by default; log redacted metadata and hashes instead.
- NestJS generates `X-Request-Id` if the client did not supply one, forwards it to FastAPI, and FastAPI echoes it in response headers and error `meta`.
- OpenTelemetry instrumentation is **Planned** (Phase 6); until then `requestId` correlation and structured logs provide traceability.

## 7. Internal Endpoints (`/internal/v1`)

> **Status:** Frozen by S0 contract freeze. Every endpoint below is **Planned** (Phase 2+) — `services/ai` does not exist yet.

Conventions for every `/internal/v1` call (see §4):

- `Authorization: Bearer <INTERNAL_SERVICE_TOKEN>` and `X-Request-Id` are required; `X-Trace-Id` is forwarded when present.
- `X-Workspace-Id` carries the workspace id on workspace-scoped calls; `X-User-Id` is optional audit context and is never the sole authorization.
- Mutating calls carry `Idempotency-Key` (see §11).
- Non-streaming responses use the same `data` + `meta` / `error` + `meta` envelopes as the public API (§5).
- IDs are prefixed ULIDs: `run_…`, `apr_…` (approval), `call_…` (tool call), `doc_…`, `chk_…` (chunk), `card_…`, `ws_…`.
- Timestamps are RFC 3339 UTC strings (`format: date-time`).

### 7.1 Health

| Method | Path                        | Request | Response (`data`)                                                       |
| ------ | --------------------------- | ------- | ----------------------------------------------------------------------- |
| `GET`  | `/internal/v1/health/live`  | —       | `{ "status": "ok" }`                                                    |
| `GET`  | `/internal/v1/health/ready` | —       | `{ "status": "ok", "dependencies": { "qdrant": "ok", "redis": "ok" } }` |

### 7.2 Documents and Ingestion

| Method   | Path                                               | Purpose                                   |
| -------- | -------------------------------------------------- | ----------------------------------------- |
| `POST`   | `/internal/v1/documents/index`                     | Index or re-index a document (idempotent) |
| `DELETE` | `/internal/v1/documents/{documentId}/index`        | Remove all chunks/vectors for a document  |
| `GET`    | `/internal/v1/documents/{documentId}/index/status` | Query indexing state                      |

`POST /internal/v1/documents/index` requires `Idempotency-Key` and `X-Workspace-Id: <workspaceId>`.

Index request (`IndexDocumentRequest`):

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

- `version` is the document `version` from `services/api` (public `Document.version`).
- `format` is one of `markdown`, `plain_text`, `pdf`, `docx`, `epub`.
- `services/api` owns text extraction for uploaded files (PDF, DOCX, EPUB, Markdown, plain text) and sends the extracted text in `content`; `format` identifies the original source format. `services/ai` never reads S3/MinIO directly and never writes core user tables.
- `metadata.collectionId` is optional (`string | null`); `metadata.source` is a free-form origin tag such as `upload`.
- Text extraction ownership is fixed: adding AI-side file parsing would require a new contract change (for example a parse endpoint or temporary object reference) and cross-approval.

Index response (`200`):

```json
{
  "data": {
    "documentId": "doc_01HZY...",
    "version": 3,
    "status": "INDEXED",
    "chunkCount": 42,
    "embeddingModel": "placeholder-model",
    "collection": "studyflow_chunks"
  },
  "meta": {
    "requestId": "..."
  }
}
```

- `status` uses the public `DocumentStatus` values; a successful index call returns `INDEXED`.
- A request for an older `version` than the already indexed version is rejected with `409 CONFLICT`.
- Repeating the same `(documentId, version, Idempotency-Key)` returns the original result and creates no duplicate chunks or vectors.

Index delete response (`200`): `{ "data": { "documentId": "doc_01HZY...", "deletedChunkCount": 42 }, "meta": { ... } }`. The call is idempotent — an unknown or already-deleted document returns `deletedChunkCount: 0`.

Index status response (`200`): `{ "data": { "documentId": "doc_01HZY...", "indexedVersion": 3, "status": "INDEXED", "chunkCount": 42, "embeddingModel": "placeholder-model", "updatedAt": "2026-12-29T00:00:00Z" }, "meta": { ... } }`. `status` is one of `INDEXED`, `FAILED`, or `NOT_INDEXED`; `indexedVersion` is `null` when `NOT_INDEXED`.

### 7.3 Retrieval

| Method | Path                        | Purpose                            |
| ------ | --------------------------- | ---------------------------------- |
| `POST` | `/internal/v1/rag/retrieve` | Retrieve scored chunks for a query |

Request:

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

Response (`200`):

```json
{
  "data": {
    "chunks": [
      {
        "chunkId": "chk_01HZZ...",
        "documentId": "doc_01HZY...",
        "title": "Cell Biology — Chapter 4",
        "text": "...",
        "score": 0.83,
        "ordinal": 12,
        "page": null,
        "heading": "4.2 Oxidative Phosphorylation"
      }
    ]
  },
  "meta": {
    "requestId": "..."
  }
}
```

S0 alignment: chunk field names match the public `Citation` schema (`documentTitle` → `title`; `metadata.page` / `metadata.heading` → `page` / `heading`). When the agent emits a `citation` event it copies `documentId`, `chunkId`, `title`, `ordinal`, `page` and adds `runId`.

### 7.4 Agent Runs and Streaming

| Method | Path                                         | Purpose                                             |
| ------ | -------------------------------------------- | --------------------------------------------------- |
| `POST` | `/internal/v1/agents/runs`                   | Start a LangGraph run (requires `Idempotency-Key`)  |
| `GET`  | `/internal/v1/agents/runs/{runId}/stream`    | Stream run events via SSE                           |
| `POST` | `/internal/v1/agents/runs/{runId}/approvals` | Resolve a pending tool approval and resume the run  |
| `POST` | `/internal/v1/agents/runs/{runId}/cancel`    | Request cancellation                                |
| `GET`  | `/internal/v1/agents/runs/{runId}`           | Get run status, final summary, and pending approval |

Start-run request (`POST /internal/v1/agents/runs`; requires `Idempotency-Key` and `X-Workspace-Id`):

```json
{
  "runId": "run_01J0...",
  "workspaceId": "ws_01HZX...",
  "agent": "tutor",
  "input": "Quiz me on cellular respiration.",
  "documentIds": ["doc_01HZY..."],
  "policy": "ask",
  "options": {
    "locale": "en",
    "model": null,
    "maxSteps": 8
  }
}
```

- `runId` is generated by NestJS and passed in so both services can correlate records without a round trip.
- S0 alignment: `agent`, `input`, `documentIds`, and `policy` are top-level fields with the same names and values as the public `CreateRunRequest` (`policy` = `ask` | `plan` | `craft`, default `ask`).
- `options` carries only internal-only hints (`locale`, `model`, `maxSteps`); it never carries credentials or `policy`.
- Repeating the request with the same `Idempotency-Key` returns the original run handle and does not start a second run.
- The response (`202`) is `{ "data": <Run>, "meta": { ... } }` using the same `Run` fields as the public contract (`id`, `workspaceId`, `agent`, `policy`, `status`, `summary`, `error`, `pendingApproval`, `usage`, `createdAt`, `startedAt`, `finishedAt`). `GET /internal/v1/agents/runs/{runId}` returns `200` with the same `<Run>` object.

Approval request (`POST /internal/v1/agents/runs/{runId}/approvals`):

```json
{
  "approvalId": "apr_01J2...",
  "decision": "approve",
  "scope": "workspace:ws_01HZX.../notes:read"
}
```

- The body mirrors the public `ResolveApprovalRequest` (`approvalId`, `decision`: `approve` | `deny`, `scope`); the response (`200`) is `{ "data": <ToolApproval>, "meta": { ... } }` using the public `ToolApproval` schema.
- The decision must echo the pending approval's `scope` unchanged; a mismatch, an already-resolved approval, or a terminal run returns `409 CONFLICT`.
- Resolving the approval resumes the interrupted LangGraph graph and emits `tool.approval.resolved` on the run stream.

Cancel request (`POST /internal/v1/agents/runs/{runId}/cancel`) returns `202` with `{ "data": { "runId": "run_01J0...", "cancelRequested": true }, "meta": { ... } }`. After cancellation the AI service must not emit any further `message.delta`, summary, repair, or retry event; the stream ends with exactly one `run.cancelled` event. Cancelling an already terminal run returns `409 CONFLICT`.

Stream request: `GET /internal/v1/agents/runs/{runId}/stream` — SSE with the same event names and payloads as §8. Internal-only fields may be present; NestJS strips them before re-emitting to public clients.

### 7.5 Review Scheduling (FSRS)

| Method | Path                           | Purpose                                           |
| ------ | ------------------------------ | ------------------------------------------------- |
| `POST` | `/internal/v1/review/schedule` | Compute the next FSRS state for a card and rating |

FSRS scheduling is owned by the AI service (upstream `py-fsrs` / `fsrs-rs` under permissive licenses); `services/api` persists the returned state and exposes `/v1/review/*`.

Request:

```json
{
  "cardId": "card_01J0...",
  "rating": 3,
  "reviewedAt": "2026-12-29T00:00:00Z",
  "state": {
    "state": "REVIEW",
    "stability": 4.2,
    "difficulty": 5.1,
    "reps": 3,
    "lapses": 0,
    "lastReviewedAt": "2026-12-25T00:00:00Z",
    "schedulerVersion": "fsrs-6"
  }
}
```

Response (`200`):

```json
{
  "data": {
    "cardId": "card_01J0...",
    "rating": 3,
    "state": "REVIEW",
    "stability": 5.1,
    "difficulty": 4.9,
    "intervalDays": 4,
    "nextDueAt": "2027-01-02T00:00:00Z",
    "reps": 4,
    "lapses": 0,
    "schedulerVersion": "fsrs-6"
  },
  "meta": {
    "requestId": "..."
  }
}
```

Field names match the public `ReviewAnswerResult` schema (`state` uses `ReviewState` values `NEW` | `LEARNING` | `REVIEW` | `RELEARNING`; `rating` uses `ReviewRating` values `1`–`4`, where 1 = Again, 2 = Hard, 3 = Good, 4 = Easy). A `reviewedAt` earlier than `state.lastReviewedAt` returns `409 CONFLICT`.

## 8. SSE Event Contract

> **Status:** Frozen by S0. Public clients consume `GET /v1/runs/{runId}/stream`; NestJS proxies `GET /internal/v1/agents/runs/{runId}/stream` and preserves event names and payloads (after public authorization and redaction). Machine-readable payload schemas live in `packages/contracts/openapi/public.v1.yaml` (`RunEventName`, `RunEvent`, and one schema per event).

### 8.1 Frame format

Standard `text/event-stream` frames:

```text
id: 1
event: run.started
data: {"runId":"run_01J0...","agent":"tutor","startedAt":"2026-12-29T00:00:00Z"}

: ping
```

- `id` is a per-run monotonically increasing integer sequence starting at `1`. A client reconnecting with `Last-Event-ID: <n>` receives the events after `n` first; a stream for a finished run replays its stored events (or at least the terminal event) and closes.
- `event` is one of the canonical event names in §8.2. Unknown event names are forward-compatible no-ops for clients.
- `data` is a single-line JSON object; `runId` is present in every payload.
- `: ping` comment lines are keep-alive only (every 15 seconds) and are not events.
- Every stream starts with `run.started` and ends with **exactly one** terminal event: `run.completed`, `run.failed`, or `run.cancelled`. No event of any kind follows a terminal event.

### 8.2 Event names and payloads

| Event name               | When                                                        | Payload (`data`) fields                                                                                                               |
| ------------------------ | ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| `run.started`            | Run accepted and execution starts                           | `runId`, `agent`, `startedAt`                                                                                                         |
| `message.delta`          | Incremental assistant text                                  | `runId`, `textDelta`                                                                                                                  |
| `tool.call`              | Agent requests a tool call                                  | `runId`, `callId`, `tool`, `status` (`REQUESTED`), `summary?`                                                                         |
| `tool.result`            | Tool call finished                                          | `runId`, `callId`, `tool`, `status` (`SUCCEEDED` \| `FAILED` \| `DENIED`), `summary?`                                                 |
| `tool.approval.required` | **New in S0.** Tool call paused, waiting for human approval | `ToolApproval`: `id`, `runId`, `callId`, `tool`, `scope`, `summary`, `status` (`PENDING`), `requestedAt`, `expiresAt?`, `resolvedAt?` |
| `tool.approval.resolved` | **New in S0.** Approval decision recorded                   | `ToolApproval` with `status` (`APPROVED` \| `DENIED` \| `EXPIRED` \| `CANCELLED`) and `resolvedAt`                                    |
| `citation`               | Retrieval citation emitted                                  | `runId`, `documentId`, `chunkId`, `title`, `ordinal`, `page?`                                                                         |
| `run.completed`          | Successful end                                              | `runId`, `status` (`SUCCEEDED`), `usage?`, `finishedAt`                                                                               |
| `run.failed`             | Terminal failure                                            | `runId`, `error` (`{ code, message, retryable }`), `finishedAt?`                                                                      |
| `run.cancelled`          | Cancelled by user                                           | `runId`, `finishedAt`                                                                                                                 |

- `status`-like enum values are `SCREAMING_SNAKE_CASE` (`RunStatus`, `ToolApprovalStatus`, `DocumentStatus`, `ReviewState`); name-like enums are lowercase (`agent` = `tutor` | `explainer` | `quiz` | `reviewer` | `researcher`; `policy` = `ask` | `plan` | `craft`).
- `ordinal` is the zero-based chunk ordinal inside the document; `page` is a one-based page number or `null`.
- `tool.approval.required` is followed by exactly one `tool.approval.resolved` for the same approval `id` (or by a terminal `run.cancelled`). While an approval is pending the run status is `WAITING_APPROVAL`.
- Only these two event names were added in S0 (`tool.approval.required`, `tool.approval.resolved`); any further event name requires editing this section and approval from both maintainers before implementation.

### 8.3 Example frames

```text
id: 1
event: run.started
data: {"runId":"run_01J0...","agent":"tutor","startedAt":"2026-12-29T00:00:00Z"}

id: 2
event: message.delta
data: {"runId":"run_01J0...","textDelta":"Cellular respiration has three main stages:"}

id: 3
event: tool.call
data: {"runId":"run_01J0...","callId":"call_01J1...","tool":"search_notes","status":"REQUESTED","summary":"Search notes for \"cellular respiration\""}

id: 4
event: tool.approval.required
data: {"id":"apr_01J2...","runId":"run_01J0...","callId":"call_01J1...","tool":"search_notes","scope":"workspace:ws_01HZX.../notes:read","summary":"Allow searching notes in this workspace","status":"PENDING","requestedAt":"2026-12-29T00:00:02Z","expiresAt":null,"resolvedAt":null}

id: 5
event: tool.approval.resolved
data: {"id":"apr_01J2...","runId":"run_01J0...","callId":"call_01J1...","tool":"search_notes","scope":"workspace:ws_01HZX.../notes:read","summary":"Allow searching notes in this workspace","status":"APPROVED","requestedAt":"2026-12-29T00:00:02Z","expiresAt":null,"resolvedAt":"2026-12-29T00:00:03Z"}

id: 6
event: tool.result
data: {"runId":"run_01J0...","callId":"call_01J1...","tool":"search_notes","status":"SUCCEEDED","summary":"3 notes matched"}

id: 7
event: citation
data: {"runId":"run_01J0...","documentId":"doc_01HZY...","chunkId":"chk_01HZZ...","title":"Cell Biology — Chapter 4","ordinal":12,"page":4}

id: 8
event: run.completed
data: {"runId":"run_01J0...","status":"SUCCEEDED","finishedAt":"2026-12-29T00:00:04Z"}
```

### 8.4 Rules

- Every stream ends with exactly one terminal event (`run.completed`, `run.failed`, or `run.cancelled`); no `message.delta`, summary, repair, or retry event may follow it.
- Clients must deduplicate by `runId` and event `id`, and treat unknown event names as forward-compatible no-ops.
- SSE keep-alive comments (`: ping`) may be sent every 15 seconds.
- NestJS re-emits events to the public client under `/v1/runs/{runId}/stream` preserving event names and payloads, adding public authorization and redaction if needed; internal-only fields are stripped.
- A `citation` carries the same `title`, `ordinal`, and `page` as the retrieval chunk it was built from (§7.3).

## 9. Object Storage (Public API — Contract frozen by S0, Planned)

Binary files are stored in S3-compatible storage (MinIO locally), not in PostgreSQL or Qdrant. The public endpoints are contract-frozen in `packages/contracts/openapi/public.v1.yaml` and **Planned** for Phase 2:

1. Client calls `POST /v1/documents/upload-slot` (`CreateUploadSlotRequest`) → `DocumentUploadSlot` with a presigned PUT URL, object key, required headers, and expiry; `services/api` stores a `PENDING` document record.
2. Client uploads the object directly to S3-compatible storage with the returned method and headers (never through the JSON API, whose body limit is 2 MB).
3. Client calls `POST /v1/documents/{documentId}/finalize` → `services/api` verifies the object, moves the document to `UPLOADED`, and triggers indexing (§7.2); status transitions `UPLOADED` → `PROCESSING` → `INDEXED` or `FAILED` (observed via `GET /v1/documents/{documentId}`).
4. Reading and citation navigation: `GET /v1/documents/{documentId}/content` returns the extracted text (`DocumentContent`); `GET /v1/documents/{documentId}/chunks/{chunkId}` returns one indexed chunk (`DocumentChunk`) matching a `Citation`; `POST /v1/documents/{documentId}/reindex` requests retry/re-indexing for `UPLOADED`, `INDEXED`, or `FAILED` documents and returns `409 CONFLICT` while `PENDING` or `PROCESSING`.
5. `DELETE /v1/documents/{documentId}` removes metadata, the stored object, and indexed vectors. Downloads use short-lived presigned GET URLs or an authenticated proxy (an additive endpoint when implemented) — authorization is always enforced by `services/api`.

## 10. OpenAPI and TypeScript Type Generation (Implemented for public API in Phase 1; S0 freeze)

- Canonical specs live in `packages/contracts/openapi/*.yaml`. The public API spec is `packages/contracts/openapi/public.v1.yaml` (Phase 1 endpoints implemented; documents, runs, and review endpoints contract-frozen by S0 and **Planned**; document content/chunk reading and re-index endpoints were added as S0 follow-ups and remain **Planned**). The internal `/internal/v1` contract is frozen in §7–§8 of this document; a machine-readable internal OpenAPI file is Planned (Phase 2), and Pydantic models in `services/ai` must mirror it.
- TypeScript types are generated from the OpenAPI specs using `openapi-typescript` into `packages/contracts/src/generated/`. Generated files are build artifacts and must not be hand-edited.
- `packages/sdk` imports generated types and exposes a typed fetch client for health, auth, workspaces, collections, notes, documents, runs, and review plus the run SSE helper (`runs.subscribe` / `subscribeRun`) implemented under `packages/sdk`.
- Python models in `services/ai` mirror the same schemas with Pydantic; contract tests validate request/response fixtures in both services.
- Schema governance: any contract change updates this document, the schema files, and tests in both services. Automated compatibility checks in CI are **Planned**.

## 11. Idempotency and Concurrency

- `POST /internal/v1/documents/index` and `POST /internal/v1/agents/runs` require `Idempotency-Key`; repeating the same key returns the original result or current run handle.
- `POST /v1/runs` accepts an optional `Idempotency-Key` header; repeating it returns the original run for the same workspace and user (scoped by `workspaceId`, `userId`, and the key).
- Approval resolution, cancellation, and review scheduling are state transitions and do not require `Idempotency-Key`; they are guarded by current state and return `409 CONFLICT` when the transition is no longer valid.
- Document indexing is version-aware: a request for an older `version` than the already indexed version returns `409 CONFLICT`.
- Deleting a document index while an indexing job is in flight should result in eventual removal; implementation details are Planned.
- Tool approvals and run cancellation: resolving an already-resolved approval, echoing a mismatched `scope`, or cancelling a terminal run returns `409 CONFLICT`.
- Review answers: an optional `version` provides optimistic concurrency, and a `reviewedAt` earlier than the previous review returns `409 CONFLICT`.

## 12. Open Contract Follow-ups (Pre-S1/S3)

These items are tracked contract-first before the dependent UI or service work is implemented:

1. **Document content/chunk retrieval for citation jump** — **Resolved in the contract (implementation Planned, Phase 2):** `GET /v1/documents/{documentId}/content` returns `DocumentContent`; `GET /v1/documents/{documentId}/chunks/{chunkId}` returns `DocumentChunk` matching a `Citation`.
2. **Re-index/retry endpoint** — **Resolved in the contract (implementation Planned, Phase 2):** `POST /v1/documents/{documentId}/reindex` returns `202` `DocumentEnvelope` for `UPLOADED`/`INDEXED`/`FAILED` documents, `409 CONFLICT` for `PENDING`/`PROCESSING`.
3. **Run history list** — `GET /v1/runs/{runId}` exists, but a workspace-scoped `GET /v1/runs` listing is not defined; decide before Phase 3 run inspection.
4. **Internal machine-readable spec** — `docs/API_CONTRACT.md` §7–§8 remains the source of truth for `/internal/v1` until an OpenAPI file and Python Pydantic mirrors are added in Phase 2.
