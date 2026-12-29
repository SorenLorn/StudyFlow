# StudyFlow Web (`apps/web`)

> **Status:** Implemented (Phase 1) — Next.js App Router shell with account, workspace, collection, and Markdown note flows.

## Stack

- Next.js 16 (App Router) + React 19 + TypeScript
- Shared primitives and tokens from `@studyflow/ui`
- Typed API client from `@studyflow/sdk` (types generated from `@studyflow/contracts`)
- Markdown preview with `react-markdown`

## Routes

| Route                            | Purpose                                                                                     |
| -------------------------------- | ------------------------------------------------------------------------------------------- |
| `/login`                         | Sign in / create account                                                                    |
| `/workspaces`                    | List and create workspaces                                                                  |
| `/workspaces/[workspaceId]`      | Collection index, note list, Markdown editor + preview, note delete                         |
| `/workspaces/[workspaceId]/chat` | AI chat shell: agent/policy selection, SSE streaming, citations, cancel, approval card (S1) |

## Commands

```bash
pnpm run build:packages        # build contracts, sdk, ui first
pnpm --filter @studyflow/web dev     # http://localhost:3000
pnpm --filter @studyflow/web build
pnpm --filter @studyflow/web typecheck
```

`NEXT_PUBLIC_API_URL` overrides the API origin (default `http://localhost:3001`). Authentication uses the httpOnly session cookie set by the API.

## Planned

- Real AI service integration for chat streaming (S2; S1 works against a stubbed internal service)
- Document upload, citation jump, and status UI (Phase 2)
- Study plans, review queues, and progress dashboards (Phase 4)
- Richer editor, workspace member management, and settings
