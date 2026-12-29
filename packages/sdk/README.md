# TypeScript SDK (`packages/sdk`)

> **Status:** Implemented (Phase 1, including completion items). Covers the Phase 1 public API; SSE streaming helpers arrive with agent runs (Phase 3).

## Usage

```ts
import { createStudyFlowClient, StudyFlowApiError } from '@studyflow/sdk';

const client = createStudyFlowClient({
  baseUrl: 'http://localhost:3001',
  credentials: 'include', // session cookie; or pass getToken() for bearer auth
});

const me = await client.auth.me();
const page = await client.workspaces.list({ q: 'biology', limit: 20, offset: 0 });
const workspaces = page.items;

const member = await client.workspaces.addMember(workspaceId, {
  email: 'teammate@example.com',
  role: 'EDITOR',
});
await client.workspaces.updateMember(workspaceId, member.id, { role: 'ADMIN' });

const notes = await client.notes.list(workspaceId, {
  sort: 'updated_desc',
  q: 'ATP',
  limit: 50,
});
```

## Features

- Typed methods for health, auth, workspaces (including member management), collections, and notes (pagination, search, sorting), derived from `@studyflow/contracts`.
- `StudyFlowApiError` normalizes the unified error envelope (`code`, `status`, `retryable`, `details`, `requestId`) and network/timeout failures.
- Configurable `baseUrl`, `fetch`, `credentials`, bearer `getToken`, extra headers, and request timeout.
- Cookie (`credentials: 'include'`) and bearer token transports are both supported.

## Commands

```bash
pnpm --filter @studyflow/sdk build
pnpm --filter @studyflow/sdk typecheck
```
