# Shared UI Kit (`packages/ui`)

> **Status:** Implemented (Phase 1 + S1) — design tokens, initial accessible primitives, and S1 chat/citation/approval components.

## Contents

- `src/tokens.css` — design tokens ("ink on cool paper": cool paper, navy ink, cobalt accent, marker-yellow highlight) plus the hover/focus states that inline styles cannot express. Import once globally: `import '@studyflow/ui/tokens.css'`.
- `src/tokens.ts` — the same palette, typography, radius, and shadow tokens as a typed TypeScript object.
- `src/components/` — accessible React DOM primitives: `Button`, `Input`, `Textarea`, `Card`, `Alert`, plus S1 agent-run components `ChatMessage`, `CitationChip`, `ApprovalCard`.

## Commands

```bash
pnpm --filter @studyflow/ui build
pnpm --filter @studyflow/ui typecheck
```

Consumers: `apps/web` and the future desktop webview. Mobile clients may reuse the tokens only; React Native primitives stay in `apps/mobile`.
