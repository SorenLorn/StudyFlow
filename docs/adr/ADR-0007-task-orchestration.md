# ADR-0007: Task Orchestration with pnpm Scripts (Phase 1)

- **Status:** Accepted
- **Date:** 2026-12-29
- **Deciders:** StudyFlow maintainers (Phase 1)

## Context

The Phase 1 roadmap deferred the choice between root pnpm scripts alone and a task runner such as Turborepo. With five JS/TS workspaces (`apps/web`, `services/api`, `packages/contracts`, `packages/sdk`, `packages/ui`) the dependency graph is still small and linear: contracts → sdk → api/web, plus ui → web.

## Decision

Use root **pnpm `--filter` scripts** without Turborepo or Nx for Phase 1:

- `pnpm build:packages` builds `contracts`, then `sdk`, then `ui`.
- `pnpm build:api` / `pnpm build:web` / `pnpm build` build the applications in order.
- `pnpm dev:api` / `pnpm dev:web` run the development servers.
- `pnpm test:api` runs API unit tests and end-to-end tests.

Workspace packages compile to `dist/` before consumers build. No remote build cache, task graph, or `turbo.json` is introduced.

## Consequences

- Zero extra tooling and configuration; every command is explicit in the root `package.json`.
- Build ordering is encoded in the root scripts rather than inferred; contributors must use the root scripts (or build packages first) before building an app.
- Revisit when incremental builds become slow, for example when `services/ai` contract checks or multiple apps join the build graph.

## Alternatives Considered

- **Turborepo now:** adds configuration, caching, and a new concept for a five-package graph that root scripts already cover.
- **Nx:** heavier than needed for Phase 1 and overlaps with pnpm workspace features.
