# ADR-0001: Monorepo Tooling and Package Boundaries

- **Status:** Accepted
- **Date:** 2026-12-29
- **Deciders:** StudyFlow maintainers (Phase 0.2)

## Context

StudyFlow is a polyglot monorepo containing TypeScript/JavaScript applications and services, a Python AI service, a Rust/Tauri desktop shell later, and a React Native mobile app later. We need a consistent developer workflow for the JS/TS workspaces without mixing Python into the Node package manager, and we need enforceable rules for how packages may depend on each other.

## Decision

1. **Use pnpm workspaces for all JS/TS packages.**
   - `pnpm-workspace.yaml` includes `apps/*`, `services/api`, and `packages/*`.
   - `services/ai` is intentionally excluded because it is a Python service managed with `uv` (see [ADR-0002](ADR-0002-python-dependency-management.md)).
   - Root `package.json` is `private: true` and pins `packageManager` to `pnpm@10.34.10` with Node.js `>=22.13.0`.
   - `pnpm-lock.yaml` is committed.

2. **Share tooling configuration at the repository root.**
   - TypeScript: `tsconfig.base.json` defines strict defaults (`strict`, `noUncheckedIndexedAccess`, `noImplicitOverride`, `isolatedModules`, etc.). Workspace `tsconfig.json` files must extend it.
   - ESLint: `eslint.config.mjs` uses the flat config format with `@eslint/js` and `typescript-eslint`.
   - Prettier: `.prettierrc.json` plus `.prettierignore`; `.editorconfig` aligns editors.
   - Root scripts: `pnpm check`, `pnpm lint`, `pnpm format`, `pnpm format:check`.

3. **Dependency boundaries.**

   | Workspace            | May depend on (workspace packages)                  | Must not depend on                                                                         |
   | -------------------- | --------------------------------------------------- | ------------------------------------------------------------------------------------------ |
   | `apps/web`           | `packages/ui`, `packages/sdk`, `packages/contracts` | `services/*`, other `apps/*`                                                               |
   | `apps/desktop`       | `packages/ui`, `packages/sdk`, `packages/contracts` | `services/*`, other `apps/*`                                                               |
   | `apps/mobile`        | `packages/sdk`, `packages/contracts`                | `packages/ui` (React DOM primitives), `services/*`, other `apps/*`                         |
   | `services/api`       | `packages/contracts`, `packages/sdk`                | `apps/*`, `packages/ui`, `services/ai` (call at runtime over HTTP, not via package import) |
   | `packages/contracts` | none                                                | `apps/*`, `services/*`, other packages                                                     |
   | `packages/sdk`       | `packages/contracts`                                | `apps/*`, `services/*`, `packages/ui`                                                      |
   | `packages/ui`        | `packages/contracts`                                | `apps/*`, `services/*`, `packages/sdk`                                                     |
   - `scripts/check-boundaries.mjs` validates the workspace configuration and enforces these rules as package manifests appear.
   - Runtime calls between `services/api` and `services/ai` are HTTP calls, never shared package imports.

4. **No business frameworks are bootstrapped in Phase 0.2.** Only root tooling is installed; workspace manifests are added in Phase 1+ as needed.

## Consequences

- Contributors run `pnpm install` once at the root; `pnpm-lock.yaml` gives reproducible JS/TS installs.
- Python developers use a separate `uv` workflow inside `services/ai`; no Node package manager touches Python dependencies.
- Root devDependencies include `eslint`, `@eslint/js`, `typescript-eslint`, `prettier`, and `typescript` pinned to the `5.9.x` line because `typescript-eslint@8.x` currently declares a peer range below TypeScript 6.1.
- Boundary checks are lightweight and will be extended when manifests exist. CI runs `pnpm check`, `pnpm lint`, and `pnpm format:check`.

## Alternatives Considered

- **Nx or Turborepo now:** adds orchestration complexity before there are multiple runnable packages. Revisit in Phase 1 if task graph complexity justifies it.
- **npm or Yarn workspaces:** pnpm offers stricter dependency isolation and a faster workspace model, and `pnpm` is already the team's selected tooling.
- **Managing Python through pnpm scripts:** rejected because it blurs dependency ownership and lockfiles across ecosystems.
