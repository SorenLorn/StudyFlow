# StudyFlow Documentation

StudyFlow is currently in **Phase 0 (Foundation)**. All product modules are **Planned**; these documents define the target architecture, collaboration rules, and service boundaries before implementation begins.

| Document | Purpose |
| --- | --- |
| [ARCHITECTURE.md](ARCHITECTURE.md) | System overview, service boundaries, data ownership, and planned request flows. |
| [ROADMAP.md](ROADMAP.md) | Phased delivery plan with scope and exit criteria. |
| [CONTRIBUTING.md](CONTRIBUTING.md) | Two-maintainer collaboration model, review rules, and contribution standards. |
| [API_CONTRACT.md](API_CONTRACT.md) | Communication contract between the NestJS API and the FastAPI AI service. |
| [DEVELOPMENT.md](DEVELOPMENT.md) | Local prerequisites, Docker infrastructure, and planned startup workflow. |

## Document Conventions

- **Status labels** — `Done`, `In progress`, `Planned`, and `Decision needed` are used consistently across documents.
- **No premature claims** — a feature is never described as implemented unless code and verification exist in the repository.
- **Contract-first** — changes to service boundaries or payloads must update [API_CONTRACT.md](API_CONTRACT.md) and, once created, the schemas under `packages/contracts/`.
- **Architecture decisions** — significant structural choices should be recorded as short ADRs under `docs/adr/` when Phase 1 begins.
