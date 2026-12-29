# Contracts (`packages/contracts`)

> **Status:** Implemented (Phase 1). Public API contract is live; the internal AI service contract is planned for Phase 2.

## Contents

- `openapi/public.v1.yaml` — OpenAPI 3.1 specification of the Phase 1 public API (health, auth, workspaces, collections, notes).
- `src/generated/public.ts` — TypeScript types generated with `openapi-typescript` (build artifact; do not hand-edit).
- `src/envelope.ts` — canonical error codes, `ErrorEnvelope` / `SuccessEnvelope` types, and named aliases for all schema models.

## Commands

```bash
pnpm --filter @studyflow/contracts generate   # regenerate src/generated/public.ts from the spec
pnpm --filter @studyflow/contracts build      # generate + compile to dist/
pnpm --filter @studyflow/contracts typecheck
```

## Planned Additions

- Internal `/internal/v1` OpenAPI spec for the FastAPI AI service (Phase 2).
- JSON Schema models for documents, retrieval chunks, and SSE agent events as those modules land.
- Python Pydantic mirrors plus contract tests in `services/ai`.

Changes to this package follow the governance rules in [../../docs/API_CONTRACT.md](../../docs/API_CONTRACT.md).
