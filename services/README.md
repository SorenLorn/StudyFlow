# Services (`services/`)

> **Status:** Planned. No service code exists yet.

| Directory               | Target stack                 | Description                                 |
| ----------------------- | ---------------------------- | ------------------------------------------- |
| [`api/`](api/README.md) | NestJS + PostgreSQL + Prisma | Public API and system of record.            |
| [`ai/`](ai/README.md)   | Python + FastAPI + LangGraph | Internal AI orchestration, RAG, and agents. |

Communication rules are defined in [../docs/API_CONTRACT.md](../docs/API_CONTRACT.md).
