# TypeScript SDK (`packages/sdk`)

> **Status:** Implemented (Phase 1). Covers the Phase 1 public API; SSE streaming helpers arrive with agent runs (Phase 3).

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
- `StudyFlowApiError` normalizes the unified error envelope (`code`, `status`, `retryable`, `details`, `requestId`) and network/timeout failures.
- Configurable `baseUrl`, `fetch`, `credentials`, bearer `getToken`, extra headers, and request timeout.
- Cookie (`credentials: 'include'`) and bearer token transports are both supported.

## Commands

```bash
pnpm --filter @studyflow/sdk build
pnpm --filter @studyflow/sdk typecheck
```
