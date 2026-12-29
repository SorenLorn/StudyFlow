# StudyFlow AI Service (`services/ai`)

> **Status:** Planned — Phase 2. This directory is a placeholder; no FastAPI project or dependencies have been initialized yet. Dependency management will use `uv` (`pyproject.toml` + committed `uv.lock`), independent of pnpm — see [ADR-0002](../../docs/adr/ADR-0002-python-dependency-management.md).

## Target Stack

- Python 3.12+ + FastAPI
- LangGraph for agent orchestration
- Qdrant (default) or pgvector for vector retrieval
- Redis / PostgreSQL for run state and checkpoints

## Planned Responsibilities

- Document chunking, embedding, and idempotent indexing
- Retrieval orchestration with citation metadata
- LangGraph agent graphs (tutor, explainer, quiz generator, reviewer)
- Internal `/internal/v1` API protected by internal service authentication
- Streaming SSE events for agent runs per [../../docs/API_CONTRACT.md](../../docs/API_CONTRACT.md)

This service is internal-only and never exposed directly to clients. Bootstrap instructions will be added when Phase 2 begins.
