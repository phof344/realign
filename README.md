# Re:Align

AI posture companion for Windows. It watches your posture through the webcam with on-device AI and nudges you gently, without breaking your focus. It also reminds you about breaks, eye rest, stretching, and water.

- **Start here:** [leftoff/HANDOFF.md](leftoff/HANDOFF.md) (where building stopped, what's next) · [leftoff/SYSTEM.md](leftoff/SYSTEM.md) (how it's built) · [leftoff/USER-MANUAL.md](leftoff/USER-MANUAL.md) (how to use it)
- **Plan:** [ROADMAP.md](ROADMAP.md) (42 phases, with per-phase status notes)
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

## Prerequisites (Windows 10 or 11)

Re:Align is a desktop app for Windows. You do **not** need Visual Studio, admin rights, or a
Supabase account to run it locally.

| Tool | Version | Why / how |
|---|---|---|
| Node.js | 22 LTS recommended (20.19+ works) | Builds the React UI. `winget install OpenJS.NodeJS.LTS` |
| pnpm | 9.x | Installs the monorepo. `npm install -g pnpm@9` |
| Rust | stable, MSVC toolchain | Builds the Tauri desktop shell. `winget install Rustlang.Rustup` |
| MSVC Build Tools | 2022, C++ tools + Windows SDK | Rust's linker on Windows. Command below |
| WebView2 | evergreen | Renders the app. Preinstalled on Windows 11; Windows 10 may prompt |
| Git | any recent | To clone the repo |

Install the C++ Build Tools from PowerShell (one UAC prompt, no installer window):

```powershell
winget install --id Microsoft.VisualStudio.2022.BuildTools -e --override "--quiet --norestart --add Microsoft.VisualStudio.Component.VC.Tools.x86.x64 --add Microsoft.VisualStudio.Component.Windows11SDK.26100"
```

After installing tools, **close and reopen PowerShell** so `node`, `pnpm`, `cargo` and `rustc` are
found.

## Run it step by step (first time)

1. **Open PowerShell** and check the tools are available:

   ```powershell
   node -v      # v22.x or v20.19+
   pnpm -v      # 9.x
   rustc -V     # stable
   cargo -V
   ```

   If any command is "not recognized", install that tool above and reopen the terminal.

2. **Clone the repository and enter it:**

   ```powershell
   git clone https://github.com/alchemistUser/realign.git
   cd realign
   ```

   If you already have the folder, just `cd` into it.

3. **Install the JavaScript dependencies:**

   ```powershell
   pnpm install
   ```

4. **Optional: connect Supabase.** Skip this to use Re:Align fully offline (accounts and sync stay
   disabled). To enable them, copy the example file and fill in the project URL and **anon** key:

   ```powershell
   Copy-Item apps\desktop\.env.example apps\desktop\.env.local
   notepad apps\desktop\.env.local
   ```

   Put the values in `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`. Never put the
   `service_role` key in the app. The file is git-ignored.

5. **Start the app:**

   ```powershell
   pnpm dev
   ```

   The first run downloads the MediaPipe model/WASM and compiles the Rust side; expect about
   **3–5 minutes**. Later runs start in seconds. Leave the terminal open while you use the app.

6. **Finish the in-app setup:** allow camera access, complete the framing check and calibration,
   and leave **Start at login** on or off as you prefer. Re:Align keeps running in the system tray
   after you close the window; use the tray menu to quit.

7. **Stop the app:** close the window to hide it in the tray, or choose **Quit** from the tray. In
   the terminal, press `Ctrl+C` to stop the dev server.

### Make an installer (optional)

```powershell
pnpm build
```

The installer appears at
`apps\desktop\src-tauri\target\release\bundle\nsis\ReAlign_0.1.0_x64-setup.exe`.

The build also creates updater artifacts, so it needs the project's updater signing key. If you
only want to try the app, use `pnpm dev` instead. Team members with the key can run:

```powershell
$env:TAURI_SIGNING_PRIVATE_KEY = Get-Content -Raw "$HOME\.tauri\realign-updater.key"
pnpm build
```

### Run the phone companion

The companion PWA is still a placeholder until Phase 32, but its dev server works:

```powershell
pnpm dev:companion
```

Open the printed URL (port 5174). Camera access on a phone requires HTTPS, so this is local-only
for now.

## Common problems

| Problem | Fix |
|---|---|
| `pnpm` is not recognized | `npm install -g pnpm@9`, then reopen PowerShell |
| `link.exe not found` or Rust link errors | Install the MSVC Build Tools command above, then reopen PowerShell |
| The first `pnpm dev` seems stuck | Rust is compiling; wait 3–5 minutes. Later runs are fast |
| Build fails with "no private key" | You ran `pnpm build` without the updater key. Use `pnpm dev`, or set `TAURI_SIGNING_PRIVATE_KEY` |
| Camera says paused or unavailable | Close Zoom/Meet/Camera, then check Windows Settings › Privacy & security › Camera › let desktop apps use it |
| Accounts are unavailable | Add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` to `apps\desktop\.env.local` and restart |
| Port 1420 is already in use | Stop the other dev server or close the old Re:Align window |
| The window disappeared | It hides in the system tray on close; click the tray icon or choose **Open Re:Align** |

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
