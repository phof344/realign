# Changelog

All notable changes to Re:Align are recorded here.
Format: [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) · Versioning: [SemVer](https://semver.org/).

## [Unreleased]

### Added
- Project roadmap (42 phases), product brief, success criteria, phase tracker (Phase 0).
- Windows dev environment and Tauri v2 + React hello-world (Phase 1).
- Phase 2 technical spikes: camera, MediaPipe pose, tray background running, overlay, fullscreen detection. Results in `docs/spikes.md`; harness kept at tag `spike-phase-2`.
- pnpm monorepo: `apps/desktop`, `apps/companion`, `packages/posture-core`, `packages/shared-types`, `packages/ui` (Phase 3).
- Strict shared TypeScript config, ESLint, Prettier, Vitest, `cargo fmt`/`clippy`/`test`, and GitHub Actions CI (Phase 3).
- Tailwind CSS v4 and shadcn/ui (Button, Card) in the desktop app (Phase 3).

### Changed
- Rust crate renamed from `desktop` to `realign` (binary is now `realign.exe`).
