# Re:Align

AI posture companion for Windows. It watches your posture through the webcam with on-device AI and nudges you gently, without breaking your focus. It also reminds you about breaks, eye rest, stretching, and water.

- **Start here:** [leftoff/HANDOFF.md](leftoff/HANDOFF.md) (where building stopped, what's next) · [leftoff/SYSTEM.md](leftoff/SYSTEM.md) (how it's built) · [leftoff/USER-MANUAL.md](leftoff/USER-MANUAL.md) (how to use it)
- **Plan:** [ROADMAP.md](ROADMAP.md) (42 phases), progress tracked in [docs/phase-tracker.csv](docs/phase-tracker.csv)
- **Product:** [docs/product-brief.md](docs/product-brief.md) · [docs/success-criteria.md](docs/success-criteria.md)
- **Tech de-risking:** [docs/spikes.md](docs/spikes.md)

## Repository layout

```
apps/
  desktop/        Tauri v2 app — Rust core (src-tauri/) + React/TypeScript UI (src/)
  companion/      Phone companion PWA (placeholder until Phase 32)
packages/
  posture-core/   Pure TypeScript posture maths (metrics, classifier) — shared by both apps
  shared-types/   Types shared across apps and packages
  ui/             Shared design tokens (Tailwind v4 theme)
docs/             Product docs and spike results
leftoff/          System docs, user manual and handoff (where building stopped)
spikes/           Phase 2 measurement scripts (harness lives at git tag `spike-phase-2`)
```

## Prerequisites (Windows)

| Tool | Version | Notes |
|---|---|---|
| Node.js | ≥ 20.19 | `winget install OpenJS.NodeJS.LTS` |
| pnpm | 9.x | `npm i -g pnpm@9` |
| Rust | stable (MSVC) | `winget install Rustlang.Rustup` |
| MSVC Build Tools | 2022, C++ tools + Windows SDK | No Visual Studio IDE needed. See below |
| WebView2 | evergreen | Preinstalled on Windows 11 |

Install the C++ Build Tools from the terminal (one UAC prompt, no installer window):

```powershell
winget install --id Microsoft.VisualStudio.2022.BuildTools -e --override "--quiet --norestart --add Microsoft.VisualStudio.Component.VC.Tools.x86.x64 --add Microsoft.VisualStudio.Component.Windows11SDK.26100"
```

## Getting started

```bash
pnpm install
pnpm dev            # runs the desktop app (Vite + Tauri)
```

The first `pnpm dev` compiles the Rust side, which takes about 3 minutes. Later runs are fast.

## Scripts (run from the repo root)

| Script | What it does |
|---|---|
| `pnpm dev` | Desktop app in dev mode |
| `pnpm dev:companion` | Companion PWA dev server (port 5174) |
| `pnpm build` | Release build of the desktop app with installer |
| `pnpm lint` | ESLint over all TypeScript |
| `pnpm format` / `format:check` | Prettier write / check |
| `pnpm typecheck` | `tsc` in every package |
| `pnpm test` | Vitest |
| `pnpm rust:fmt` / `rust:lint` / `rust:test` | `cargo fmt --check` / `clippy -D warnings` / `cargo test` |
| `pnpm check` | Everything above that CI runs |

CI ([.github/workflows/ci.yml](.github/workflows/ci.yml)) runs the TypeScript checks on Linux, and the Rust checks plus a debug Tauri build on Windows, for every push to `main` and every pull request.

## Conventions

- **Commits** follow [Conventional Commits](https://www.conventionalcommits.org/): `feat:`, `fix:`, `docs:`, `chore:`, `refactor:`, `test:`, `ci:`, `spike:`, with an optional scope such as `feat(desktop): …` or `fix(posture-core): …`.
- **Changelog**: add a line under *Unreleased* in [CHANGELOG.md](CHANGELOG.md) for anything user-visible.
- **TypeScript** is strict. Shared packages are consumed as source (no build step) through `workspace:*`.
- **Tauri commands that create windows must be `async`.** Sync ones deadlock on Windows (see docs/spikes.md).
- **shadcn/ui**: add components with `npx shadcn@latest add <name>` in `apps/desktop`. The CLI currently mis-resolves the `@/lib/utils` alias and writes `from "cn"`. Change it to `from "@/lib/utils"` and remove the `cn` npm package if it gets installed.
- **Private files**: `docs/alpha-testers.md` holds tester contacts and is git-ignored.
