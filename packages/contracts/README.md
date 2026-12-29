# Contracts (`packages/contracts`)

> **Status:** Implemented (Phase 1). Public API contract is live. S0 (contract freeze) added the **Planned** public surfaces for documents, agent runs (SSE + approvals), and review; their implementation lands in Phase 2–4. The internal AI service contract is frozen in `docs/API_CONTRACT.md` §7–§8 (machine-readable internal spec planned for Phase 2).

## Contents

- `openapi/public.v1.yaml` — OpenAPI 3.1 specification of the public API: Phase 1 endpoints (health, auth, workspaces, collections, notes) plus S0 contract-frozen **Planned** endpoints (documents, runs, review) and follow-up document content/chunk/reindex endpoints.
- `src/generated/public.ts` — TypeScript types generated with `openapi-typescript` (build artifact; do not hand-edit).
- `src/envelope.ts` — canonical error codes, `ErrorEnvelope` / `SuccessEnvelope` types, named aliases for all schema models, and the canonical `RUN_EVENT_NAMES` / `RUN_TERMINAL_EVENT_NAMES` constants.

## Commands

```bash
pnpm --filter @studyflow/contracts generate   # regenerate src/generated/public.ts from the spec
pnpm --filter @studyflow/contracts build      # generate + compile to dist/
pnpm --filter @studyflow/contracts typecheck
```

## Planned Additions

- Internal `/internal/v1` OpenAPI spec for the FastAPI AI service (Phase 2); until then `docs/API_CONTRACT.md` §7–§8 is the frozen contract.
- Python Pydantic mirrors plus contract tests in `services/ai`.

Changes to this package follow the governance rules in [../../docs/API_CONTRACT.md](../../docs/API_CONTRACT.md).
