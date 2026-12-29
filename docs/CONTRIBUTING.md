# Contributing to StudyFlow

Thank you for your interest in StudyFlow. The project has completed Phase 1 (Workspace Foundation and Web MVP) and is preparing the S0 contract freeze (ADR-0008 Proposed, pending cross-approval). Contribution rules are intentionally lightweight but strict about quality and coordination.

## 1. Collaboration Model (Two Maintainers)

StudyFlow is initially maintained by two core maintainers working in parallel on a shared monorepo. To keep changes safe and easy to review:

- **No direct pushes to `main`.** All changes go through a pull request (PR), including maintainer changes.
- **Cross-review is required.** The author of a PR cannot approve or merge it alone; the other maintainer must review and approve.
- **Small, focused PRs.** Prefer one logical change per PR (for example, one contract update or one service bootstrap). Split large work into stacked or sequential PRs.
- **Claim work before starting.** Open or comment on an issue describing the scope, affected paths, and planned approach before writing significant code, to prevent overlapping edits.
- **File ownership is by service boundary, not exclusive.** Coordinate in the issue/PR when a change spans `services/api`, `services/ai`, and `packages/contracts`.
- **Unavailability rule.** If the other maintainer is unreachable, non-urgent PRs wait. For urgent breakage on `main`, either maintainer may revert the offending change and must request a follow-up review within one working day.
- **Architecture decisions.** Changes to service boundaries, data ownership, auth, or storage require a short ADR in [`docs/adr/`](adr/README.md) and agreement from both maintainers.
- **Community contributions.** External PRs require at least one maintainer approval and follow the same checks and conventions.

### Suggested Workflow

```text
Issue (scope + acceptance criteria)
   -> Branch: feat|fix|docs|chore/<short-description>
   -> Focused commits
   -> Pull request (template with summary, verification, and planned/implemented status)
   -> Review by the other maintainer
   -> Squash merge to main
```

## 2. Branch Naming and Commits

Use short descriptive branch names:

- `feat/<topic>` — new capability
- `fix/<topic>` — bug fix
- `docs/<topic>` — documentation only
- `chore/<topic>` — tooling, CI, dependencies
- `refactor/<topic>` — behavior-preserving restructuring

Commit messages follow Conventional Commits:

```text
feat(api): add workspace health endpoint
fix(ai): handle empty retrieval result
docs(architecture): clarify vector store ownership
chore(ci): add markdown link check
```

Keep commits buildable when possible and avoid mixing unrelated formatting changes with logic changes.

## 3. Status Honesty

The project distinguishes clearly between planned and implemented work:

- Do not describe unimplemented features as done in README, docs, issues, or PR descriptions.
- Mark new modules and endpoints as **Planned** until code and verification exist.
- When implementing a planned item, update the relevant docs and roadmap status in the same PR.

## 4. Coding Standards (Target)

These standards apply as each workspace is bootstrapped in Phase 1+:

### TypeScript (apps/web, apps/desktop frontend, services/api, packages/*)

- Strict TypeScript (`strict: true`); avoid `any` unless justified.
- Shared types must come from `packages/contracts` or `packages/sdk` rather than being duplicated.
- Shared compiler settings live in `tsconfig.base.json`; workspace configs extend it.
- Follow the root `eslint.config.mjs` (ESLint flat config) and `.prettierrc.json`; run `pnpm lint` and `pnpm format:check`.
- Keep React components accessible (semantic HTML, keyboard navigation, focus states).

### Python (services/ai)

- Python 3.12+, type hints required for public functions.
- Managed independently with `uv` (`services/ai/pyproject.toml`, committed `services/ai/uv.lock`); do **not** add Python packages to pnpm. See [ADR-0002](adr/ADR-0002-python-dependency-management.md).
- Formatting and linting with Ruff; static typing with mypy or pyright (to be configured in Phase 2).
- Pydantic models for request/response boundaries.
- Avoid blocking the event loop in async endpoints.

### Rust (apps/desktop)

- `rustfmt` formatting and `cargo clippy -- -D warnings` once the crate exists.
- Keep Tauri commands minimal, validated, and documented.

### Contracts & Data

- Contract changes are backward compatible within a major API version unless explicitly approved by both maintainers.
- Prisma migrations are reviewed and never edited after being merged.
- Do not commit secrets, API keys, or `.env` files.

## 5. Testing Expectations

- **Docs-only changes:** run `pnpm check`, `pnpm lint`, and `pnpm format:check`.
- **Code changes (from Phase 1):** add or update unit tests for changed logic and run the relevant workspace checks before requesting review.
- **Contract changes:** update schema files and both consumer sides (NestJS and FastAPI) or land them in a coordinated sequence.
- **Infrastructure changes:** document verification steps in the PR (for example, `docker compose config` and a smoke start).
- Do not claim tests passed unless they were actually run and their output was observed. Record unverified items explicitly.

## 6. Documentation

- User-facing and project documentation is written in English.
- Code comments may be in English; keep them concise and focused on why, not what.
- Update `README.md`, `docs/ARCHITECTURE.md`, `docs/API_CONTRACT.md`, and `docs/ROADMAP.md` when behavior, boundaries, or status change.
- Use relative links so they work on GitHub and in local editors.

## 7. Pull Request Checklist

- [ ] Scope is focused and linked to an issue.
- [ ] Planned vs. implemented status is clearly stated.
- [ ] Documentation updated where needed.
- [ ] `pnpm check` (skeleton + workspace boundary checks)
- [ ] `pnpm lint`
- [ ] `pnpm format:check`
- [ ] Workspace tests (list command below, once available)
- [ ] No secrets, large binaries, or generated artifacts committed
- [ ] Reviewed by the other maintainer (or a maintainer for community PRs)

## 8. Reporting Security Issues

Please do not open a public issue for security vulnerabilities. Follow [SECURITY.md](../SECURITY.md) and report privately through GitHub Security Advisories (repository **Security** tab). Include reproduction details and impact.

## 9. License

By contributing to StudyFlow, you agree that your contributions will be licensed under the GNU Affero General Public License v3.0 (AGPL-3.0), as described in [LICENSE](../LICENSE).
