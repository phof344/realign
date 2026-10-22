# Re:Align — Desktop App Roadmap

> AI tools that improve posture and reduce strain during computer use.
> Source: *Re:Align Venture Viability Analysis* (TIP Quezon City).

This roadmap takes Re:Align from an empty folder to a public **v1.0 Windows desktop app**. It is written for a **solo developer**, so the phases are kept small: each one ends with something you can run, test, or show.

---

## Table of Contents

1. [Project Overview](#1-project-overview)
2. [Decisions Locked In](#2-decisions-locked-in)
3. [Product Scope](#3-product-scope)
4. [Architecture](#4-architecture)
5. [Posture Detection Approach](#5-posture-detection-approach)
6. [Data Model](#6-data-model)
7. [Privacy Principles](#7-privacy-principles)
8. [Phase Overview](#8-phase-overview)
9. [Phases in Detail](#9-phases-in-detail)
10. [Risks & Mitigations](#10-risks--mitigations)
11. [Post-v1 Backlog](#11-post-v1-backlog)
12. [Open Questions](#12-open-questions)

---

## 1. Project Overview

### The problem
- **87.5%** of university students report musculoskeletal pain, mostly in the lower back and neck (NCBI/PMC, 2025).
- Long, unbroken study sessions cause neck, back, and wrist strain, digital eye fatigue, and burnout.
- Current workarounds don't hold up:
  - Phone alarms are loud and break focus, so students switch them off.
  - Health apps take too long to use and don't track posture.
  - The good apps cost too much as a monthly student expense.

### Validation so far
- 12 students interviewed (10 in person, 2 online).
- 11 said the problem is important to solve.
- 9 are unhappy with what they use now.

### The solution
A Windows desktop app that runs quietly in the background. It uses the **webcam you already have**, or a **phone camera** as an optional companion, to watch your posture in real time with on-device AI. It nudges you **gently**: no loud alarms, no breaking your flow. It also handles sitting time, eye-rest, stretch, and hydration reminders, and shows your progress over time.

### Primary persona: Sophia Reyes
- 21 years old, urban college student, highly comfortable with tech.
- Mainly on TikTok and social media; shops online; into gaming and entertainment.
- **What she needs done:** study for long hours without pain; keep good posture, drink water, and rest her eyes; not miss deadlines.
- **How she wants to feel:** awake, calm, and focused, not burnt out.
- **How she wants to come across:** a capable, healthy student, not a stressed-out one.

### What sets it apart
- Real-time AI posture monitoring on hardware students already own.
- **Non-disruptive** nudges, which is the gap competitors leave open.
- Posture, breaks, eyes, and hydration in one app.
- Private by design: video never leaves the device.

### Competitors to study
- **Direct:** SitSense, SitApp, Postura, PostureGuard, PostureCorrector
- **Indirect:** Upright GO 2, HidrateSpark, Forest, Flora, Opal, Waterllama, Hydro Coach

---

## 2. Decisions Locked In

| Topic | Decision | Notes |
|---|---|---|
| Platform | **Windows only** (10/11) | macOS/Linux are post-v1 |
| Desktop framework | **Tauri v2** | Small installer and low RAM, which matters for an always-on background app |
| UI | **React + TypeScript + Vite** | Tailwind CSS + shadcn/ui for speed |
| Pose AI | **MediaPipe Tasks Vision (Pose Landmarker), JS/WASM, GPU delegate** | Runs inside WebView2. Fallback plan in Phase 2 |
| Local storage | **SQLite** (via `tauri-plugin-sql`) | Local-first; the app works fully offline |
| Accounts + sync | **Yes**: Supabase (Auth + Postgres + Realtime) | Recommended for a solo dev. See [Open Questions](#12-open-questions) |
| Phone companion | **Yes**: hosted PWA, paired by QR code, WebRTC data channel | The phone runs the AI and sends only landmarks |
| Payments | **Mockup UI only** | Pricing and checkout screens exist, but every user gets the **full premium experience**. No real billing |
| Institution dashboard | **Out of scope** | Not needed |
| Team | **Solo developer** | Phases sized for one person |

---

## 3. Product Scope

### In scope for v1.0 (all features unlocked for everyone)

**Posture**
- Real-time posture detection from the webcam.
- Personal calibration of your own "good posture".
- Posture score (0–100) shown live and over time.
- Detects forward head, slouching, leaning too close to the screen, and shoulder/head tilt.
- Presence detection: pauses automatically when you leave the desk.

**Gentle nudges** (an escalation ladder)
1. Tray icon color change
2. Soft glow at the screen edge (click-through overlay)
3. Quiet toast notification
4. Optional soft sound

Nudges stay silent when you're fullscreen, presenting, or in Do-Not-Disturb.

**Wellness reminders**
- Sitting-time and break reminders (Pomodoro-friendly)
- Eye-rest reminders using the 20-20-20 rule
- Guided stretch routines (short, animated)
- Hydration reminders and a water log

**Insights**
- Today dashboard
- History charts (day/week/month)
- Streaks and achievements
- Personalized recommendations (rule-based)
- Weekly summary

**Accounts & sync**
- Email and Google sign-in
- Settings, calibration, and history synced across your PCs
- Data export and account deletion

**Phone companion**
- Use your phone as a side-view camera for better slouch detection
- QR pairing
- Live connection status

**Premium mockup**
- Pricing page, plan comparison, and a fake checkout flow
- An entitlement layer that's ready for real billing later

**App basics**
- System tray, auto-start, single instance, auto-update
- Light/dark theme
- Opt-in crash reporting

### Out of scope for v1.0
- Real payments
- University dashboard
- macOS/Linux
- Native mobile apps
- Custom-trained ML models
- LLM coach

---

## 4. Architecture

```mermaid
flowchart LR
  subgraph PC["Windows PC — Tauri App"]
    CAM[Webcam] --> WV
    subgraph WV["WebView2 (React)"]
      PL[MediaPipe Pose Landmarker] --> ME[Metrics Engine]
      ME --> CL[Classifier + State Machine]
      CL --> UI[Dashboard / Tray UI]
      CL --> NU[Nudge Manager]
      RTC[WebRTC Receiver] --> ME
    end
    subgraph RS["Rust Core"]
      TRAY[Tray + Autostart]
      OVL[Overlay Window]
      FS[Focus/Fullscreen Detector]
      DB[(SQLite)]
      SYNC[Sync Worker]
    end
    NU --> OVL
    NU --> FS
    CL --> DB
    DB <--> SYNC
  end

  subgraph CLOUD["Supabase"]
    AUTH[Auth]
    PG[(Postgres + RLS)]
    RT[Realtime — signaling]
  end

  subgraph PHONE["Phone Browser — Companion PWA"]
    PCAM[Phone Camera] --> PPL[MediaPipe Pose]
    PPL --> PRTC[WebRTC Sender]
  end

  SYNC <--> PG
  UI <--> AUTH
  PRTC <-. "landmarks only" .-> RTC
  PRTC <-. signaling .-> RT
  RTC <-. signaling .-> RT
```

### Repository layout (monorepo, pnpm workspaces)

```
realign/
├─ apps/
│  ├─ desktop/            # Tauri v2 app
│  │  ├─ src/             # React UI
│  │  └─ src-tauri/       # Rust core
│  └─ companion/          # Phone PWA (Vite + React), deployed to Vercel
├─ packages/
│  ├─ posture-core/       # Pure TS: metrics, classifier, state machine (shared by both apps)
│  ├─ shared-types/       # Types, sync schema, message protocol
│  └─ ui/                 # Shared design tokens/components
├─ supabase/              # Migrations, RLS policies, edge functions
├─ fixtures/              # Recorded landmark sequences for tests
└─ docs/
```

### Key Tauri plugins
| Plugin | Used for |
|---|---|
| `tauri-plugin-sql` | SQLite |
| `tauri-plugin-store` | Small key-value settings |
| `tauri-plugin-notification` | Toast notifications |
| `tauri-plugin-autostart` | Launch at login |
| `tauri-plugin-single-instance` | Only one copy running |
| `tauri-plugin-deep-link` | `realign://` URLs for OAuth callbacks |
| `tauri-plugin-updater` | Auto-update |
| `tauri-plugin-log` | Logging |
| `windows` crate | `SHQueryUserNotificationState` for fullscreen/presentation/DND detection |

---

## 5. Posture Detection Approach

### Pipeline
1. **Capture** frames at a low rate: 3–5 fps in the background, 15 fps in the live view.
2. **Infer** 33 body landmarks with MediaPipe Pose Landmarker (lite model, GPU delegate).
3. **Smooth** with a One-Euro filter or EMA, and drop low-visibility landmarks.
4. **Compute metrics**, normalized by shoulder width so camera distance doesn't matter.
5. **Compare** against the user's calibrated baseline.
6. **Classify** with a state machine that uses hysteresis and minimum durations.
7. **Act**: update the score, log once per minute, and start nudges.

### Metrics from the front webcam
| Metric | How it's computed | Detects |
|---|---|---|
| Neck drop ratio | Vertical gap from nose to shoulder midpoint ÷ shoulder width | Slouching / forward head |
| Lean-in ratio | Shoulder width (px) now ÷ baseline | Leaning too close to the screen |
| Shoulder tilt | Angle of the line between shoulders | Leaning to one side |
| Head roll | Angle of the line between ears/eyes | Tilted head |
| Head yaw | Nose offset from ear midpoint | Neck twisted toward a side monitor |
| Presence | Landmark visibility above a threshold | Away from desk, so pause |

### Metrics from the phone side view (companion)
| Metric | How it's computed | Detects |
|---|---|---|
| Craniovertebral angle (proxy) | Ear–shoulder line vs horizontal | Forward head (clinically meaningful) |
| Torso flexion | Shoulder–hip line vs vertical | Slouching / hunching |

### Classification
- **States:** `Good` → `Drifting` → `Poor`, plus `Away` and `Paused`.
- **Hysteresis:** you must stay past a threshold for **N seconds** (default 30) before the state goes down a level, and recovery uses a looser threshold so the state doesn't flicker.
- **Sensitivity:** Relaxed / Balanced / Strict presets that scale the thresholds.
- **Score:** 100 minus the weighted deviation from baseline, clamped to 0–100.

---

## 6. Data Model

Raw video and frames are **never stored**. Only aggregated numbers are saved.

| Table | Key fields | Synced? |
|---|---|---|
| `profile` | id, display_name, goals, created_at | ✅ |
| `settings` | sensitivity, reminder intervals, nudge styles, quiet hours, theme | ✅ |
| `calibrations` | id, source (webcam/phone), baseline metrics JSON, created_at, is_active | ✅ |
| `sessions` | id, start, end, active_minutes, away_minutes, avg_score, device_id | ✅ |
| `posture_minutes` | session_id, minute_ts, avg_score, state, dominant_issue | ✅ (batched) |
| `reminders_log` | id, type (break/eye/stretch/water), fired_at, action (done/snoozed/dismissed) | ✅ |
| `water_log` | id, ts, amount_ml | ✅ |
| `achievements` | id, code, unlocked_at | ✅ |
| `devices` | id, name, platform, last_seen | ✅ |
| `sync_meta` | table, last_pulled_at, pending_ops | ❌ local only |
| `entitlement` | plan (mock), status — always `premium` | ❌ local only |

**Sync rules:**
- Every row has `id` (UUID v7), `updated_at`, `deleted_at`, and `device_id`.
- Conflicts resolve last-write-wins per row.
- Append-only tables (logs, minutes) can't conflict.

---

## 7. Privacy Principles

The PDF names strict camera and biometric privacy rules as a key threat. The Philippine **Data Privacy Act of 2012 (RA 10173)** applies.

1. **On-device AI only.** No video or images ever leave the device, on the PC or the phone.
2. **Landmarks over the network only** for the companion, peer-to-peer through WebRTC, never stored in the cloud.
3. **Only aggregated metrics are synced** (per-minute scores), never raw landmarks.
4. **A clear camera indicator** whenever the camera is active, plus a one-click pause in the tray.
5. **Explicit consent** during onboarding, in plain language.
6. **Data export and full account deletion** in-app.
7. **Telemetry and crash reports are opt-in.**
8. A **privacy policy** written for RA 10173 (see Phase 34).

---

## 8. Phase Overview

Estimates are in **focused work-days** for one developer. Multiply by your real pace. For example, at about 4 focused hours a day, 1 day ≈ 1 calendar day; part-time, roughly double it.

| # | Phase | Stage | Est. |
|---|---|---|---|
| 0 | Project definition & success criteria | A. Foundations | 1–2 d |
| 1 | Development environment setup | A | 1 d |
| 2 | Technical spikes (de-risking) | A | 3–4 d |
| 3 | Monorepo scaffold & tooling | A | 1–2 d |
| 4 | UX research, wireframes & design system | A | 4–5 d |
| 5 | Camera pipeline | B. Core engine | 2–3 d |
| 6 | Pose inference integration | B | 2–3 d |
| 7 | Posture metrics engine | B | 3–4 d |
| 8 | Calibration flow | B | 2–3 d |
| 9 | Classifier, state machine & scoring | B | 3 d |
| 10 | Presence detection & auto-pause | B | 1–2 d |
| 11 | Test harness & accuracy evaluation *(deferred)* | B | 3 d |
| 12 | App shell: tray, background, autostart | C. Desktop shell | 3 d |
| 13 | Local database layer | C | 2–3 d |
| 14 | Session tracking | C | 2 d |
| 15 | Nudge system & focus awareness | C | 4–5 d |
| 16 | Break, eye-rest & stretch reminders | C | 3–4 d |
| 17 | Hydration tracking | C | 1–2 d |
| 18 | Settings | C | 2–3 d |
| 19 | Onboarding flow | C | 3 d |
| 20 | Today dashboard & live view | D. Insights | 3 d |
| 21 | History & progress charts | D | 3 d |
| 22 | Recommendations engine | D | 2–3 d |
| 23 | Streaks, achievements & weekly summary | D | 3 d |
| 24 | Performance & resource optimization | E. MVP hardening | 3–4 d |
| 25 | Logging, error handling & crash reporting | E | 2 d |
| 26 | Packaging, signing & auto-update | E | 3 d |
| 27 | Closed alpha with interviewees | E | 1–2 wks (calendar) |
| 28 | Supabase backend & schema | F. Cloud | 2–3 d |
| 29 | Authentication in desktop | F | 3 d |
| 30 | Sync engine | F | 5–6 d |
| 31 | Account management & data rights | F | 2 d |
| 32 | Companion PWA scaffold & phone inference | G. Phone companion | 3–4 d |
| 33 | Pairing & WebRTC transport | G | 4–5 d |
| 34 | Side-view metrics, source switching & resilience | G | 3–4 d |
| 35 | Premium mockup & entitlement layer | H. Premium mock | 2–3 d |
| 36 | Legal, privacy policy & compliance | I. Launch | 2 d |
| 37 | Accessibility, polish & localization prep | I | 3 d |
| 38 | Public beta | I | 2–3 wks (calendar) |
| 39 | Landing page & distribution | I | 3 d |
| 40 | v1.0 launch | I | 2 d |
| 41 | Post-launch operations | I | ongoing |

**Rough total:** about 110–130 focused work-days, plus about 4–5 weeks of calendar time for alpha and beta testing.

**Milestones:**
- **M1 — "It sees me"** (end of Phase 11): accurate posture detection in a dev window.
- **M2 — Offline MVP** (end of Phase 27): an installable Windows app with every local feature, tested by real students.
- **M3 — Connected** (end of Phase 34): accounts, sync, and phone companion.
- **M4 — v1.0** (end of Phase 40): public launch.

---

## 9. Phases in Detail

Each phase has a **Goal**, **Tasks**, and **Done when**. Don't start a phase until the previous one's *Done when* holds, unless the phase says it can run in parallel.

---

### Stage A — Foundations

#### Phase 0 — Project definition & success criteria
**Goal:** Turn the venture analysis into measurable product targets.
- [x] Write a one-page product brief from the PDF: problem, persona, jobs-to-be-done, differentiators. → [docs/product-brief.md](docs/product-brief.md)
- [x] Define success metrics for v1 → [docs/success-criteria.md](docs/success-criteria.md):
  - Posture detection agrees with a human label at least **85%** of the time.
  - Background CPU **< 5%** and RAM **< 250 MB** on a mid-range laptop.
  - At least 60% of alpha users still use the app after 7 days.
  - Users rate "nudges don't break my focus" at 4/5 or higher.
- [x] List the target hardware: integrated 720p webcam, Intel i5 / Ryzen 5 class, 8 GB RAM, Windows 10 22H2+ / 11. → [docs/success-criteria.md §2](docs/success-criteria.md#2-target-hardware--environment)
- [ ] Re-contact the 12 interviewees and ask them to be alpha testers. → message + roster ready in [docs/alpha-testers.md](docs/alpha-testers.md); **you send the messages**
- [ ] Set up a simple tracker (GitHub Projects or Notion) and copy these phases into it. → import [docs/phase-tracker.csv](docs/phase-tracker.csv)

**Done when:** the brief and success metrics are written, and at least 5 alpha testers have committed.

#### Phase 1 — Development environment setup
**Goal:** A machine that can build Tauri apps.
- [x] Install Rust (rustup, stable MSVC toolchain) and the Visual Studio C++ Build Tools. → Rust 1.99.1; Build Tools 2022 (MSVC 14.44 + Windows SDK 10.0.26100), no IDE
- [x] Install Node.js LTS and pnpm. → Node 20.20.2, pnpm 9.15.9 (consider Node 24 LTS later; 20 is end-of-life)
- [x] Confirm the WebView2 runtime is installed (it is by default on Windows 11). → v155
- [x] Install the Tauri CLI v2. → per-project `@tauri-apps/cli` dev dependency (run with `pnpm tauri`)
- [x] Set up VS Code with the rust-analyzer, Tauri, ESLint, Prettier, and Tailwind extensions. → recommendations in `.vscode/extensions.json`
- [x] Install Git and create a GitHub repo (private for now). → [alchemistUser/realign](https://github.com/alchemistUser/realign) (private)
- [x] Run `pnpm create tauri-app` → hello-world builds and runs. → scaffolded straight into `apps/desktop` (the Phase 3 layout)

**Done when:** a blank Tauri + React app opens a window from `pnpm tauri dev`.

#### Phase 2 — Technical spikes (de-risking)
**Goal:** Prove the risky parts work **before** building on them. Keep spike code throwaway.
- [x] **Spike A — Camera in WebView2:** `getUserMedia` works inside Tauri, lists devices, and shows the permission prompt. → ✅ works; WebView2 shows its own prompt per origin (Phase 5: grant the camera in Rust instead)
- [x] **Spike B — MediaPipe in WebView2:** Pose Landmarker runs on the GPU delegate. Measure fps and latency. → ✅ lite/GPU about 18 ms per frame, steady target fps, loads in under 0.7 s
- [x] **Spike C — Background throttling (most important):** hide the window to the tray and check inference keeps running at 3–5 fps. → ✅ **no throttling**: 5.0 fps for 7 min hidden, live frames
  - Try Tauri's window `backgroundThrottling` config and WebView2 flags. → the config is unsupported on Windows; flags not needed
  - If it's throttled, test a hidden 1×1 window, or move inference to a worker that's kept alive. → not needed
- [x] **Spike D — Resources:** measure CPU, GPU, and RAM at 3 fps vs 15 fps, with the lite model vs the full model. → CPU 2–5% ✅; RAM 290–330 MB ❌ (target 250); WebView2 defaults to the NVIDIA GPU
- [x] **Spike E — Overlay:** a transparent, always-on-top, click-through window that draws a glow at the screen edge. → ✅ works (must be an `async` command; 1 px shorter than the monitor)
- [x] **Spike F — Fullscreen detection:** call `SHQueryUserNotificationState` from Rust. → ✅ fullscreen detected within about 1 s (DND/presentation not yet tested)
- [x] Write the results to `docs/spikes.md`. → [docs/spikes.md](docs/spikes.md)
- [x] **Decision gate:** if Spike C fails, switch the plan to **Rust-side inference** (the `nokhwa` crate for the camera, `ort` ONNX Runtime with a converted pose model) and adjust Phases 5–6. → **Spike C passed: inference stays in WebView2**

**Done when:** every spike is documented with numbers and the inference location is confirmed.

#### Phase 3 — Monorepo scaffold & tooling
**Goal:** A clean project structure you won't need to rework later.
- [x] Set up pnpm workspaces with `apps/desktop`, `apps/companion`, `packages/posture-core`, `packages/shared-types`, and `packages/ui`. → packages are consumed as TS source via `workspace:*`; spike harness removed (kept at tag `spike-phase-2`); crate renamed to `realign`
- [x] TypeScript strict mode, with a shared `tsconfig` base. → `tsconfig.base.json` (TS 6)
- [x] ESLint + Prettier; `cargo fmt` + `clippy` for Rust. → ESLint 10 flat config, Prettier + Tailwind class sorting, clippy `-D warnings`
- [x] Vitest for TS unit tests and `cargo test` for Rust. → first tests: `posture-core` geometry helpers
- [x] Tailwind + shadcn/ui in the desktop app. → Tailwind v4; theme tokens in `packages/ui`; Button + Card
- [x] GitHub Actions CI on every push: lint, typecheck, test, and a `tauri build` on `windows-latest`. → `.github/workflows/ci.yml`; first run green (TS 36 s, Windows build 10 min)
- [x] Conventional commits and a `CHANGELOG.md`.
- [x] Root `README.md` with setup steps.

**Done when:** CI is green on an empty-but-structured repo.

#### Phase 4 — UX research, wireframes & design system
**Goal:** Know what every screen looks like before coding the UI.
- [x] Teardown of competitors: install SitApp, Postura, and similar apps, and screenshot onboarding, nudges, pricing, and dashboards. Note what feels disruptive. → [docs/design/competitor-teardown.md](docs/design/competitor-teardown.md) (from public listings, not installs)
- [x] Map user flows: first launch → onboarding → calibration → background use → nudge → break → dashboard. → [docs/design/user-flows.md](docs/design/user-flows.md)
- [x] Low-fidelity wireframes in Figma for: → clickable HTML instead of Figma: [docs/design/wireframes.html](docs/design/wireframes.html), published privately at https://claude.ai/artifact/BfFDUsTFgR3nwN2ipQEFHY (Live view is part of Today)
  - Onboarding
  - Calibration
  - Live view
  - Today dashboard
  - History
  - Reminders
  - Stretch player
  - Settings
  - Account
  - Pairing
  - Pricing mock
  - Tray menu
- [x] Brand basics: logo, color palette (calm, Gen-Z friendly), typography, and an icon set (Lucide). → [docs/design/brand.md](docs/design/brand.md); colon logo in `docs/design/logo/`; app icons regenerated
- [x] Design tokens (colors, radii, spacing) in `packages/ui`, for light and dark. → `packages/ui/src/theme.css` (WCAG-checked) + Plus Jakarta Sans bundled offline
- [x] Define the nudge ladder's visual language: glow color, intensity, and timing. → brand.md §6 + live demo in the wireframes
- [x] Copy tone guide: supportive, never nagging. For example: "Sit tall, Sophia ✨", not "BAD POSTURE". → brand.md §7
- [ ] Show the wireframes to 3 interviewees for quick feedback. → **you**: share the artifact link (each screen ends with a feedback question)

**Done when:** wireframes for all v1 screens are approved, and the tokens are in code.

---

### Stage B — Core Posture Engine

#### Phase 5 — Camera pipeline
**Goal:** Reliable camera access that's easy on resources.
- [x] A `CameraService` that lists devices, selects one, starts and stops, and handles a device being unplugged. → `apps/desktop/src/camera/`; unplug recovery covered by unit tests (the built-in webcam can't be physically unplugged)
- [x] Remember the chosen device; fall back to the default.
- [x] Throttle frame grabbing to a configurable fps (background vs foreground). → `FrameTicker`: 15 / 5 fps, measured 15/15 and 5/5 in the real app
- [x] Handle errors: permission denied, camera in use by another app (Zoom/Meet), no camera. → plus auto-retry every 5 s while busy
- [x] Release the camera immediately on pause, and show the state in the tray. → release verified; tray shows "Paused — camera off / in use" since Phase 12
- [x] Add a debug page with the raw preview, fps counter, and device picker. → `src/pages/CameraDebug.tsx` (the app opens on it until Phase 12)
- [x] (from Phase 2) Grant the camera in Rust for our own pages instead of WebView2's browser prompt. → `src-tauri/src/permissions.rs`; verified with a fresh WebView2 profile: no prompt

**Done when:** you can start and stop the camera, switch devices, and recover from an unplug without restarting the app.

#### Phase 6 — Pose inference integration
**Goal:** Steady landmarks from frames.
- [x] Bundle the MediaPipe Tasks Vision WASM and the pose model locally so it works offline (no CDN). → `scripts/prepare-mediapipe.mjs` (pre-dev/pre-build): ES-module SIMD WASM from node_modules + versioned model with pinned SHA-256; git-ignored
- [x] Run inference in a Web Worker (OffscreenCanvas) so the UI stays responsive. → 0 long main-thread tasks measured while running
- [x] Use the GPU delegate, falling back to CPU. → GPU works in the worker: ~17 ms/frame; model warm-up at startup
- [x] Apply a One-Euro filter to landmarks and gate on visibility. → `posture-core` (`LandmarkSmoother`, visibility < 0.5 flagged)
- [x] Draw a skeleton overlay on the debug page.
- [x] Expose a typed event stream: `onLandmarks(frame)`. → `PoseEngine.onLandmarks`, `PoseFrame` type in shared-types
- [x] (from Phase 2) Confirm detection while the window is hidden, with a person in view. → person detected in 40/40 samples over 20 s hidden, 5 fps

**Done when:** the debug page shows a stable skeleton at the target fps, with inference off the main thread.

#### Phase 7 — Posture metrics engine
**Goal:** Turn landmarks into numbers that mean something. This lives in `packages/posture-core` as pure, framework-free TypeScript.
- [x] Implement the metrics in [§5](#5-posture-detection-approach): neck drop ratio, lean-in ratio, shoulder tilt, head roll, head yaw, and presence. → `posture-core/src/metrics.ts`; corrected for the 4:3 frame (x and y are normalized separately); null when landmarks aren't visible
- [x] Normalize by shoulder width so camera distance doesn't matter.
- [x] Use rolling windows (e.g., 3 s median) to reject jitter. → `MetricsWindow`
- [x] Unit tests with hand-built landmark fixtures for each metric. → 13 tests; 58 total passing
- [x] Add live metric readouts to the debug page. → `MetricsPanel` with 30 s sparklines

**Done when:** each metric visibly responds correctly when you slouch, lean in, or tilt, and the unit tests pass.

> ⚠️ **Status:** unit tests pass; the real-movement check was **skipped** (first guided run had no one following along; re-run skipped by choice). Real-world accuracy gets measured in Phase 11 with labelled recordings.

#### Phase 8 — Calibration flow
**Goal:** Personal baselines, because everyone's "good posture" looks different on camera.
- [x] A guided screen: "Sit up comfortably tall → hold for 5 seconds." → `pages/Calibration.tsx`; the hold restarts if you leave the frame or move
- [x] Check the framing first: are your shoulders visible, is the lighting OK, is the camera roughly at eye level? Give fix-it tips. → shoulders, head, distance, lighting, camera height (`posture-core/calibration.ts`)
- [x] Capture baseline metrics (median over 5 s) and store them as a calibration. → SQLite `calibrations` table since Phase 13
- [x] Optionally capture a "slouch" sample too, to tune thresholds for this user.
- [x] Support multiple calibrations (desk vs laptop-on-bed), with one active. → `pages/Calibrations.tsx`
- [x] Prompt to recalibrate when the camera changes or the baseline looks off. → banner: no calibration / different camera / shoulder span off by >40% for 30 s

**Done when:** a new user can calibrate in under 30 seconds, and metrics are reported relative to the baseline.

> ⚠️ **Status:** built; typecheck + lint pass. **Not verified (tests skipped):** the under-30-second calibration time and the flow in the real app. The wizard times itself and shows "Done in N seconds" at the end. Metrics panel reports values relative to the active calibration.

#### Phase 9 — Classifier, state machine & scoring
**Goal:** Decide *when* posture is actually bad, without false alarms.
- [x] A state machine: `Good`, `Drifting`, `Poor`, `Away`, and `Paused`. → `posture-core/classifier.ts`; away after 10 s unseen, paused while the camera is off
- [x] Per-metric thresholds as a deviation from the baseline, with Relaxed / Balanced / Strict presets. → `thresholds.ts` (×1.4 / ×1 / ×0.7); forward-head and lean-in limits tuned to the user's slouch sample when recorded
- [x] Hysteresis plus a minimum duration (default 30 s) before the state worsens. → recovery needs < 80% of the limit for 3 s
- [x] Score each frame (0–100) and smooth it with an EMA. → time-based EMA, τ = 5 s
- [x] Identify the "dominant issue" (e.g., forward head) so feedback can be specific. → weighted; head turn counts least
- [x] Emit events: `stateChanged`, `scoreUpdated`, `issueDetected`. → app-wide `postureMonitor` (`src/posture/posture-monitor.ts`); classifier card on the debug page
- [ ] Unit tests with synthetic sequences: brief slouches must **not** trigger; sustained slouches must. → **skipped** (tests skipped for now)

**Done when:** sitting for 5 minutes with natural movement produces zero false `Poor` states, and a sustained slouch triggers within the configured time.

> ⚠️ **Status:** built; typecheck, lint and build pass. **Not verified (tests skipped):** the synthetic-sequence tests and the 5-minute "no false Poor" check. Limits are first guesses until Phase 11 tunes them on recordings.

#### Phase 10 — Presence detection & auto-pause
**Goal:** Don't track or nag when nobody's there.
- [x] Detect `Away` (no person for more than 10 s) and `Returned`. → `posture-core/presence.ts`; "returned" needs 2 s in view so someone walking past doesn't count
- [x] Pause the sitting timer while you're away. A long absence (5 min or more) counts as a break. → `breakTaken` event resets the sitting timer
- [x] When the camera is busy in another app (a video call), auto-pause and show "Paused — camera in use". → also "camera off" / "camera problem"; resumes on its own via the Phase 5 retry
- [x] Optionally lower the fps further while away to save power. → 2 fps while away

**Done when:** walking away pauses everything, and coming back resumes it without a nudge storm.

> ⚠️ **Status:** built; typecheck, lint and build pass. **Not verified (tests skipped):** walking away and back in the real app. By design, coming back resets the classifier, so a slouch must last the full 30 s again before anything changes.

#### Phase 11 — Test harness & accuracy evaluation
**Goal:** Measure accuracy objectively instead of by feel.

> ⏸️ **Deferred (2026-10-19):** tests are skipped for now, so this whole phase waits. Until it's done, the posture limits (Phase 9) are first guesses, Phase 7–10 real-world behaviour is unverified, and **Milestone M1 stays open**. Pick it up before the Phase 27 alpha at the latest.

- [ ] A recording tool in the debug page that saves **landmark sequences** (not video) with manual labels (good/slouch/lean/tilt) to `fixtures/`.
- [ ] Record about 20 sessions: yourself plus 3–5 friends, different lighting, glasses/no glasses, laptop vs external webcam.
- [ ] A replay runner that feeds fixtures through the classifier and outputs a confusion matrix and accuracy.
- [ ] Tune the thresholds and presets against the dataset.
- [ ] Add a CI regression test: accuracy must not drop below a set floor.

**Done when:** at least 85% agreement on your labeled dataset. ✅ **Milestone M1 — "It sees me".** *(open: phase deferred)*

---

### Stage C — Desktop Shell & Wellness Features

#### Phase 12 — App shell: tray, background, autostart
**Goal:** Behave like a proper background utility.
- [x] A system tray icon whose color shows the state (green/amber/red/grey). → the logo's two dots, drawn in Rust (`src-tauri/src/tray.rs`); tooltip/status line from the UI
- [x] Tray menu: → plus "Resume" while paused; manual pauses survive restarts
  - Open dashboard
  - Pause for 15 min / 1 h / until tomorrow
  - Start break
  - Log water
  - Quit
- [x] Closing the window hides it to the tray instead of quitting. → hidden window drops analysis to background fps (Rust tells the UI; WebView2 visibility is unreliable)
- [x] Single instance: launching it again focuses the existing window.
- [x] Auto-start at login (opt-in during onboarding). → toggle in Settings for now (onboarding is Phase 19); login launches start hidden in the tray
- [x] App layout: sidebar navigation, routing (React Router or TanStack Router), and theme switching. → React Router 8 (HashRouter), placeholders for later screens, system/light/dark theme
- [x] Global state store (Zustand) connected to the engine events. → `src/store/` (app store + app controller)

**Done when:** the app runs all day from the tray, survives sleep/wake, and starts at login.

> ⚠️ **Status:** built; typecheck, lint, Clippy and build pass. Camera now retries after a disconnect, which covers sleep/wake. **Not verified (tests skipped):** a full day in the tray, a real sleep/wake cycle, and a login autostart.

#### Phase 13 — Local database layer
**Goal:** Durable local-first storage.
- [x] Set up SQLite with versioned migrations. → `tauri-plugin-sql`; migrations in `src-tauri/migrations/`, registered in `src-tauri/src/db.rs`
- [x] Create every table from [§6](#6-data-model), with UUID v7 ids and sync columns from day one. → plus `posture_days` for rolled-up history
- [x] A typed repository layer (e.g., Kysely or Drizzle over the SQL plugin). → small typed repos with plain SQL (`src/db/repos.ts`); no Kysely/Drizzle adapter needed
- [x] Write per-minute posture aggregates (never per frame). → `MinuteAggregator` (posture-core) + `minute-writer.ts`
- [x] Data retention: keep minute data for 12 months and roll older data into daily summaries. → runs 30 s after startup
- [x] Back up the DB before running migrations. → one copy per app version before it opens the DB; last 3 kept

**Done when:** data survives restarts, migrations run cleanly, and a week of use stays under 10 MB.

> ⚠️ **Status:** built; typecheck, lint, Clippy and build pass. Calibrations, posture settings, theme and water moved from localStorage to SQLite (one-time import). Size estimate: a week of 8 h days ≈ 3,400 minute rows ≈ 0.9 MB. **Not verified (tests skipped):** migrations on a real install, data surviving restarts, the actual file size.

#### Phase 14 — Session tracking
**Goal:** Model study sessions accurately.
- [x] Start a session automatically when you sit down, and end it after a long absence or when you quit. → `posture-core/sessions.ts`; "long absence" = 30 min away or paused, back-dated to when you left
- [x] Track active minutes, away minutes, average score, and the time spent in each state. → `sessions` row updated every minute; minute rows linked to their session
- [x] Count continuous sitting time, which drives the break reminders. → already tracked by the Phase 10 presence tracker (`presence.sittingMs`)
- [x] Handle sleep/wake and crashes: close orphaned sessions on the next launch. → heartbeat every minute; orphans close at their last heartbeat; a 30-min frame gap (sleep) ends the session

**Done when:** a day of real use produces correct, sensible session records.

> ⚠️ **Status:** built; typecheck, lint, Clippy and build pass; migration 2 adds the session columns. **Not verified (tests skipped):** a day of real use.

#### Phase 15 — Nudge system & focus awareness
**Goal:** The core differentiator: feedback that **never breaks your flow**.
- [x] A `NudgeManager` that turns classifier events into nudges using an escalation ladder: → ladder logic in `posture-core/nudges.ts`; `src/nudges/nudge-manager.ts`; overlay created once at startup (`src-tauri/src/overlay.rs`), 1 px shorter than the screen; +20 s glow, +40 s toast, +60 s chime
  1. Tray icon turns amber
  2. Soft screen-edge glow (overlay window, click-through, fades in and out)
  3. A quiet toast with a specific tip ("Chin back a little 🙂")
  4. Optional soft sound (off by default)
- [x] Rate limiting: at most one nudge per X minutes, with a cooldown after you fix your posture. → one toast per 5 min; 3-min cooldown (tray only) after a fixed episode
- [x] Focus awareness via `SHQueryUserNotificationState`: suppress or downgrade nudges during fullscreen games or video, presentations, and Windows Focus Assist / Do-Not-Disturb. → polled every 2 s; anything other than "ok" = tray only (glow hides if it was showing)
- [x] Quiet hours and a manual "Focus mode" (glow only).
- [x] Positive reinforcement: a subtle "Nice! 10 minutes of great posture" every so often. → at most once an hour
- [x] Log each nudge and how you responded (fixed within N seconds or ignored), for insights later. → `reminders_log` type `nudge`: fixed, or ignored if still poor after 3 min
- [x] Settings: which ladder steps are enabled, and their intensity. → Settings → Nudges, with "Preview glow" and "Send a test"

**Done when:** an alpha tester can slouch for 30 seconds or more and correct it without feeling interrupted, and nothing fires during fullscreen.

> ⚠️ **Status:** built; typecheck, lint, Clippy and build pass. **Not verified (tests skipped):** the glow, toasts and chime in the real app, and suppression during fullscreen. Alpha-tester feel is a Phase 27 check.

#### Phase 16 — Break, eye-rest & stretch reminders
**Goal:** Cover the full sedentary-health picture.
- [x] **Sitting/break reminders:** a configurable interval (default 50/10) with a Pomodoro option. Break time is checked using presence detection (were you actually away?). → `posture-core/reminders.ts`; 50/10, 25/5 or custom; done when you're away 5+ min
- [x] **Eye rest:** a 20-20-20 reminder (every 20 min, look 20 ft away for 20 s) with a small 20-second countdown overlay. → corner reminder card window that never takes focus (`src-tauri/src/reminder.rs`)
- [x] **Stretch routines:** 6–10 short guided stretches covering neck, shoulders, wrists, back, and eyes. Each has a looping animation or illustration, a timer, and instructions. → 8 stretches, 3 routines, animated stick figure (`src/stretches/`)
- [ ] Optional: use the camera to confirm a stretch was done (e.g., arms up detected). → **not done** (optional; post-v1 backlog)
- [x] Snooze, skip, and "done" actions, all logged. → `reminders_log` (break / eye / stretch)
- [x] Reminders use the same focus-aware suppression as nudges, deferring until fullscreen ends. → also quiet hours and pauses

**Done when:** all three reminder types fire on schedule, respect focus mode, and log your responses.

> ⚠️ **Status:** built; typecheck, lint, Clippy and build pass. **Not verified (tests skipped):** reminders firing on schedule in the real app, the corner card not stealing focus, and deferral during fullscreen.

#### Phase 17 — Hydration tracking
**Goal:** Cover the hydration job-to-be-done in a lightweight way.
- [x] Set a daily water goal (default based on body weight, or a manual value). → manual by default (2.0 L); "from my weight" ≈ 33 ml/kg, kept within 1.5–3.5 L
- [x] Log water in one click from the tray or a global hotkey, with preset cup sizes. → tray, **Ctrl+Alt+W** (`src-tauri/src/hotkey.rs`), cup buttons on Today, and the reminder card
- [x] Smart reminders: only if you haven't logged in X minutes **and** you're present. → default 60 min, only while below today's goal; same corner card and muting as other reminders
- [x] Show a progress ring on the dashboard. → `WaterCard` on Today

**Done when:** logging water takes one click, and reminders feel helpful rather than spammy.

> ⚠️ **Status:** built; typecheck, lint, Clippy and build pass. **Not verified (tests skipped):** the hotkey and water reminder in the real app. If another app already owns Ctrl+Alt+W, the hotkey is skipped (logged) and everything else still works.

#### Phase 18 — Settings
**Goal:** Every behavior is adjustable in one place.
- [x] Sections: → `pages/Settings.tsx` with a jump row; Reminders keeps its own page (summary + link here)
  - Camera (device, fps mode)
  - Posture (sensitivity, recalibrate, issue toggles)
  - Nudges (ladder, intensity, sound)
  - Reminders (intervals for break, eye, stretch, water)
  - Quiet hours
  - Startup
  - Appearance
  - Privacy (telemetry opt-in, pause camera)
  - Account
  - About
- [x] Validate inputs and add "Reset to defaults". → ranged inputs; reset keeps calibrations and history, with an inline confirm
- [x] Changes apply live, with no restart.
- [x] Store settings in SQLite so they sync later. → all except the chosen camera, which stays per PC (device ids differ between machines)

**Done when:** every configurable value from earlier phases is reachable and saved.

> ⚠️ **Status:** built; typecheck, lint, Clippy and build pass. New in this phase: posture issue toggles, battery saver, crash-report opt-in (used in Phase 25), pause controls, About with the data folder. **Not verified (tests skipped):** the page in the real app. "Export my data" waits for Phase 31.

#### Phase 19 — Onboarding flow
**Goal:** Go from download to working in under 2 minutes, and build trust.
- [x] Steps: → `pages/Onboarding.tsx` at `/welcome`; steps 4–5 reuse the calibration wizard; goals switch nudges and reminders on/off
  1. Welcome
  2. How it works and privacy promise ("video never leaves your PC")
  3. Camera permission
  4. Framing check
  5. Calibration
  6. Goals (posture, eyes, water, breaks)
  7. Nudge style preview (show the glow)
  8. Auto-start opt-in
  9. Done
- [x] Skippable or resumable; can be re-run from Settings. → step saved to SQLite; existing installs with a calibration skip it
- [x] A first-day tips tooltip tour. → 4 tips, outlines what each describes (`TipsTour.tsx`)

**Done when:** a new tester completes onboarding without help in under 2 minutes.

> ⚠️ **Status:** built; typecheck, lint, Clippy and build pass. **Not verified (tests skipped):** the under-2-minute timing with a new tester; that fits the Phase 27 alpha.

---

### Stage D — Insights & Motivation

#### Phase 20 — Today dashboard & live view
**Goal:** An at-a-glance view of how today is going.
- [x] A live posture score gauge and current state, with an optional mini camera preview and skeleton (toggle). → `pages/Today.tsx`
- [x] Today's cards: sitting time, good-posture %, breaks taken, eye rests, water progress, and streak. → from SQLite (`todayRepo.stats`, refreshed every 30 s) plus the live session; streak card added in Phase 23
- [x] A timeline strip of posture state across the day. → 5-minute blocks from the first monitored minute
- [x] Quick actions: start break, recalibrate, pause.

**Done when:** the dashboard updates in real time and matches the stored data.

> ⚠️ **Status:** built; typecheck, lint, Clippy and build pass. Live parts (score, state, session time) update several times a second; stored figures refresh every 30 s. **Not verified (tests skipped):** the page against real stored data.

#### Phase 21 — History & progress charts
**Goal:** Show improvement over time.
- [x] Day, week, and month views using a chart library (Recharts or visx). → small custom SVG charts on the brand tokens instead (`src/charts/`), no extra dependency; days grouped by local time in SQL
- [x] Charts: → one series each, hover/keyboard tooltips, "Show as table" view
  - Average score trend
  - Good-posture % per day
  - Sitting time vs breaks
  - Most common issue
  - Reminder adherence
- [x] A calendar heatmap of posture scores. → last 12 weeks, 5-step teal ramp
- [x] Compare this week with last week. → stat tiles show the change vs the previous day / week / 30 days
- [x] An empty state for brand-new users.

**Done when:** after a week of use, the charts tell an accurate story of your habits.

> ⚠️ **Status:** built; typecheck, lint, Clippy and build pass. **Not verified (tests skipped):** the charts with a real week of data, and a visual check of the rendered charts.

#### Phase 22 — Recommendations engine
**Goal:** Personalized ergonomic advice, as promised in the PDF.
- [x] A rule-based engine over your aggregated data. Examples: → `posture-core/recommendations.ts`, 13 rules over the last 7 days (`insightsRepo.facts`), each with an evidence line
  - Mostly "lean-in" → suggest raising font size or moving the screen back.
  - Mostly "forward head" → suggest raising the monitor or laptop stand, plus chin-tuck stretches.
  - Score drops after 90 minutes → suggest shorter study blocks.
  - Low water intake in the afternoons → shift reminders.
- [x] A content library of ergonomic tips, each linked to an issue. → issue tips + habit tips + starter tips for new users; actions link to stretches, reminders, settings or recalibration
- [x] Show 1–3 recommendations on the dashboard, dismissible, with "this helped / didn't help" feedback. → "Tips for you" on Today; helped = hidden 14 days, not for me = 30 days and ranked lower, dismiss = 7 days

**Done when:** recommendations are specific to each user's data and change as habits change.

> ⚠️ **Status:** built; typecheck, lint, Clippy and build pass. Facts reload every 10 minutes, so tips follow changing habits. **Not verified (tests skipped):** tips against real data; rule thresholds are first guesses.

#### Phase 23 — Streaks, achievements & weekly summary
**Goal:** Light gamification for a Gen-Z, TikTok-native audience.
- [x] Daily streak: you hit your good-posture goal for the day. → `posture-core/achievements.ts`; goal = 70% good of judged time (50–90% in Settings › Posture), needs 30 judged minutes; days without study are rest days and don't break it; streak card on Today
- [x] About 15 achievements, e.g., "First Calibration", "7-Day Streak", "Hydration Hero", "20-20-20 Master", "Night Owl Saver". → 16 badges with progress bars on the new Achievements page; unlocks stored in the `achievements` table
- [x] A weekly summary card every Sunday or Monday, with an export-as-image option for sharing (the social job-to-be-done). → last week's card on Today Mon–Wed until closed, any week on Achievements; 1080×1350 PNG drawn on a canvas, "Copy image" (clipboard) or "Save image" (Pictures\Re-Align via the `save_image` command)
- [x] Celebrations should be subtle and never interrupt. → a small corner note that fades after 6 s (only for unlocks while the app runs) plus a count on the sidebar link; no notifications or sounds

**Done when:** achievements unlock correctly, and the weekly card can be generated and shared.

> ⚠️ **Status:** built; typecheck, lint, Clippy and build pass. Progress refreshes at start, every 5 minutes, and soon after a calibration or a drink. **Not verified (tests skipped):** unlocks against real data, the exported image's look, and clipboard copy in WebView2.

---

### Stage E — MVP Hardening

#### Phase 24 — Performance & resource optimization
**Goal:** Meet the success metrics from Phase 0.
- [ ] Profile CPU, GPU, and RAM over a 4-hour session. → **not run (tests skipped)**; needs a real study session with Task Manager / `spikes/` scripts
- [x] Adaptive fps: drop to 2 fps when posture has been stable, and rise when it changes. → `posture-core/stability.ts`: same judged state, frames agreeing with it and score within ±6 for 45 s → 2 fps ("stable" mode); any disagreeing frame, state change or score swing → full rate at once
- [x] Pause inference when you're away, the PC is locked, or the screen is asleep (listen for session lock events in Rust). → away was already 2 fps (Phase 10); `src-tauri/src/power.rs` listens for session lock and console display on/off on a message-only window and the camera is released ("Paused — PC locked" / "Paused — screen off") until Windows is back
- [x] A battery saver mode on laptops when unplugged. → battery saver from Phase 18, plus "Graphics for analysis" in Settings › Camera: **Auto** (default) puts WebView2 on the integrated GPU when the app starts on battery (`--force_low_power_gpu`), or always integrated, or Windows' choice; applies at next start
- [ ] Look for memory leaks in a 24-hour soak test. → **not run (tests skipped)**
- [x] Check startup time is under 2 seconds to the tray. → measured on every launch (`src-tauri/src/startup.rs`) and shown in Settings › About; **not yet checked against the target**
- Memory work (spike decision): WebView2 asked for its low memory target while hidden in the tray; page content unmounts after a minute in the tray (monitoring keeps running); History, Achievements, Stretches, Onboarding and Debug load on first visit (main bundle 223 → 86 kB)

**Done when:** background CPU is under 5%, RAM is under 250 MB, and there are no leaks over 24 hours.

> ⚠️ **Status:** built; typecheck, lint, Clippy, build and `tauri build --debug` pass. **Not verified (tests skipped):** none of the targets above has been measured. Risks to check first: the WebView2 low memory target must not slow the hidden pose loop (remove `set_low_memory` in `window.rs` if it does), lock/screen-off events on a real lock, and posture tracking still feeling responsive at 2 fps.

#### Phase 25 — Logging, error handling & crash reporting
**Goal:** Know when things break in the field.
- [x] Structured logs with `tauri-plugin-log` and rotating files. → `src-tauri/src/diagnostics.rs`: `%LOCALAPPDATA%\com.realign.app\logs\realign.log`, 1 MB, last 5 kept, local time, level + target per line; console warnings/errors and uncaught errors from all three windows are forwarded (`src/diagnostics/logging.ts`)
- [x] A React error boundary and a Rust panic hook. → a page-level boundary (sidebar and monitoring keep working, "Try again" / "Report a bug") plus one around the whole app; the panic hook logs and writes `crash-pending.json`, picked up on the next launch
- [x] Opt-in crash reporting (Sentry free tier) with personal data scrubbed. → `@sentry/browser` 11, only while Settings › Privacy › Send crash reports is on; no user info, cookies, headers or bodies; names, user paths, emails and long numbers scrubbed from every event (`src/diagnostics/scrub.ts`); Rust panics sent on the next launch. Needs `VITE_SENTRY_DSN` at build time (`apps/desktop/.env.example`); without it everything stays local
- [x] A "Send feedback / report a bug" form in the app that attaches logs (with consent). → `/feedback` (sidebar › Send feedback, Settings › About, crashed pages): bug / idea / other, optional reply email, logs attached only if ticked (with a preview of exactly what's sent); sends through Sentry's feedback endpoint, or saves a text report to `Documents\Re-Align`

**Done when:** a forced crash shows up in Sentry (when opted in), and users can send feedback from the app.

> ⚠️ **Status:** built; typecheck, lint, Clippy, build and `tauri build --debug` pass. Debug page has buttons for an uncaught JS error, a page crash and a Rust panic. **Not verified (tests skipped):** no Sentry project/DSN exists yet, so nothing has been sent; log rotation and the forced-crash path haven't been run.

#### Phase 26 — Packaging, signing & auto-update
**Goal:** An installer that real users trust.
- [x] A Tauri NSIS installer (per-user install, so no admin is needed) that bundles or bootstraps WebView2. → `bundle.targets: nsis`, `installMode: currentUser`, embedded WebView2 bootstrapper, version read from `apps/desktop/package.json`
- [x] Code signing: → evaluated in `docs/code-signing.md`: closed alpha ships unsigned (testers get "More info → Run anyway" instructions); Azure Trusted Signing eligibility is the open question, OV certificate with cloud signing is the fallback; CI signs automatically once the Azure secrets/variables exist
  - Evaluate **Azure Trusted Signing** (low monthly cost) vs an OV certificate.
  - Without signing, users will see SmartScreen warnings.
- [x] Auto-update with `tauri-plugin-updater` and signed update manifests hosted on GitHub Releases. → hosted in a separate **public** repo `alchemistUser/realign-releases` (the source repo is private); checked a minute after start and every 6 h; "Update ready" banner + Settings › About › Updates; installs only on click; updater key generated at `~/.tauri/realign-updater.key` (back it up!)
- [x] Release channels: `alpha`, `beta`, and `stable`. → one `channel-<name>/latest.json` per channel; stable builds also reach beta/alpha, beta builds reach alpha; pre-release builds default to their own channel
- [x] A CI release workflow triggered by a tag: build, sign, publish. → `.github/workflows/release.yml` on `v*` tags; `docs/releasing.md` has the one-time setup and steps
- [x] A clean uninstall that offers to keep or delete local data. → Tauri's uninstaller "Delete the application data" checkbox (settings, history, calibrations, logs, WebView data); `installer/hooks.nsh` also removes the start-at-login entry

**Done when:** a tester can install from a link, gets auto-updated to the next version, and can uninstall cleanly.

> ⚠️ **Status:** built; typecheck, lint, Clippy and a local signed installer build pass. **Waiting on you:** create `realign-releases` (public), add the `RELEASES_TOKEN` and `TAURI_SIGNING_PRIVATE_KEY` secrets, and back up the updater key. **Not verified (tests skipped):** install, update from one tagged version to the next, and uninstall have not been run; the release workflow has never run.

#### Phase 27 — Closed alpha with interviewees
**Goal:** Validate the offline MVP with real students from the PDF's interviews.
- [ ] Ship the alpha build to 5–12 testers. → **field work (yours)**; needs the Phase 26 release setup first
- [ ] Day 1: watch a tester do onboarding (in person or on a call) without helping. → **field work**
- [x] Days 1–14: daily use, plus an in-app micro-survey after a few nudges ("Was that disruptive?"). → app part built: one-tap "Was that last nudge disruptive?" (Fine / A bit / Very) on the corner card a few seconds after a nudge ends; at most twice a day, 2 h apart, never during fullscreen / DND / quiet hours or over a reminder; closes after 20 s; on by default in pre-release builds (Settings › Privacy › Alpha questions); answers in the local `survey_answers` table (migration 0003)
- [x] At the end: a short interview and a survey (SUS score, focus disruption, perceived pain change). → app part built: "Alpha survey" page (Tools, shown while alpha questions are on): the 10 SUS items, focus disruption, discomfort change, fix-first / keep; computes the SUS score and sends it with the micro-survey tallies via feedback (or saves a file). **Interviews are field work**
- [ ] Triage feedback into must-fix / should-fix / later, then fix the must-fixes. → **after the alpha**
- [ ] Re-check the success metrics against Phase 0. → **after the alpha**

**Done when:** must-fix issues are resolved and 7-day retention is at least 60%. ✅ **Milestone M2 — Offline MVP.**

> ⚠️ **Status:** the in-app survey tools are built; typecheck, lint, Clippy and build pass. **Not verified (tests skipped).** The alpha itself (testers, sessions, interviews, triage, metrics) hasn't happened; M2 stays open until it does.

---

### Stage F — Accounts & Cloud Sync

#### Phase 28 — Supabase backend & schema
**Goal:** The cloud side of local-first sync.
- [x] Create a Supabase project, choosing the region closest to the Philippines (Singapore). → project **realign** (`mwwuwftqtqptbtnbyeuz`) in **Seoul (ap-northeast-2)**, in its own Supabase account; GitHub integration deliberately not connected
- [x] SQL migrations in `supabase/` that mirror the synced tables from §6. → `supabase/migrations/20261019120000_initial_schema.sql`: the 10 synced tables with `user_id`, `updated_at`, `server_updated_at`, `deleted_at` and `device_id`; pushed with `pnpm db:push` after a dry run
- [x] **Row Level Security** on every table: `user_id = auth.uid()`. → select / insert / update / delete policies for `authenticated` only; `anon` has no access; the owner can't be changed; a last-write-wins trigger ignores updates older than the stored row
- [x] Indexes on `(user_id, updated_at)` for incremental pulls. → on `(user_id, server_updated_at)` instead (server clock, set by a trigger), so a PC with a wrong clock can't hide changes; plus time indexes on the big tables
- [x] ~~Separate dev and prod projects~~ → **decision: one project for both**. Supabase CLI as a dev dependency with `pnpm db:link / db:push:dry / db:push / db:new`; no local stack
- [ ] Tests that RLS blocks cross-user access. → **deferred (tests skipped)**; manual checks in `docs/supabase.md`

**Done when:** the schema is deployed and RLS is verified by tests.

> ⚠️ **Status:** deployed on 2026-10-19 to the empty `realign` project. A read-only check showed 10 tables with RLS, 40 policies for authenticated users only, 20 triggers, 10 pull indexes and anon locked out; `supabase db advisors` found no issues. **Waiting on you:** put the project URL and anon key in `apps/desktop/.env.local` before Phase 29. **Not verified:** cross-user RLS tests (deferred). (An earlier deployment to the wrong project, itapon-dev, was fully removed; commit 0ce54f7.)

#### Phase 29 — Authentication in desktop
**Goal:** Sign in from a desktop app securely.
- [x] Email + password, and magic link. → supabase-js (`src/account/`); sign-up asks for email confirmation; "Email me a sign-in link instead"; friendly error messages
- [x] Google OAuth using PKCE, with the system browser and a `realign://auth-callback` deep link (`tauri-plugin-deep-link`). → all flows use PKCE; the callback is handled whether the app was running (forwarded by single-instance) or started by the link; each code is used once; **you still need to create the Google OAuth client** (docs/supabase.md)
- [x] Store tokens in the **Windows Credential Manager** (the Rust `keyring` crate), not localStorage. → `secure_store.rs`, values split into ≤2,000-byte chunks (one credential holds 2,560); only `sb-*` keys allowed
- [x] Refresh tokens and handle sign-out. → supabase-js auto-refresh in the always-running main window; "Sign out on this PC" (local scope; data kept)
- [x] Accounts are **optional**: the app stays fully usable signed-out, and you can sign up later. → nothing else depends on sign-in; without the Supabase settings the Account page explains it isn't set up
- [x] Account screens: sign in, sign up, forgot password. → plus "Set a new password" after a reset link, and a signed-in view; Settings › Account shows the status
- Supabase auth config pushed from `supabase/config.toml`: site URL and redirect URLs `realign://auth-callback`, minimum password 8, email confirmation on

**Done when:** you can sign in with Google and email, sessions survive restarts, and tokens live in the Credential Manager.

> ⚠️ **Status:** built; typecheck, lint, Clippy and build pass; auth config is live (a fresh `config diff` shows no differences). **Waiting on you:** the anon key in `apps/desktop/.env.local`, the Google OAuth client (docs/supabase.md), and custom SMTP before testers sign up. **Not verified (tests skipped):** no sign-in has been tried; deep links, Credential Manager storage and session restore across restarts are untested.

#### Phase 30 — Sync engine
**Goal:** History and settings follow you across PCs, offline-tolerant.
- [x] Track pending local changes with an outbox table. → SQLite migration 0004: `sync_outbox` filled by triggers on every synced table (only rows stamped with this PC's device id, so pulled rows don't bounce back); per-PC settings (setup progress, consent, camera, update channel…) never sync
- [x] Push: batch-upsert pending rows every N minutes and when the app closes. → every 5 minutes, 500 rows per request; tray **Quit** now asks the UI first and pushes for up to ~3.5 s (Rust exits anyway after 5 s); a row the server refuses is logged and skipped instead of blocking the rest
- [x] Pull: fetch rows where `updated_at > last_pulled_at`. → by `server_updated_at` (server clock) per table with a 10 s overlap; pages of 1,000; timestamps normalised to the local ISO format
- [x] Conflicts: last-write-wins per row; append-only logs can't conflict. → server trigger + local `WHERE excluded.updated_at > updated_at`; badges merge per code; the active calibration stays per PC
- [x] First sign-in merge: upload existing local data under the new account. → the first account on a PC claims its data and queues everything once; a different account later is held back ("This PC's data belongs to another account"); Phase 31 adds "sign out and delete data" so the PC can be handed over
- [x] Retry with exponential backoff and an offline queue. → 30 s → 1 → 2 → 5 → 15 min; offline detection; the outbox is the queue
- [x] Sync status in the UI: synced / syncing / offline / error. → Account › Sync (with "Sync now" and pending count) and Settings › Account
- [x] Devices list (from the `devices` table). → Account › Your PCs, named after the Windows computer name
- [ ] Integration tests: two simulated devices edit offline, then converge. → **deferred (tests skipped)**
- Not synced on purpose: `posture_days` (a per-PC rollup; the cloud keeps the minutes). `profile` is synced from Phase 31.

**Done when:** two PCs on the same account converge correctly after offline edits.

> ⚠️ **Status:** built; typecheck, lint, Clippy and build pass. The local migration runs on SQLite, every generated pull statement compiles against the local schema, and every synced column exists in the cloud tables. **Not verified (tests skipped):** no sync has run against Supabase; convergence between two PCs, first-sign-in upload size and quit-time flush are untested.

#### Phase 31 — Account management & data rights
**Goal:** Respect user data rights (RA 10173).
- [x] A profile screen: display name and avatar. → Account › Profile: display name is stored in the `profile` table (one row per user, id = user id) and now syncs; SQLite migration 0005 adds its outbox triggers. The avatar is initials only, so no photo or Storage bucket is needed.
- [x] **Export my data** as JSON or CSV, covering both local and cloud data. → Settings › Privacy › Export my data: a JSON dump of every local table plus CSV for sessions, posture minutes, reminders and water, saved by the Rust `save_export` command to `Documents\Re-Align\realign-export-<stamp>\`. Signed in, the JSON also contains every synced cloud table (paginated) and notes any table that couldn't be read.
- [x] **Delete my account**: a Supabase edge function that removes all of the user's rows and the auth user, with confirmation. → `supabase/functions/delete-account/index.ts` verifies the caller's JWT, then deletes the Auth user with the service role; every `public` table cascades. Account › Delete account requires typing "delete", then offers to wipe this PC's data.
- [x] "Sign out and keep / wipe local data". → Account › Sign out offers **keep** (current behaviour) or **delete data on this PC**: clears the synced tables, local-only tables, outbox and `sync_local` state, then reloads. The same offer appears after account deletion. This also unblocks using a second account on the PC.

**Done when:** export produces complete data, and deletion leaves nothing behind in the cloud.

> ⚠️ **Status:** built; typecheck, lint, Clippy and build pass. **Waiting on you:** deploy the function (`pnpm exec supabase functions deploy delete-account`) and keep `SUPABASE_SERVICE_ROLE_KEY` set as a function secret. **Not verified (tests skipped):** no export or deletion has been run; the Edge Function has never been deployed or called, so the cloud cascade is unproven in practice.

---

### Stage G — Phone Camera Companion

#### Phase 32 — Companion PWA scaffold & phone inference
**Goal:** Turn a phone into a posture camera without installing an app.
- [ ] `apps/companion`: Vite + React PWA, deployed on Vercel. It needs HTTPS for camera access on phones.
- [ ] Rear or front camera selection, plus a "prop your phone to your side" setup guide with an illustration.
- [ ] Run MediaPipe Pose on the phone (reusing `packages/posture-core`).
- [ ] Wake Lock API so the phone screen stays on, with a dimmed "low power" screen.
- [ ] Test on low-to-mid-range Android phones (common among PH students) and iOS Safari.

**Done when:** the phone page runs pose detection at 5 fps or more on a mid-range Android phone.

#### Phase 33 — Pairing & WebRTC transport
**Goal:** A secure, low-latency link from phone to PC.
- [ ] The desktop shows a **QR code** containing a short-lived pairing token and a room id.
- [ ] Signaling goes through **Supabase Realtime** channels (tokens expire in 5 minutes and are single-use).
- [ ] A WebRTC **data channel** carries **landmarks only** (about 33 points × 4 floats, at 5–10 Hz).
- [ ] STUN servers (Google public) for connectivity; a TURN fallback only if testing shows it's needed.
- [ ] A versioned message protocol in `packages/shared-types`: `hello`, `landmarks`, `status`, and `bye`.
- [ ] Works without an account: a guest pairing token is minted by an edge function.
- [ ] Pairing UI on both sides with connection status.

**Done when:** scanning the QR code connects within 5 seconds on the same Wi-Fi and streams landmarks steadily.

#### Phase 34 — Side-view metrics, source switching & resilience
**Goal:** Make the phone view genuinely better than the webcam alone.
- [ ] Side-view metrics: craniovertebral angle proxy and torso flexion (see §5).
- [ ] Separate calibration for the phone source.
- [ ] Source modes: **Webcam only**, **Phone only**, or **Both (fused)**. In fused mode, side view drives slouch detection and front view drives lean-in and tilt.
- [ ] Reconnect automatically; fall back to the webcam if the phone drops; show "Phone disconnected" quietly.
- [ ] Remember the paired phone for one-tap reconnect.
- [ ] Extend the accuracy test harness with side-view fixtures.

**Done when:** fused mode measurably improves slouch detection accuracy, and dropouts recover without user action. ✅ **Milestone M3 — Connected.**

---

### Stage H — Premium Mockup

#### Phase 35 — Premium mockup & entitlement layer
**Goal:** Show the subscription business model visually, without real billing, and give **everyone the full experience**.
- [ ] An **entitlement service** with `getPlan()` that always returns `premium` for now. Every feature check goes through it, so real billing can plug in later without refactoring.
- [ ] A **pricing page** mockup with plan cards, for example:
  - Free
  - Student Monthly (₱99)
  - Student Yearly (₱899)
  - Lifetime

  Prices are placeholders, to be decided against the PDF's revenue model. Include a feature comparison table.
- [ ] A **mock checkout flow**: plan selection, then payment method UI (GCash, Maya, Card — **visual only, no inputs collected or sent**), then a "success" screen.
  - The UI clearly labels it a demo ("Demo mode — no payment taken").
- [ ] A "Manage subscription" mock screen in Account.
- [ ] A "Premium" badge in the UI; **no feature is ever locked**.
- [ ] Notes in `docs/billing-future.md`: a PayMongo or Xendit integration plan (PH-friendly GCash/Maya support), and webhook → entitlement table design.

**Done when:** the full pricing → checkout → success flow is clickable, collects no payment data, and all features stay unlocked.

---

### Stage I — Launch

#### Phase 36 — Legal, privacy policy & compliance
**Goal:** Launch legally and earn trust.
- [ ] A privacy policy written for **RA 10173**: data collected (aggregates only), purpose, retention, rights, and contact.
- [ ] Terms of Service and an **"Not a medical device"** health disclaimer.
- [x] A consent record stored at onboarding (version + timestamp). → saved when "Turn on camera" is pressed (Phase 19); bump `CONSENT_VERSION` when the policy changes
- [ ] Check whether you need to register with the National Privacy Commission at your scale.
- [ ] Third-party license notices (MediaPipe Apache 2.0, etc.) on the About screen.

**Done when:** the legal documents are published and linked in the app, and consent is recorded.

#### Phase 37 — Accessibility, polish & localization prep
**Goal:** Feel finished.
- [ ] Keyboard navigation, focus rings, screen-reader labels, and contrast that meets WCAG AA.
- [ ] Reduced-motion support (the glow and animations respect it).
- [ ] Extract all strings with i18n (`react-i18next`). English at launch, with a Filipino/Taglish translation ready as a stretch goal.
- [ ] Empty, loading, and error states on every screen.
- [ ] Micro-interactions, sound design (soft), and a final pass over icons and illustrations.
- [ ] A high-DPI and multi-monitor check (the overlay appears on the correct screen).

**Done when:** an accessibility checklist passes and there are no placeholder strings or rough edges.

#### Phase 38 — Public beta
**Goal:** Stress-test with a wider audience.
- [ ] Open the beta to about 50–100 students (classmates, TIP organizations, TikTok audience).
- [ ] Opt-in product analytics (PostHog free tier) for funnel events only: onboarding completed, calibration done, daily active, and how often nudges get dismissed.
- [ ] A Discord or Facebook group for feedback.
- [ ] Weekly beta releases through the beta update channel.
- [ ] Track crash-free sessions (target 99.5% or higher), retention, and NPS.

**Done when:** 2–3 weeks pass with no critical bugs, crash-free rate is 99.5% or higher, and retention is healthy.

#### Phase 39 — Landing page & distribution
**Goal:** A place to send people.
- [ ] A landing site (Astro or Next.js on Vercel) with a hero, a demo GIF, features, the privacy promise, pricing (mock), FAQ, and a download button.
- [ ] Download served from GitHub Releases; also consider **winget** and the **Microsoft Store** (the Store reduces SmartScreen friction).
- [ ] A launch content plan for TikTok and Instagram (the persona's main channels), such as "POV: your laptop tells you to stop slouching" short videos.
- [ ] A press kit: logo, screenshots, one-pager.

**Done when:** the site is live, the download works, and launch content is ready.

#### Phase 40 — v1.0 launch
**Goal:** Ship it.
- [ ] Freeze features; run the final regression test pass (including the accuracy harness).
- [ ] Tag `v1.0.0`; publish to the stable channel; switch the landing page to "Download v1.0".
- [ ] Post on the launch channels: TikTok, school groups, Product Hunt (optional), and r/Philippines-friendly communities.
- [ ] Watch crash reports and feedback closely for 72 hours, with a hotfix ready.

**Done when:** v1.0 is public and stable for 72 hours. ✅ **Milestone M4 — v1.0.**

#### Phase 41 — Post-launch operations (ongoing)
**Goal:** Keep it healthy and keep learning.
- [ ] Bi-weekly patch releases and a monthly feature release.
- [ ] Monthly review of metrics: retention, posture score improvement across users, and nudge effectiveness.
- [ ] Keep dependencies up to date (Tauri, MediaPipe, Supabase SDK).
- [ ] Keep the public changelog updated.
- [ ] Re-prioritize the [backlog](#11-post-v1-backlog) every quarter.

---

## 10. Risks & Mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| ~~WebView2 throttles inference while the app is hidden in the tray~~ | — | **Retired by Phase 2 Spike C**: no throttling seen over 7 min hidden |
| Memory over budget (290–330 MB vs 250 MB) | Heavier than promised; matters on 8 GB laptops | Phase 2 found it; trim in Phase 24 or revise target S5 (see docs/spikes.md) |
| WebView2 uses the discrete NVIDIA GPU by default | Battery drain on hybrid laptops | Phase 24: "Auto" uses the integrated GPU (`--force_low_power_gpu`, +130 MB RAM) when started on battery; user can override. Battery drain still to be measured |
| False positives annoy users | Users uninstall | Calibration, hysteresis, minimum durations, sensitivity presets, accuracy harness (Phase 11) |
| Poor lighting / low-end webcams | Bad accuracy | Framing check, lighting tips, visibility gating, lite model |
| High CPU/battery use | Users uninstall | Low fps, adaptive fps, pause when away or locked, GPU delegate (Phase 24) |
| Privacy fears about a camera app | No adoption | On-device only, clear indicator, plain-language consent, open privacy policy |
| Camera conflict with Zoom/Meet | Errors or a frozen camera | Detect busy camera and auto-pause gracefully (Phase 10) |
| SmartScreen "unknown publisher" warning | Fewer installs | Code signing (Phase 26), Microsoft Store listing (Phase 39) |
| Phone WebRTC fails on some networks | Companion unreliable | STUN plus optional TURN; fall back to the webcam; clear error messages |
| Solo-dev burnout or scope creep | Project stalls | Strict phase gates, mock payments, no institution features, a backlog for extras |
| Subscription fatigue (from the PDF) | Future revenue risk | Student pricing, yearly and lifetime options in the mock; validate willingness to pay in the beta survey |

---

## 11. Post-v1 Backlog

- Real payments (PayMongo/Xendit: GCash, Maya, cards) wired into the entitlement layer.
- macOS build (Tauri makes this mostly a packaging and permissions job).
- Blink-rate tracking with MediaPipe Face Landmarker for eye-strain detection.
- Screen-distance estimate in centimeters.
- AI coach: an LLM-generated weekly insight narrative.
- A custom posture classifier trained on opt-in, anonymized landmark data.
- Browser extension or mobile app reminders.
- Friends and study-group challenges (social job-to-be-done).
- University/institution dashboard (the secondary segment from the PDF, if it becomes relevant).
- Wearable integrations.

---

## 12. Open Questions

These don't block Stage A–E work, but should be settled before the phase listed.

1. **Cloud provider (before Phase 28):** Supabase is recommended (auth, Postgres, and realtime signaling in one place, generous free tier). Alternatives are Firebase or PocketBase (self-hosted). OK to keep Supabase?
2. **App name & branding (before Phase 4):** keep "Re:Align" exactly, including the colon? It affects the installer name, the `realign://` deep link, and the domain.
3. **Code signing budget (before Phase 26):** are you willing to pay about $10/month for Azure Trusted Signing, or ship unsigned for alpha/beta?
4. **Mock pricing values (before Phase 35):** should the mock prices back up the PDF's Year 1 revenue of ₱1,440,000? For example, ₱99/month × about 1,200 average subscribers ≈ ₱1.43M/year.
5. **Language (before Phase 37):** English only at launch, or English + Filipino?
6. **Webcam preview default:** should the live camera preview show by default, or be hidden for privacy and opened on demand?
