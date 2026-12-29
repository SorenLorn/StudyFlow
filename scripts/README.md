# Scripts

> **Status:** Phase 0.2 (Foundation tooling). Runs with Node.js built-ins only.

Repository maintenance scripts that do not require installed workspace dependencies.

## `check-skeleton.mjs`

Validates the required monorepo layout, foundation documents, GitHub templates, tooling configuration files, `.env.example` keys, and infrastructure Compose service declarations.

```bash
node scripts/check-skeleton.mjs
```

Exit code `0` means all checks passed; `1` prints the missing or invalid items. Invoked by `pnpm check` and by CI.

## `check-boundaries.mjs`

Validates the pnpm workspace configuration (including that `services/ai` is excluded from the Node workspace) and enforces the workspace dependency direction rules from [docs/ARCHITECTURE.md](../docs/ARCHITECTURE.md) / [ADR-0001](../docs/adr/ADR-0001-monorepo-tooling-and-boundaries.md) as package manifests appear.

```bash
node scripts/check-boundaries.mjs
```

Invoked by `pnpm check` and by CI.

## Root package scripts

| Command             | Description                                           |
| ------------------- | ----------------------------------------------------- |
| `pnpm check`        | Runs `check-skeleton.mjs` and `check-boundaries.mjs`. |
| `pnpm lint`         | Runs ESLint with the shared flat config.              |
| `pnpm format`       | Formats files with Prettier.                          |
| `pnpm format:check` | Verifies formatting without writing.                  |
