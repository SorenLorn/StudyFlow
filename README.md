# StudyFlow

An open-source, cross-platform AI-powered learning workspace featuring intelligent knowledge management, RAG, AI agents, and personalized learning workflows.

[![License: AGPL-3.0](https://img.shields.io/badge/License-AGPL--3.0-blue.svg)](LICENSE)
[![Status: Phase 1](https://img.shields.io/badge/Status-Phase%201%20%C2%B7%20Workspace%20Foundation-blue.svg)](#project-status)

> **Project status:** This repository has completed **Phase 1 (Workspace Foundation and Web MVP)**. Implemented and locally verified: account sign-in, workspaces with role-checked membership, collections, versioned Markdown notes, a Next.js web shell, shared contracts/SDK/UI packages, and the NestJS + PostgreSQL API. Document ingestion, RAG, AI agents, personalized learning, Desktop, and Mobile clients remain **Planned** (Phase 2+). See [PHASE_1_REPORT.md](PHASE_1_REPORT.md) for verification details.

## Overview

StudyFlow is an independent, open-source design for an AI-native learning workbench. It aims to bring knowledge capture, document understanding, retrieval-augmented generation (RAG), agentic study assistance, and personalized learning workflows into one coherent cross-platform experience.

The project takes inspiration from the functional breadth of modern AI study workspaces, but its product architecture, data model, API contracts, code, and user interface are designed from scratch.

### Design Principles

- **Independent implementation** — original architecture, code, UI, and documentation; no code or assets copied from third-party products.
- **Cross-platform by design** — shared contracts and domain boundaries across Web, Desktop, and Mobile clients.
- **Knowledge-first** — notes, documents, and learning artifacts remain the source of truth; AI features cite and build on them.
- **Contract-first services** — NestJS and FastAPI communicate through versioned, schema-backed contracts.
- **Local-first friendly** — a future Desktop/Mobile sync model is a first-class architectural concern, not an afterthought.
- **Transparent roadmap** — planned work is clearly labeled as **Planned** until implemented and verified.

## Feature Roadmap

| Module                              | Description                                                                                            | Status                                                                                                                                   |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------- |
| **Knowledge Management**            | Workspaces, collections, Markdown notes, tags, backlinks, attachments, import/export.                  | **Partial (Phase 1)** — workspaces, collections, versioned Markdown notes; tags/backlinks/import/export planned                          |
| **Document Ingestion & RAG**        | Chunking, embeddings, hybrid retrieval (vector + keyword), citation-backed answers, re-indexing.       | Planned (Phase 2)                                                                                                                        |
| **AI Agents & Tutor**               | LangGraph-based study agents: explainer, Socratic tutor, quiz generator, reviewer, research assistant. | **Partial (S1 scaffolding)** — `/v1/runs` proxy + SSE, SDK SSE helper, and web chat shell; real AI service/LangGraph planned (Phase 2–3) |
| **Personalized Learning Workflows** | Study plans, spaced repetition scheduling, progress tracking, mastery analytics.                       | Planned (Phase 4)                                                                                                                        |
| **Cross-Platform Clients**          | Web (Next.js), Desktop (Tauri 2 + Rust), Mobile (React Native + Expo).                                 | Web shell + S1 chat route implemented; Desktop/Mobile planned (Phase 5)                                                                  |
| **Authentication & Workspaces**     | User accounts, workspace membership, roles, and secure session management.                             | **Partial (Phase 1)** — email/password accounts, opaque sessions, membership + roles (invitations and role management APIs planned)      |
| **Sync & Offline Support**          | Local persistence and conflict-aware synchronization for Desktop and Mobile.                           | Planned (Phase 5)                                                                                                                        |
| **Observability & Evaluation**      | Request tracing, AI run logs, retrieval evaluation hooks, usage analytics.                             | Partial — request IDs + structured access logs; OpenTelemetry/metrics/AI eval planned (Phase 6)                                          |

## Technical Architecture

StudyFlow is organized as a polyglot monorepo with clear service boundaries:

```mermaid
flowchart TB
    subgraph Clients["Clients"]
        Web["apps/web<br/>Next.js (Phase 1)"]
        Desktop["apps/desktop<br/>Tauri 2 + Rust (Planned)"]
        Mobile["apps/mobile<br/>React Native + Expo (Planned)"]
    end

    subgraph Shared["Shared Packages"]
        Contracts["packages/contracts<br/>OpenAPI / generated types (Phase 1)"]
        SDK["packages/sdk<br/>TypeScript SDK (Phase 1)"]
        UI["packages/ui<br/>Design tokens + primitives (Phase 1)"]
    end

    subgraph Services["Backend Services"]
        API["services/api<br/>NestJS (Phase 1)"]
        AI["services/ai<br/>FastAPI + LangGraph (Planned)"]
    end

    subgraph Data["Data & Infrastructure (Compose prepared)"]
        PG["PostgreSQL + Prisma"]
        Redis["Redis"]
        Vector["Qdrant / pgvector"]
        S3["MinIO (S3-compatible object storage)"]
    end

    Web --> API
    Desktop --> API
    Mobile --> API
    Web --> SDK
    Desktop --> SDK
    Mobile --> SDK
    SDK --> Contracts
    API --> Contracts
    AI -.->|"Pydantic mirror + contract fixtures"| Contracts
    API --> PG
    API --> Redis
    API --> S3
    API -->|"Internal HTTP / SSE"| AI
    AI --> Vector
    AI --> PG
    AI --> Redis
```

### Technology Stack

| Layer            | Technology                                | Status                                                            |
| ---------------- | ----------------------------------------- | ----------------------------------------------------------------- |
| Web client       | Next.js 16 + TypeScript + React 19        | Implemented (Phase 1 shell: auth, workspaces, collections, notes) |
| Desktop client   | Tauri 2 + Rust                            | Planned (Phase 5)                                                 |
| Mobile client    | React Native + Expo                       | Planned (Phase 5)                                                 |
| Core API         | NestJS 11 + PostgreSQL + Prisma 6         | Implemented (Phase 1)                                             |
| AI service       | Python + FastAPI + LangGraph              | Planned (Phase 2)                                                 |
| Vector retrieval | Qdrant (default) / pgvector (alternative) | Planned (Phase 2)                                                 |
| Infrastructure   | Docker Compose + Redis                    | Compose prepared; started and health-verified locally (Phase 1)   |

## Platform Support

| Platform                | Runtime                                           | Status                                            |
| ----------------------- | ------------------------------------------------- | ------------------------------------------------- |
| Web                     | Next.js (browser)                                 | Implemented (Phase 1)                             |
| Windows / macOS / Linux | Tauri 2 desktop shell with Rust core              | Planned (Phase 5)                                 |
| iOS / Android           | React Native + Expo                               | Planned (Phase 5)                                 |
| Local development       | Docker Compose (PostgreSQL, Redis, Qdrant, MinIO) | Verified locally — all services healthy (Phase 1) |

> Native Tauri and React Native toolchains are intentionally **not** containerized. Docker Compose covers backend infrastructure only.

## Repository Structure

```text
StudyFlow/
├── apps/
│   ├── web/                 # Next.js 16 web client (Phase 1: login, workspaces, notes editor)
│   ├── desktop/             # Tauri 2 + Rust desktop client (Planned)
│   └── mobile/              # React Native + Expo mobile client (Planned)
├── services/
│   ├── api/                 # NestJS API + Prisma schema/migrations + unit/e2e tests
│   └── ai/                  # FastAPI + LangGraph AI service (Planned)
├── packages/
│   ├── contracts/           # OpenAPI 3.1 spec + generated TypeScript types
│   ├── sdk/                 # TypeScript client SDK
│   └── ui/                  # Design tokens + accessible React primitives
├── infrastructure/
│   └── docker/              # Infrastructure Docker Compose stack
├── docs/                    # Architecture, roadmap, contracts, development guides, ADRs
│   └── adr/                 # Architecture Decision Records (ADR-0001 – ADR-0008)
├── scripts/                 # Repository maintenance and validation scripts
├── .github/
│   ├── workflows/           # Baseline CI workflow
│   ├── ISSUE_TEMPLATE/      # Bug and feature issue templates
│   ├── pull_request_template.md
│   └── CODEOWNERS           # Draft placeholder (accounts pending confirmation)
├── package.json             # Root pnpm tooling and workspace scripts
├── pnpm-workspace.yaml      # JS/TS workspace definition (excludes services/ai)
├── pnpm-lock.yaml           # Committed JS/TS lockfile
├── tsconfig.base.json       # Shared strict TypeScript configuration
├── eslint.config.mjs        # Shared ESLint flat config
├── .prettierrc.json         # Shared Prettier configuration
├── .editorconfig            # Editor defaults
├── .env.example             # Environment variable template
├── .gitignore               # Node template plus polyglot rules
├── SECURITY.md              # Security reporting policy
├── PHASE_0_2_REPORT.md      # Phase 0.2 report and verification results
├── PHASE_1_REPORT.md        # Phase 1 report and verification results
├── LICENSE                  # AGPL-3.0
└── README.md
```

## Getting Started

### Prerequisites

- Git
- Node.js `>=22.13.0` and pnpm `>=10` (pinned `10.34.10`)
- Docker Engine / Docker Desktop with Docker Compose v2 (infrastructure)
- Python 3.12+ and `uv` (planned for `services/ai`)
- Rust stable toolchain (planned for `apps/desktop`)
- Android Studio / Xcode (planned for `apps/mobile`)

### Quick Start (Phase 1: Local Development)

```bash
# 1. Clone the repository
git clone https://github.com/SorenLorn/StudyFlow.git
cd StudyFlow

# 2. Install all JS/TS workspace dependencies
pnpm install --frozen-lockfile

# 3. (Optional) create a local env file; development defaults match .env.example
cp .env.example .env            # PowerShell: Copy-Item .env.example .env

# 4. Start infrastructure (PostgreSQL, Redis, Qdrant, MinIO)
docker compose -f infrastructure/docker/docker-compose.yml --env-file .env up -d

# 5. Apply database migrations to PostgreSQL (localhost:5433)
pnpm --filter @studyflow/api exec prisma migrate deploy
#    (no .env file? pass DATABASE_URL=postgresql://studyflow:studyflow_dev@localhost:5433/studyflow)

# 6. Build shared packages once (contracts, sdk, ui)
pnpm run build:packages

# 7. Run the API and the web client in two terminals
pnpm dev:api                    # http://localhost:3001/v1
pnpm dev:web                    # http://localhost:3000
```

Open http://localhost:3000, create an account, create a workspace, and start writing notes.

### Verification and Tests

```bash
pnpm check                      # repository skeleton + workspace boundary checks
pnpm lint                       # ESLint
pnpm format:check               # Prettier
pnpm test:api                   # API unit tests + e2e tests (requires PostgreSQL on localhost:5433)
pnpm run build                  # contracts + sdk + ui + api + web
```

`pnpm test:api` creates and migrates a dedicated `studyflow_test` database automatically. See [PHASE_1_REPORT.md](PHASE_1_REPORT.md) for the latest verification results and known gaps.

## Documentation

- [Architecture](docs/ARCHITECTURE.md) — system overview, service boundaries, and data ownership.
- [Roadmap](docs/ROADMAP.md) — phased delivery plan and exit criteria.
- [API Contract](docs/API_CONTRACT.md) — NestJS ↔ FastAPI communication conventions; public spec in `packages/contracts/openapi/public.v1.yaml` (Phase 1 endpoints implemented; S0 contract-frozen Documents/Runs/Review endpoints are Planned).
- [Development Guide](docs/DEVELOPMENT.md) — local environment, Docker infrastructure, and startup workflow.
- [Contributing](docs/CONTRIBUTING.md) — collaboration model, review rules, and coding standards.
- [Documentation Index](docs/README.md) — all project documents.
- [Architecture Decision Records](docs/adr/README.md) — technical decisions (ADR-0001 through ADR-0008; ADR-0008 is Proposed).
- [Security Policy](SECURITY.md) — private vulnerability reporting.
- [Phase 0.2 Report](PHASE_0_2_REPORT.md) / [Phase 1 Report](PHASE_1_REPORT.md) — changes, verification results, and remaining risks.

## Contributing

StudyFlow is designed for close two-maintainer collaboration with room for community contributors. Please read [docs/CONTRIBUTING.md](docs/CONTRIBUTING.md) before opening a pull request.

## Project Status

| Area                                                             | Current State                                                                                                                                  |
| ---------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| GitHub repository & metadata                                     | Initialized                                                                                                                                    |
| Documentation and architecture docs                              | Updated for Phase 1, S0 contract freeze, and S1 scaffolding                                                                                    |
| ADR directory                                                    | ADR-0001 – ADR-0008 (ADR-0008 Proposed)                                                                                                        |
| pnpm workspace & shared TS/ESLint/Prettier config                | Initialized                                                                                                                                    |
| Repository skeleton & boundary check                             | Updated and verified (`pnpm check`)                                                                                                            |
| Infrastructure Docker Compose (PostgreSQL, Redis, Qdrant, MinIO) | Verified locally — all containers healthy                                                                                                      |
| `packages/contracts`, `packages/sdk`, `packages/ui`              | Implemented (Phase 1); S1 adds SDK documents/runs/review methods + SSE helper                                                                  |
| `services/api` (NestJS + Prisma)                                 | Implemented (Phase 1 + S1 + Phase 2 initial) — auth, workspaces, notes, `/v1/runs` proxy, document upload-slot/finalize/reindex/content/delete |
| `apps/web` (Next.js)                                             | Implemented (Phase 1 + S1) — login, workspaces, collections, Markdown note editor, chat route (`/workspaces/[id]/chat`)                        |
| Contract freeze (S0)                                             | Public `/v1` + `/internal/v1` contracts frozen on branch; ADR-0008 Proposed                                                                    |
| Automated tests                                                  | API unit (12) + e2e (26) + SDK (6) pass locally; web build passes; CI workflow updated (remote run pending)                                    |
| AI service, RAG, agents, Desktop, Mobile                         | Not started — Planned (Phase 2+)                                                                                                               |

## License

Licensed under the [GNU Affero General Public License v3.0](LICENSE) (AGPL-3.0).
