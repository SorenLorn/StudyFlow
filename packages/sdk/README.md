# TypeScript SDK (`packages/sdk`)

> **Status:** Implemented (Phase 1 + S1). Covers the Phase 1 public API plus S0-frozen S1 surface: documents, agent runs (SSE + approvals + cancel), and review. SSE helper: `runs.subscribe` / `subscribeRun`.

## Usage

```ts
import { createStudyFlowClient, StudyFlowApiError } from '@studyflow/sdk';

const client = createStudyFlowClient({
  baseUrl: 'http://localhost:3001',
  credentials: 'include', // session cookie; or pass getToken() for bearer auth
});

const me = await client.auth.me();
const workspaces = await client.workspaces.list();
const note = await client.notes.create(workspaceId, { title: 'ATP synthase' });
```

## Features

- Typed methods for health, auth, workspaces, collections, and notes, derived from `@studyflow/contracts`.
- S1 additions: `documents` (`list`, `get`, `createUploadSlot`, `finalize`, `remove`), `runs` (`create`, `get`, `cancel`, `resolveApproval`, `subscribe`), and `review` (`due`, `answer`).
- `runs.subscribe` / `subscribeRun` implements SSE parsing (`id`, `event`, `data`, `: ping`), `Last-Event-ID` reconnects, event-id dedupe, terminal-event stop, and `AbortController` cancellation.
- `StudyFlowApiError` normalizes the unified error envelope (`code`, `status`, `retryable`, `details`, `requestId`) and network/timeout failures.
- Configurable `baseUrl`, `fetch`, `credentials`, bearer `getToken`, extra headers, and request timeout.
- Cookie (`credentials: 'include'`) and bearer token transports are both supported.

## Commands

```bash
pnpm --filter @studyflow/sdk build
pnpm --filter @studyflow/sdk typecheck
pnpm --filter @studyflow/sdk test
```
