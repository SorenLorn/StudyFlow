# StudyFlow Security Policy

## Supported Versions

StudyFlow is in early development (Phase 0/1). Security fixes are applied to the `main` branch only until a versioned release policy is established.

| Version              | Supported          |
| -------------------- | ------------------ |
| `main` (pre-release) | Yes                |
| Released tags        | Not yet applicable |

## Reporting a Vulnerability

**Do not report security vulnerabilities through public GitHub issues, discussions, or pull requests.**

Please report vulnerabilities privately using GitHub's private vulnerability reporting:

1. Open the repository's **Security** tab: https://github.com/SorenLorn/StudyFlow/security
2. Select **Report a vulnerability** (GitHub Security Advisory).
3. Include:
   - affected component/version (`main` commit if possible),
   - steps to reproduce or proof of concept,
   - potential impact and any suggested fix,
   - your preferred contact information.

If private vulnerability reporting is unavailable, contact the repository maintainers through their GitHub profiles listed in [CODEOWNERS](../.github/CODEOWNERS) once configured.

## What to Expect

- Acknowledgement of the report as soon as practical.
- Triage and an initial assessment, with follow-up questions if needed.
- A fix coordinated through a private advisory and disclosure after a fix is available.
- Credit in the advisory unless you prefer to remain anonymous.

## Scope and Local Development Notes

- StudyFlow stores configuration in `.env` files that must never be committed. Use `.env.example` for shared defaults and generate strong secrets for any non-local environment.
- Local infrastructure services (PostgreSQL, Redis, Qdrant, MinIO) use development-only default credentials and bind to localhost ports; do not expose them to untrusted networks.
- The internal AI service uses `INTERNAL_SERVICE_TOKEN` for development; production requires stronger service-to-service authentication (Planned).
- Do not test against other users' accounts, data, or production services you do not own.

## Dependency and Supply-Chain Security

- Lockfiles (`pnpm-lock.yaml`, and `services/ai/uv.lock` once created) are committed.
- Dependency update automation and vulnerability scanning are **Planned** for later phases.
- GitHub Actions use pinned major versions of official actions; permissions are minimized to `contents: read` in the baseline CI workflow.
