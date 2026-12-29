# Architecture Decision Records (ADRs)

This directory records significant technical decisions for StudyFlow. Decisions that affect service boundaries, data ownership, tooling ownership, storage, or cross-service conventions must be written as an ADR and approved by both maintainers.

## Index

| ID                                                              | Title                                            | Status   |
| --------------------------------------------------------------- | ------------------------------------------------ | -------- |
| [ADR-0001](ADR-0001-monorepo-tooling-and-boundaries.md)         | Monorepo tooling and package boundaries          | Accepted |
| [ADR-0002](ADR-0002-python-dependency-management.md)            | Python dependency management with uv             | Accepted |
| [ADR-0003](ADR-0003-service-communication-and-contracts.md)     | Service communication and API contracts          | Accepted |
| [ADR-0004](ADR-0004-local-infrastructure-and-object-storage.md) | Local infrastructure and object storage          | Accepted |
| [ADR-0005](ADR-0005-cross-service-conventions.md)               | Cross-service errors, auth, logging, and tracing | Accepted |
| [ADR-0006](ADR-0006-auth-and-session-strategy.md)               | Auth and session strategy (Phase 1)              | Accepted |
| [ADR-0007](ADR-0007-task-orchestration.md)                      | Task orchestration with pnpm scripts (Phase 1)   | Accepted |
| [ADR-0008](ADR-0008-core-api-ownership-and-contract-freeze.md)  | Core API ownership and S0 contract freeze        | Proposed |

## Format

Create a new file named `ADR-NNNN-short-title.md` using this structure:

```markdown
# ADR-NNNN: Title

- **Status:** Proposed | Accepted | Superseded by ADR-XXXX
- **Date:** YYYY-MM-DD
- **Deciders:** Maintainers

## Context

What problem or constraint requires a decision?

## Decision

What was decided?

## Consequences

Positive and negative outcomes, follow-up work, and verification requirements.

## Alternatives Considered

Other options and why they were not chosen.
```

## Changing a Decision

- Do not rewrite accepted decisions. Add a new ADR that supersedes the old one and update the index status.
- Small clarifications may be made in place if they do not change the decision.
