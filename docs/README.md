# StudyFlow Documentation

StudyFlow is currently in **Phase 1 (Workspace Foundation and Web MVP)**. Accounts, workspaces, collections, Markdown notes, the Next.js web shell, and the shared contracts/SDK/UI packages are implemented and verified locally; RAG, AI agents, personalized learning, Desktop, and Mobile remain **Planned**. See [PHASE_1_REPORT.md](../PHASE_1_REPORT.md) for what was built, what was verified, and what is still open.

| Document                                      | Purpose                                                                                                          |
| --------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| [ARCHITECTURE.md](ARCHITECTURE.md)            | System overview, service boundaries, communication patterns, data ownership, and planned request flows.          |
| [ROADMAP.md](ROADMAP.md)                      | Phased delivery plan with scope and exit criteria.                                                               |
| [CONTRIBUTING.md](CONTRIBUTING.md)            | Two-maintainer collaboration model, review rules, and contribution standards.                                    |
| [API_CONTRACT.md](API_CONTRACT.md)            | Communication contract between the NestJS API and the FastAPI AI service, including REST/SSE/WebSocket guidance. |
| [DEVELOPMENT.md](DEVELOPMENT.md)              | Local prerequisites, pnpm tooling, Docker infrastructure, and verified Phase 1 startup workflow.                 |
| [adr/README.md](adr/README.md)                | Architecture Decision Records index (ADR-0001 – ADR-0008; ADR-0008 is Proposed).                                 |
| [PHASE_0_2_REPORT.md](../PHASE_0_2_REPORT.md) | Phase 0.2 report: tooling, ADRs, Docker Compose, and collaboration assets.                                       |
| [PHASE_1_REPORT.md](../PHASE_1_REPORT.md)     | Phase 1 report: workspace foundation, web MVP, verification results, and remaining gaps.                         |

## Document Conventions

- **Status labels** — `Done`, `In progress`, `Planned`, and `Decision needed` are used consistently across documents.
- **No premature claims** — a feature is never described as implemented unless code and verification exist in the repository. Items that could not be verified in the current environment are explicitly marked **Not verified**.
- **Contract-first** — the Phase 1 public API is specified in `packages/contracts/openapi/public.v1.yaml`; changes to service boundaries or payloads must update [API_CONTRACT.md](API_CONTRACT.md) and the schemas under `packages/contracts/`.
- **Architecture decisions** — significant structural choices are recorded as ADRs under `docs/adr/`.
