# ADR-0005: Cross-Service Errors, Auth, Logging, and Tracing

- **Status:** Accepted
- **Date:** 2026-12-29
- **Deciders:** StudyFlow maintainers (Phase 0.2)

## Context

Both NestJS (`services/api`) and FastAPI (`services/ai`) will handle requests across a service boundary. Without shared conventions, error shapes, authentication, log fields, and trace correlation will drift, making debugging and client error handling inconsistent.

## Decision

### 1. Unified error envelope

All JSON error responses from both services use the same structure:

```json
{
  "error": {
    "code": "VALIDATION_FAILED",
    "message": "Human-readable message",
    "retryable": false,
    "details": {}
  },
  "meta": {
    "requestId": "uuid",
    "traceId": "optional-trace-id"
  }
}
```

- `code` is a stable SCREAMING_SNAKE_CASE identifier (see `docs/API_CONTRACT.md` for the canonical list).
- `message` is safe to show to developers; public API messages must not leak secrets or stack traces.
- `details` is optional structured context (for example field-level validation errors).
- NestJS maps internal FastAPI errors to public error codes without exposing internal URLs or tokens.
- Success responses use a `data` + `meta` envelope for non-streaming JSON.

### 2. Authentication and authorization

- **Public API:** client authentication is owned by NestJS. The specific user auth mechanism (session cookie vs. token) is a Phase 1 decision; until then, endpoints must be guarded by NestJS auth guards.
- **Internal API:** NestJS → FastAPI calls include `Authorization: Bearer <INTERNAL_SERVICE_TOKEN>` in development; production must replace the static token with short-lived service credentials or mTLS (Planned, Phase 6).
- **Authorization:** workspace membership and resource authorization are enforced in `services/api`. FastAPI trusts the scoped inputs from NestJS but validates project/workspace identifiers and never exposes a public listener in production.
- **Context headers:** `X-Request-Id`, optional `X-Trace-Id`, `X-Workspace-Id`, and optional `X-User-Id` are forwarded for correlation/audit; they are not a substitute for auth.

### 3. Logging

- Structured JSON logs in production; human-readable logs allowed in local development.
- Required fields where available: `timestamp` (RFC 3339 UTC), `level`, `service` (`api` or `ai`), `requestId`, `traceId`, `route`, `status`, `durationMs`.
- Never log secrets, tokens, full document contents, or raw prompts by default; AI logs may include redacted metadata and hashes.
- Log levels: `error`, `warn`, `info`, `debug`; `LOG_LEVEL` from environment.

### 4. Request tracing and correlation

- NestJS generates `X-Request-Id` (UUID) if the client did not supply one and propagates it to FastAPI; FastAPI echoes it in response headers and error `meta`.
- OpenTelemetry instrumentation is **Planned** (Phase 6). Until then, `requestId` correlation and structured logs provide traceability, and `traceId` is accepted/forwarded when present.
- SSE streams include `runId` in every event; terminal events are exactly one of `run.completed`, `run.failed`, `run.cancelled`.

### 5. Idempotency

- Mutating internal calls (`POST /internal/v1/documents/index`, `POST /internal/v1/agents/runs`) accept `Idempotency-Key`; duplicates return the existing result/run handle.
- Public mutating endpoints adopt idempotency keys in Phase 1 where retries are expected.

### 6. Validation

- NestJS validates public request payloads at the controller boundary (validation pipes) and FastAPI validates internal payloads with Pydantic.
- Invalid requests return `400 INVALID_ARGUMENT` or `422 VALIDATION_FAILED` using the unified error envelope.

## Consequences

- Clients and services share one predictable error contract.
- Static internal token is acceptable only for local development; production hardening is explicitly tracked.
- Logging redaction rules must be enforced in middleware/interceptors when services are implemented.
- OpenTelemetry remains a planned enhancement, not a claim of current capability.

## Alternatives Considered

- **Separate error formats per service:** rejected; it forces the API gateway to guess and makes client error handling inconsistent.
- **RFC 7807 Problem Details:** viable, but our envelope with stable `code` and `retryable` is simpler for typed SDK error classes; can be revisited before Phase 1 implementation.
- **JWT everywhere including service-to-service:** more key management complexity; static dev token + future mTLS/short-lived tokens is simpler initially.
