# StudyFlow

An open-source, cross-platform AI-powered learning workspace featuring intelligent knowledge management, RAG, AI agents, and personalized learning workflows.

[![License: AGPL-3.0](https://img.shields.io/badge/License-AGPL--3.0-blue.svg)](LICENSE)
[![Status: Planning / Scaffolding](https://img.shields.io/badge/Status-Planning%20%2F%20Scaffolding-orange.svg)](#project-status)

> **Project status:** This repository is in **Phase 0.2 (Engineering Infrastructure & Architecture Readiness)**. It contains the repository scaffold, pnpm workspace and shared JS/TS tooling configuration, architecture documentation and ADRs, an infrastructure-only Docker Compose setup (PostgreSQL, Redis, Qdrant, MinIO), GitHub collaboration templates, and baseline CI checks. **No product features are implemented yet.** Every product module below is marked **Planned** unless explicitly stated otherwise. See [PHASE_0_2_REPORT.md](PHASE_0_2_REPORT.md) for verification details.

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

All modules below are **Planned** at the current stage.

| Module                              | Description                                                                                               | Status  |
| ----------------------------------- | --------------------------------------------------------------------------------------------------------- | ------- |
| **Knowledge Management**            | Workspaces, collections, Markdown/MDX notes, rich documents, tags, backlinks, attachments, import/export. | Planned |
| **Document Ingestion & RAG**        | Chunking, embeddings, hybrid retrieval (vector + keyword), citation-backed answers, re-indexing.          | Planned |
| **AI Agents & Tutor**               | LangGraph-based study agents: explainer, Socratic tutor, quiz generator, reviewer, research assistant.    | Planned |
| **Personalized Learning Workflows** | Study plans, spaced repetition scheduling, progress tracking, mastery analytics.                          | Planned |
| **Cross-Platform Clients**          | Web (Next.js), Desktop (Tauri 2 + Rust), Mobile (React Native + Expo).                                    | Planned |
| **Authentication & Workspaces**     | User accounts, workspace membership, roles, and secure session management.                                | Planned |
| **Sync & Offline Support**          | Local persistence and conflict-aware synchronization for Desktop and Mobile.                              | Planned |
| **Observability & Evaluation**      | Request tracing, AI run logs, retrieval evaluation hooks, usage analytics.                                | Planned |

## Technical Architecture

StudyFlow is organized as a polyglot monorepo with clear service boundaries:

```mermaid
flowchart TB
    subgraph Clients["Clients (Planned)"]
        Web["apps/web<br/>Next.js"]
        Desktop["apps/desktop<br/>Tauri 2 + Rust"]
        Mobile["apps/mobile<br/>React Native + Expo"]
    end

    subgraph Shared["Shared Packages (Planned)"]
        Contracts["packages/contracts<br/>OpenAPI / JSON Schema"]
        SDK["packages/sdk<br/>TypeScript SDK"]
        UI["packages/ui<br/>Shared UI Kit"]
    end

    subgraph Services["Backend Services (Planned)"]
        API["services/api<br/>NestJS"]
        AI["services/ai<br/>FastAPI + LangGraph"]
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
    AI --> Contracts
    API --> PG
    API --> Redis
    API --> S3
    API -->|"Internal HTTP / SSE"| AI
    AI --> Vector
    AI --> PG
    AI --> Redis
```

### Technology Stack

| Layer            | Technology                                | Status                                            |
| ---------------- | ----------------------------------------- | ------------------------------------------------- |
| Web client       | Next.js + TypeScript + React              | Planned                                           |
| Desktop client   | Tauri 2 + Rust                            | Planned                                           |
| Mobile client    | React Native + Expo                       | Planned                                           |
| Core API         | NestJS + PostgreSQL + Prisma              | Planned                                           |
| AI service       | Python + FastAPI + LangGraph              | Planned                                           |
| Vector retrieval | Qdrant (default) / pgvector (alternative) | Planned                                           |
| Infrastructure   | Docker Compose + Redis                    | Compose draft prepared (startup not yet verified) |

## Platform Support

| Platform                | Planned Runtime                                   | Status                                            |
| ----------------------- | ------------------------------------------------- | ------------------------------------------------- |
| Web                     | Next.js (browser)                                 | Planned                                           |
| Windows / macOS / Linux | Tauri 2 desktop shell with Rust core              | Planned                                           |
| iOS / Android           | React Native + Expo                               | Planned                                           |
| Local development       | Docker Compose (PostgreSQL, Redis, Qdrant, MinIO) | Configuration prepared (startup not yet verified) |

> Native Tauri and React Native toolchains are intentionally **not** containerized. Docker Compose covers backend infrastructure only.

## Repository Structure

```text
StudyFlow/
├── apps/
│   ├── web/                 # Next.js web client (Planned)
│   ├── desktop/             # Tauri 2 + Rust desktop client (Planned)
│   └── mobile/              # React Native + Expo mobile client (Planned)
├── services/
│   ├── api/                 # NestJS API service (Planned)
│   └── ai/                  # FastAPI + LangGraph AI service (Planned)
├── packages/
│   ├── contracts/           # Shared API/event schemas (Planned)
│   ├── sdk/                 # TypeScript client SDK (Planned)
│   └── ui/                  # Shared UI components and tokens (Planned)
├── infrastructure/
│   └── docker/              # Infrastructure Docker Compose stack
├── docs/                    # Architecture, roadmap, contracts, development guides, ADRs
│   └── adr/                 # Architecture Decision Records
├── scripts/                 # Repository maintenance and validation scripts
├── .github/
│   ├── workflows/           # Baseline CI workflow
│   ├── ISSUE_TEMPLATE/      # Bug and feature issue templates
│   ├── pull_request_template.md
│   └── CODEOWNERS           # Draft placeholder (accounts pending confirmation)
├── package.json             # Root pnpm tooling scripts and devDependencies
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
├── LICENSE                  # AGPL-3.0
└── README.md
```

## Getting Started

### Prerequisites

- Git
- Node.js `>=22.13.0` and pnpm `>=10` (root tooling and JS/TS workspaces)
- Docker Engine / Docker Desktop with Docker Compose v2 (infrastructure; not installed in the Phase 0.2 verification environment)
- Python 3.12+ and `uv` (planned for `services/ai`; `uv` is the chosen dependency manager, not yet installed/verified in Phase 0.2)
- Rust stable toolchain (planned for `apps/desktop`)
- Android Studio / Xcode (planned for `apps/mobile`)

### Quick Start (Tooling and Infrastructure)

```bash
# 1. Clone the repository
git clone https://github.com/SorenLorn/StudyFlow.git
cd StudyFlow

# 2. Install root JS/TS tooling (pnpm workspace)
pnpm install --frozen-lockfile

# 3. Create your local environment file
cp .env.example .env            # PowerShell: Copy-Item .env.example .env

# 4. Validate repository skeleton, workspace boundaries, lint, and formatting
pnpm check
pnpm lint
pnpm format:check

# 5. Start infrastructure only (PostgreSQL, Redis, Qdrant, MinIO)
docker compose -f infrastructure/docker/docker-compose.yml --env-file .env up -d

# 6. Inspect service health
docker compose -f infrastructure/docker/docker-compose.yml ps
```

Application workspaces under `apps/` and `services/` do not boot yet. Their startup commands will be documented in [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md) as each phase lands. The Docker Compose file has been syntax-checked but container startup has not yet been verified; see [PHASE_0_2_REPORT.md](PHASE_0_2_REPORT.md).

## Documentation

- [Architecture](docs/ARCHITECTURE.md) — system overview, service boundaries, and data ownership.
- [Roadmap](docs/ROADMAP.md) — phased delivery plan and exit criteria.
- [API Contract](docs/API_CONTRACT.md) — NestJS ↔ FastAPI communication conventions.
- [Development Guide](docs/DEVELOPMENT.md) — local environment, Docker infrastructure, and startup workflow.
- [Contributing](docs/CONTRIBUTING.md) — collaboration model, review rules, and coding standards.
- [Documentation Index](docs/README.md) — all project documents.
- [Architecture Decision Records](docs/adr/README.md) — accepted technical decisions (ADR-0001 through ADR-0005).
- [Security Policy](SECURITY.md) — private vulnerability reporting.
- [Phase 0.2 Report](PHASE_0_2_REPORT.md) — changes, verification results, and remaining risks.

## Contributing

StudyFlow is designed for close two-maintainer collaboration with room for community contributors. Please read [docs/CONTRIBUTING.md](docs/CONTRIBUTING.md) before opening a pull request.

## Project Status

| Area                                                             | Current State                                                  |
| ---------------------------------------------------------------- | -------------------------------------------------------------- |
| GitHub repository & metadata                                     | Initialized                                                    |
| Documentation and architecture docs                              | Updated for Phase 0.2 (draft v0.2)                             |
| ADR directory                                                    | Initialized (ADR-0001 – ADR-0005)                              |
| pnpm workspace & shared TS/ESLint/Prettier config                | Initialized (root tooling installed and lockfile committed)    |
| Repository skeleton & boundary check                             | Initialized (`pnpm check` verified locally)                    |
| Infrastructure Docker Compose (PostgreSQL, Redis, Qdrant, MinIO) | Prepared (YAML syntax checked; container startup not verified) |
| GitHub templates, SECURITY, draft CODEOWNERS                     | Added                                                          |
| Baseline CI workflow                                             | Updated (skeleton, boundaries, lint, format checks)            |
| Application code                                                 | Not started — Planned                                          |

## License

Licensed under the [GNU Affero General Public License v3.0](LICENSE) (AGPL-3.0).
