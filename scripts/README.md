# Scripts

> **Status:** Phase 0 (Foundation).

Repository maintenance scripts that run with Node.js built-ins only.

## `check-skeleton.mjs`

Validates the required monorepo layout, foundation documents, `.env.example` keys, and infrastructure Compose service declarations.

```bash
node scripts/check-skeleton.mjs
```

Exit code `0` means all checks passed; `1` prints the missing or invalid items. This script is invoked by `.github/workflows/ci.yml`.
