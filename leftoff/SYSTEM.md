# Re:Align — System Documentation

*State as of 2026-10-22, after Phase 31.*

This is the technical reference for how Re:Align is built and what state each part is in. For
using the app, see [USER-MANUAL.md](USER-MANUAL.md). For where development stopped and what to do
next, see [HANDOFF.md](HANDOFF.md).

---

## 1. What Re:Align is

A **Windows desktop app** that uses the webcam and on-device AI (MediaPipe Pose) to watch your
sitting posture while you study. It nudges you gently when you slouch. It also reminds you to take
breaks, rest your eyes (20-20-20), stretch and drink water. It started as a TIP Quezon City
student venture ([ReAlign_Venture-Journey.pdf](../ReAlign_Venture-Journey.pdf)).

**Core promises**

- **Private:** video never leaves the PC and is never saved. Only numbers (scores, minutes,
  counts) are stored.
- **Gentle:** nudges escalate slowly, and they stay quiet during fullscreen apps, presentations,
  Do Not Disturb and quiet hours.
- **Works offline:** accounts and sync are optional.
- **Full experience for everyone:** payments are a mockup only (Phase 35, not built yet), and no
  feature is locked.

---

## 2. Status at a glance

| Stage | Phases | State |
| --- | --- | --- |
| A. Foundations | 0–4 | ✅ Done |
| B. Core engine | 5–10 | ✅ Done |
| B. Accuracy harness | 11 | ⏸ **Deferred** (milestone M1 still open) |
| C. Desktop shell | 12–19 | ✅ Done |
| D. Insights & motivation | 20–23 | ✅ Done |
| E. MVP hardening | 24–26 | ✅ Built, targets **not measured** |
| E. Closed alpha | 27 | 🟡 In-app survey tools built; field work **skipped by decision** |
| F. Cloud | 28–30 | ✅ Built; Supabase deployed |
| F. Account management | 31 | ✅ Built; delete-account function **not deployed** |
| G–I | 32–41 | ⬜ Not started |

**Important:** standing project rule — *no new automated tests and no hands-on/e2e checks for now*.
Each phase was verified with typecheck, ESLint, Prettier, `cargo clippy -D warnings`, `cargo fmt`
and builds. **Nothing has been exercised end to end in the running app since Phase 7.** Every
phase in ROADMAP.md has a "⚠️ Status … Not verified" note listing what is untested.

**Git:** `main` is ~25 commits ahead of `origin/main` (Phases 12–31 and docs). They have never run
through CI. Nothing is tagged for release yet.

---

## 3. Technology

| Layer | Choice |
| --- | --- |
| Desktop shell | **Tauri v2** (2.12), Rust stable (MSVC), WebView2 |
| UI | **React 19**, TypeScript 6 (strict), Vite 8, Tailwind CSS v4, shadcn/ui, React Router 8 (hash router), Zustand |
| Pose AI | **MediaPipe Tasks Vision** 1.1 — Pose Landmarker *lite*, in a Web Worker, GPU delegate with CPU fallback |
| Local data | SQLite via `tauri-plugin-sql` (sqlx), versioned migrations |
| Cloud | **Supabase** (Postgres + Auth), project `realign` |
| Crash/feedback | `@sentry/browser` 11 (opt-in, needs a DSN) |
| Updates | `tauri-plugin-updater`, NSIS installer |
| Monorepo | pnpm 9 workspaces, Node 20 (EOL — upgrade planned) |
| Quality | ESLint 10 (React Compiler rules), Prettier, Vitest, Clippy, GitHub Actions |

Tauri plugins in use: single-instance (with deep-link forwarding), autostart, opener, notification,
sql, global-shortcut, log, updater, deep-link. Rust crates of note: `windows` 0.62 (Win32 APIs),
`webview2-com`, `keyring` 3.

---

## 4. Repository layout

```
realign/
├─ apps/
│  ├─ desktop/                 The app
│  │  ├─ src/                  React/TypeScript UI and engines (see §6)
│  │  ├─ src-tauri/            Rust core (see §5), migrations/, installer/hooks.nsh
│  │  ├─ scripts/              prepare-mediapipe.mjs (model+WASM download), update-manifest.mjs
│  │  ├─ index.html, overlay.html, reminder.html   three windows' entry pages
│  │  └─ .env.local            (git-ignored) Supabase URL + key, Sentry DSN
│  └─ companion/               Phone PWA — placeholder until Phase 32
├─ packages/
│  ├─ posture-core/            Pure TS logic: metrics, classifier, nudges, reminders,
│  │                           recommendations, achievements, stability (no DOM, no Tauri)
│  ├─ shared-types/            Types shared across apps
│  └─ ui/                      theme.css: brand tokens (Align Teal, Glow Amber, Soft Coral), font
├─ supabase/                   config.toml, migrations/ (cloud schema),
│                              functions/delete-account (Phase 31)
├─ docs/                       product, design, spikes, releasing, signing, supabase
├─ leftoff/                    SYSTEM.md, USER-MANUAL.md, HANDOFF.md (this snapshot)
├─ spikes/                     Phase 2 measurement scripts
├─ .github/workflows/          ci.yml (push/PR), release.yml (v* tags)
├─ ROADMAP.md                  42-phase plan with per-phase status notes
└─ CHANGELOG.md                user-visible changes per phase
```

---

## 5. Rust core (`apps/desktop/src-tauri/src`)

| Module | Responsibility |
| --- | --- |
| `lib.rs` | Builder: plugins, managed state, setup order, command registry |
| `window.rs` | Main window created from config (`create: false`) with shared browser args; close → hide to tray; visibility events; WebView2 **low memory target while hidden**; graceful **quit** (`quit-requested` → UI flushes → `quit_now`, forced after 5 s); `device_name` |
| `tray.rs` | Tray icon drawn in code, coloured by posture state; menu: Open, Start break, Log water (Ctrl+Alt+W), Pause 15 min / 1 h / until tomorrow, Resume, Quit |
| `overlay.rs` | Click-through, always-on-top **edge glow** window (1 px shorter than the screen so Windows doesn't treat it as fullscreen); `focus_state` via `SHQueryUserNotificationState` (fullscreen, presenting, DND, locked) |
| `reminder.rs` | Small top-right **corner card** window that never takes focus (`show_reminder`, `hide_reminder`, `open_main`) |
| `hotkey.rs` | Global Ctrl+Alt+W → log water |
| `permissions.rs` | Grants camera permission to the app's own origin (no browser prompt) |
| `power.rs` | Message-only window: **session lock/unlock** and **display on/off** → `system-state` event (camera paused) |
| `gpu.rs` | GPU preference file → `--force_low_power_gpu` decision at launch (Auto = integrated on battery) |
| `db.rs` | Migration list; **backup of the DB before new migrations** (per app version) |
| `diagnostics.rs` | Rotating logs (1 MB × 5), **panic hook** writing `crash-pending.json`, `recent_logs`, `save_report`, `force_panic` |
| `export.rs` | `save_export`: writes JSON/CSV files to `Documents\Re-Align\realign-export-<stamp>` (validated names) |
| `share.rs` | Save weekly-summary PNG to `Pictures\Re-Align` |
| `startup.rs` | Startup timing (tray ready, UI ready) |
| `updates.rs` | `check_update(channel)` / `install_update` against per-channel manifests |
| `secure_store.rs` | Session tokens in **Windows Credential Manager**, chunked (≤2,000 B per entry), only `sb-*` keys |

**Windows:** `main` (UI), `overlay` (glow), `reminder` (corner card). All share one WebView2
environment, so all get identical browser arguments (`gpu.rs`).

---

## 6. Frontend (`apps/desktop/src`)

### 6.1 The pipeline (runs for the app's lifetime, even hidden in the tray)

```
Camera (camera/camera-service)  →  FrameTicker (15 fps fg / 5 bg / 2 stable / 2 away)
  →  PoseEngine (pose/, Web Worker, MediaPipe)  →  smoothed landmarks (One-Euro)
  →  posture-core: computeFrameMetrics → MetricsWindow (3 s median)
       → relativeToBaseline (active calibration) → PostureClassifier (good/drifting/poor/away/paused)
       → PresenceTracker (away 10 s, back 2 s, break ≥ 5 min) → StabilityTracker (adaptive fps)
  →  posture/posture-monitor (one instance, React-subscribable)
       ├─ minute-writer  → posture_minutes (one row per minute)
       ├─ session-writer → sessions (start on sit-down; end after 30 min away/paused)
       ├─ nudges/nudge-manager   → tray colour → glow (+20 s) → toast (+40 s) → chime (+60 s, off by default)
       ├─ reminders/reminder-manager → break (50/10 default), eye rest (20 min/20 s), water (60 min)
       └─ store/app-controller   → tray state, pause, battery saver, GPU, lock/screen-off, quit flush
```

Pausing: manual pause (tray/Today/Settings), camera off/busy/error, PC locked, screen off. While
paused, the camera is released (webcam light off where possible).

### 6.2 Feature modules

| Folder | What it does |
| --- | --- |
| `camera/` | Device choice/memory, retries (sleep/wake, unplug), frame grabbing |
| `pose/` | Worker protocol, GPU→CPU fallback, warm-up, backpressure |
| `posture/` | Monitor, calibration store, minute/session writers, recalibrate hint |
| `nudges/` | Ladder runner, focus polling, chime, outcome events |
| `reminders/`, `reminder/` | Scheduler runner + the corner-card page (incl. alpha survey card) |
| `stretches/` | 8 stretches, 3 routines (Quick break, Neck & shoulders, Wrists & eyes), animated figure |
| `recommendations/` | "Tips for you" (13 rules over 7 days) with helped / not for me / dismiss |
| `achievements/` | Streaks, 16 badges, weekly summary + PNG export |
| `alpha/` | Nudge micro-survey + end-of-alpha SUS survey |
| `diagnostics/` | Logging bridge, scrubbing, Sentry, feedback |
| `updates/` | Channel, checks, banner state |
| `account/` | Supabase client (Credential Manager storage, PKCE), auth flows, deep-link callback, profile row |
| `sync/` | Outbox push / incremental pull engine, table mapping |
| `privacy/` | Data export (local SQLite + cloud) |
| `settings/` | Reset to defaults; wipe this PC's data |
| `perf/` | GPU preference UI helper |
| `db/` | SQLite client, typed repositories, init order, legacy import |
| `store/` | Zustand app store (theme, water, camera, privacy, onboarding…) + app controller |
| `pages/` | Today, History, Achievements, Reminders, Stretches, Settings, Account, Calibrations, Debug, Feedback, Alpha survey, Onboarding |

### 6.3 Startup order (`main.tsx` → `db/init.ts`)

1. Logging installed → splash shown.
2. `openDatabase()` (Rust backed up the DB first if a migration is pending; migrations run).
3. `initSyncLocal()` — writes this PC's device id for the outbox triggers (**must precede writes**).
4. `devicesRepo.touch(<computer name>)`, close orphaned sessions, one-time legacy import.
5. Hydrate every store (calibrations, posture, nudges, reminders, tips, progress, surveys, app store).
6. Render; `startAppController()` starts monitoring, tray sync, reminders, progress, crash
   reporting, updates, auth, profile, sync. Retention roll-up runs 30 s later.

---

## 7. Data

### 7.1 Local SQLite — `%APPDATA%\com.realign.app\realign.db`

Migrations in `src-tauri/migrations/`:

| # | Adds |
| --- | --- |
| 0001 | devices, profile, settings (key→JSON), calibrations, sessions, posture_minutes, posture_days, reminders_log, water_log, achievements, sync_meta, entitlement |
| 0002 | session per-state seconds + heartbeat |
| 0003 | survey_answers (local only) |
| 0004 | sync_local, sync_outbox (+16 triggers), sync_local_settings |
| 0005 | profile outbox triggers (Phase 31) |

Rules: UUID v7 ids; ISO-8601 UTC timestamps (string-compared — keep the `Z` format); every synced
row has `updated_at`, `deleted_at`, `device_id`. Minutes older than 12 months roll up into
`posture_days`. A copy of the DB is made before each new app version migrates it.

**Settings keys** (one row each): `posture`, `nudges`, `reminders`, `theme`, `hydration`, `camera`,
`privacy`, `onboarding`, `tips_tour`, `consent`, `recommendations`, `streak_goal`,
`achievements_seen`, `weekly_card_dismissed`, `updates`, `alpha_surveys`, `legacy_import_done`.
Per-PC (never synced): `legacy_import_done`, `onboarding`, `tips_tour`, `consent`, `privacy`,
`camera`, `updates`, `alpha_surveys`.

### 7.2 Other local files

| What | Where |
| --- | --- |
| Logs | `%LOCALAPPDATA%\com.realign.app\logs\realign.log` (+4 rotated) |
| Pending crash note | same folder, `crash-pending.json` |
| GPU preference | `%APPDATA%\com.realign.app\gpu-preference` |
| Sign-in tokens | Windows Credential Manager, `com.realign.app` entries |
| Device id, manual pause | WebView localStorage |
| Weekly images / reports | `Pictures\Re-Align`, `Documents\Re-Align` |

### 7.3 Cloud — Supabase project `realign`

- Ref `mwwuwftqtqptbtnbyeuz`, region **Seoul (ap-northeast-2)**, its own Supabase account
  (separate from itapon/schoolfix — never touch those). Details: [supabase.md](../docs/supabase.md).
- Schema `supabase/migrations/20261019120000_initial_schema.sql`: the 10 synced tables in
  `public`, each with `user_id` (default `auth.uid()`), `server_updated_at` (trigger), RLS
  (authenticated, own rows only; anon none), last-write-wins trigger, `(user_id,
  server_updated_at)` index. Advisors: clean.
- `supabase/functions/delete-account`: verifies the caller's JWT and deletes the Auth user with
  the service role; every table cascades. **Not deployed yet.**
- Auth config (from `supabase/config.toml`): site/redirect URL `realign://auth-callback`, min
  password 8, email confirmation on. Google provider **not configured yet**. Built-in email only
  (no SMTP).

### 7.4 Sync (Phase 30)

Local-first. Triggers queue changed rows (only rows stamped with this PC's device id) in
`sync_outbox`. Every 5 min, on sign-in, on reconnect and on Quit: push (upsert, 500/batch), then
pull per table by `server_updated_at` (10 s overlap, 1,000/page), applied only if newer.
Synced: devices, profile (from Phase 31), settings (minus per-PC keys), calibrations (active flag
stays per PC), sessions, posture_minutes, reminders_log, water_log, achievements (merged per badge
code). Not synced: posture_days, survey_answers. The first account on a PC claims its data; another
account is held back until the user chooses "sign out and delete data" (Phase 31). Backoff 30 s →
15 min. Mapping lives in `src/sync/tables.ts`.

---

## 8. Configuration & secrets

| Setting | Where | State |
| --- | --- | --- |
| `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` | `apps/desktop/.env.local` | ✅ set (publishable key) |
| `VITE_SENTRY_DSN` | `apps/desktop/.env.local` / CI secret `SENTRY_DSN` | ❌ empty — crash reports & online feedback off |
| Updater signing key | `~/.tauri/realign-updater.key` (+ `.pub` in `tauri.conf.json`) | ✅ generated, **back it up**; CI secret not added |
| Release publishing | public repo `alchemistUser/realign-releases` + secret `RELEASES_TOKEN` | ❌ not created |
| Code signing | Azure Trusted Signing vars/secrets | ❌ not set (unsigned builds) — see [code-signing.md](../docs/code-signing.md) |
| Google OAuth | Google Cloud client + Supabase provider | ❌ not set |
| Delete-account function | `supabase/functions/delete-account` + service-role secret | ❌ built, **not deployed** |

Templates: `apps/desktop/.env.example`. Never commit `.env.local`, keys, or
`docs/alpha-testers.md` (all git-ignored).

---

## 9. Build, run, release

```bash
pnpm install
pnpm dev                 # app in dev mode (first run compiles Rust ~3 min)
pnpm check               # format, lint, typecheck, tests, rust fmt/clippy/test
pnpm --filter @realign/desktop tauri build   # release + NSIS installer (needs updater key env)
pnpm db:push:dry && pnpm db:push             # cloud migrations (CLI logged in to the realign account)
```

MediaPipe model and WASM are downloaded automatically before dev/build (git-ignored).
Releases: push a `v*` tag → `.github/workflows/release.yml` builds, (optionally signs), publishes
to the releases repo and updates `channel-{alpha,beta,stable}/latest.json`. Full steps:
[releasing.md](../docs/releasing.md).

---

## 10. Known limitations & risks (current)

- **Untested end to end** (project rule). Highest-risk untested areas: sync between two PCs,
  sign-in deep links, Credential Manager storage, quit-time flush, adaptive fps feel, WebView2 low
  memory target while hidden, update install, uninstall hook.
- **Accuracy unproven:** posture thresholds and recommendation rules are first guesses; Phase 11
  (labelled recordings, accuracy harness) is deferred.
- **Resource targets unmeasured:** RAM was 290–330 MB in Phase 2 vs a 250 MB target; CPU < 5 %,
  startup < 2 s and 24 h leak checks not run.
- **Unsigned installer** → SmartScreen warning.
- **Built-in Supabase email** sends only to your Supabase team's addresses, a few per hour.
- **Different account on the same PC** is blocked until someone signs out with "delete data on
  this PC" (Phase 31); the wipe itself is unverified.
- **Account deletion and export are built but untested**; the delete-account Edge Function has
  not been deployed or called.
- **Node 20 is end-of-life**; upgrade to Node 22 LTS.
- **CI hasn't run** on Phases 12–30 (not pushed).

---

## 11. Document map

| Doc | Purpose |
| --- | --- |
| [ROADMAP.md](../ROADMAP.md) | Full plan; per-phase ticks, notes and status |
| [CHANGELOG.md](../CHANGELOG.md) | User-visible changes |
| [USER-MANUAL.md](USER-MANUAL.md) | How to use the app |
| [HANDOFF.md](HANDOFF.md) | Where building stopped, what to do next |
| [product-brief.md](../docs/product-brief.md), [success-criteria.md](../docs/success-criteria.md) | Product goals and metrics |
| [spikes.md](../docs/spikes.md) | Phase 2 technical findings |
| [design/](../docs/design/) | Teardown, flows, brand, wireframes |
| [supabase.md](../docs/supabase.md) | Cloud project, schema, auth, sync |
| [releasing.md](../docs/releasing.md), [code-signing.md](../docs/code-signing.md) | Shipping |
