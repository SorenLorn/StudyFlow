# StudyFlow Core API (`services/api`)

> **Status:** Planned — Phase 1. This directory is a placeholder; no NestJS project or dependencies have been initialized yet.

## Target Stack

- NestJS + TypeScript
- PostgreSQL + Prisma
- Redis for caching, sessions, and queues
- S3-compatible object storage (MinIO locally) for uploaded files and attachments; metadata stays in PostgreSQL
- Calls `services/ai` over the internal contract in [../../docs/API_CONTRACT.md](../../docs/API_CONTRACT.md)

## Planned Responsibilities

- Public `/v1` REST and streaming API
- Authentication, authorization, and workspace membership enforcement
- System-of-record persistence: users, workspaces, collections, documents, notes, learning plans, review schedules, AI run metadata
- Orchestration and validation of internal AI service calls
- Database migrations and schema ownership via Prisma

Bootstrap instructions will be added when Phase 1 begins.
