# StudyFlow Documentation

StudyFlow is currently in **Phase 0.2 (Engineering Infrastructure & Architecture Readiness)**. All product modules are **Planned**; these documents define the target architecture, collaboration rules, service boundaries, and tooling ownership before implementation begins.

| Document                           | Purpose                                                                                                          |
| ---------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| [ARCHITECTURE.md](ARCHITECTURE.md) | System overview, service boundaries, communication patterns, data ownership, and planned request flows.          |
| [ROADMAP.md](ROADMAP.md)           | Phased delivery plan with scope and exit criteria.                                                               |
| [CONTRIBUTING.md](CONTRIBUTING.md) | Two-maintainer collaboration model, review rules, and contribution standards.                                    |
| [API_CONTRACT.md](API_CONTRACT.md) | Communication contract between the NestJS API and the FastAPI AI service, including REST/SSE/WebSocket guidance. |
| [DEVELOPMENT.md](DEVELOPMENT.md)   | Local prerequisites, pnpm tooling, Docker infrastructure, and planned startup workflow.                          |
| [adr/README.md](adr/README.md)     | Architecture Decision Records index (ADR-0001 – ADR-0005).                                                       |

## Document Conventions

- **Status labels** — `Done`, `In progress`, `Planned`, and `Decision needed` are used consistently across documents.
- **No premature claims** — a feature is never described as implemented unless code and verification exist in the repository. Items that could not be verified in the current environment (for example Docker container startup in Phase 0.2) are explicitly marked **Not verified**.
- **Contract-first** — changes to service boundaries or payloads must update [API_CONTRACT.md](API_CONTRACT.md) and, once created, the schemas under `packages/contracts/`.
- **Architecture decisions** — significant structural choices are recorded as ADRs under `docs/adr/`.
