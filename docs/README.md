# StudyFlow Documentation

StudyFlow has completed **Phase 1 (Workspace Foundation and Web MVP)** and has initial **S1 (Web vertical slice, AI-stubbed)** scaffolding: SDK runs/documents/review clients + SSE helper, API `/v1/runs` proxy with `ai_runs` persistence, and the Web chat route. Accounts, workspaces, collections, Markdown notes, the Next.js web shell, and the shared contracts/SDK/UI packages are implemented and verified locally; RAG, real AI agents, personalized learning, Desktop, and Mobile remain **Planned**. The **S0 contract freeze** (documents, agent runs, review, and `/internal/v1` paths/SSE events) is prepared on `docs/s0-contract-freeze`; ADR-0008 remains **Proposed** pending cross-approval. See [PHASE_1_REPORT.md](../PHASE_1_REPORT.md) for Phase 1 details.

| Document                                      | Purpose                                                                                                                                                   |
| --------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [ARCHITECTURE.md](ARCHITECTURE.md)            | System overview, service boundaries, communication patterns, data ownership, and planned request flows.                                                   |
| [ROADMAP.md](ROADMAP.md)                      | Phased delivery plan with scope and exit criteria.                                                                                                        |
| [CONTRIBUTING.md](CONTRIBUTING.md)            | Two-maintainer collaboration model, review rules, and contribution standards.                                                                             |
| [API_CONTRACT.md](API_CONTRACT.md)            | Communication contract between the NestJS API and the FastAPI AI service; S0-frozen `/internal/v1` paths and SSE events in §7–§8, open follow-ups in §12. |
| [DEVELOPMENT.md](DEVELOPMENT.md)              | Local prerequisites, pnpm tooling, Docker infrastructure, and verified Phase 1/S1 startup and test commands.                                              |
| [adr/README.md](adr/README.md)                | Architecture Decision Records index (ADR-0001 – ADR-0008; ADR-0008 is Proposed).                                                                          |
| [PHASE_0_2_REPORT.md](../PHASE_0_2_REPORT.md) | Phase 0.2 report: tooling, ADRs, Docker Compose, and collaboration assets.                                                                                |
| [PHASE_1_REPORT.md](../PHASE_1_REPORT.md)     | Phase 1 report: workspace foundation, web MVP, verification results, and remaining gaps.                                                                  |

## Document Conventions

- **Status labels** — `Done`, `In progress`, `Planned`, and `Decision needed` are used consistently across documents.
- **No premature claims** — a feature is never described as implemented unless code and verification exist in the repository. Items that could not be verified in the current environment are explicitly marked **Not verified**.
- **Contract-first** — the Phase 1 public API is specified in `packages/contracts/openapi/public.v1.yaml`; changes to service boundaries or payloads must update [API_CONTRACT.md](API_CONTRACT.md) and the schemas under `packages/contracts/`.
- **Architecture decisions** — significant structural choices are recorded as ADRs under `docs/adr/`.
