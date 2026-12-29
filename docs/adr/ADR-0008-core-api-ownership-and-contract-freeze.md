# ADR-0008: Core API Ownership and S0 Contract Freeze

- **Status:** Proposed (pending cross-approval by both maintainers)
- **Date:** 2026-12-29
- **Deciders:** StudyFlow maintainers (S0)

## Context

The S0 execution step ("contract freeze") requires the two maintainers to agree who owns `services/api` (NestJS) before `/v1/runs` work starts. The public `/v1` API, the SSE proxy, file authorization, and sync arbitration all serve clients directly, so the maintainer who owns the clients and the client-side contract is the natural owner of the API implementation. Without an explicit owner, both maintainers could edit the same modules and the contract would drift.

## Decision

1. `services/api` is owned by the client/platform maintainer — the maintainer responsible for `apps/web`, `apps/desktop`, `apps/mobile`, `packages/sdk`, and `packages/ui`.
2. The AI maintainer owns `services/ai` and integrates with the core API only through the `/internal/v1` contract frozen in `docs/API_CONTRACT.md` §7–§8.
3. `packages/contracts/openapi/public.v1.yaml` is drafted by the API owner and cross-approved by both maintainers. `packages/contracts/src/generated/public.ts` is produced only by `pnpm --filter @studyflow/contracts generate` and is never hand-edited.
4. S0 freezes the public `/v1` contract for documents, agent runs (SSE + approvals), and review in `public.v1.yaml`, and the `/internal/v1` paths, payload fields, and SSE event names in `docs/API_CONTRACT.md` §7–§8. The only event names added in S0 are `tool.approval.required` and `tool.approval.resolved`.
5. The API owner is the default author for `services/api`. The AI maintainer proposes changes to `services/api` through an issue or PR reviewed by the API owner, and both maintainers never edit `services/api` at the same time. The same rule applies in reverse for `services/ai`.
6. Any later change to an `/internal/v1` path, payload field, or SSE event name starts with an edit to `docs/API_CONTRACT.md` §7–§8 (and `public.v1.yaml` when the public surface changes) plus cross-approval; neither side invents names unilaterally.

## Consequences

- The contract seam between clients and the AI service is fixed before implementation starts, so client work (S1) and AI service work (S2) can run in parallel.
- Every new endpoint or event needs a contract-first PR and cross-review; this is deliberate and slower than ad-hoc edits.
- This decision is not final until the other maintainer confirms it in the S0 tracking issue; until then this ADR stays **Proposed**.
- `docs/API_CONTRACT.md` §7–§8 is the source of truth for `/internal/v1` until a machine-readable internal OpenAPI file exists (Planned, Phase 2).

## Alternatives Considered

- **AI maintainer owns `services/api` as well:** the API serves the three clients and the public contract; splitting client-facing API work from the clients would put the public contract and its consumers in different hands.
- **Shared ownership of `services/api`:** rejected because both maintainers editing the same NestJS modules causes merge conflicts and contract drift.
- **No formal owner until Phase 2 starts:** rejected; S1 needs `/v1/runs` and `/v1/documents/*` implementation work to start on day 2.
