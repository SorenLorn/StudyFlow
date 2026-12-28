# StudyFlow Desktop (`apps/desktop`)

> **Status:** Planned — Phase 4. This directory is a placeholder; no Tauri or Rust project has been initialized yet.

## Target Stack

- Tauri 2 shell
- Rust core for native commands
- Frontend consuming `packages/sdk` and `packages/ui`

## Planned Responsibilities

- Cross-platform desktop windowing (Windows, macOS, Linux)
- Secure local credential storage
- Local file import/export for learning materials
- Local cache and offline-capable note editing
- Background sync with conflict resolution

Native Tauri/Rust toolchains run on the host and are intentionally not containerized. Setup instructions will be added in [../../docs/DEVELOPMENT.md](../../docs/DEVELOPMENT.md) when Phase 4 begins.
