# Re:Align — Where We Left Off & What's Next

*Written 2026-10-22, after Phase 31. Read with [SYSTEM.md](SYSTEM.md) (how it's built) and
[ROADMAP.md](../ROADMAP.md) (the plan).*

---

## 1. Where building stopped

- **Last finished phase:** **Phase 31, account management & data rights.**
- **Next phase:** **Phase 32, companion PWA scaffold & phone inference.**
- **Branch:** everything is on `main`, which is **~25 commits ahead of GitHub** (Phases 12–31 plus
  docs). It has **never been pushed or run through CI**.
- **Cloud:** Supabase project `realign` (ref `mwwuwftqtqptbtnbyeuz`) has the schema, RLS and auth
  settings live. The CLI on the dev PC is logged in to that account and linked. The
  `delete-account` Edge Function is written but **not deployed**.

### Phase-by-phase state

| Phases | State | Notes |
| --- | --- | --- |
| 0–10 | ✅ Done | Phase 7's guided metrics test was skipped |
| **11** | ⏸ **Deferred** | Accuracy harness; milestone **M1** open; thresholds are first guesses |
| 12–23 | ✅ Done | App shell, database, sessions, nudges, reminders, water, settings, onboarding, Today, History, tips, achievements |
| 24 | ✅ Built | Adaptive fps, lock/screen-off pause, GPU choice, memory trimming; **targets not measured** |
| 25 | ✅ Built | Logs, crash handling, feedback; **no Sentry DSN yet** |
| 26 | ✅ Built | Installer, updater, release workflow; **releases repo & secrets not set up** |
| **27** | 🟡 Partial | In-app surveys built; **testers/interviews skipped by your decision**; M2 not formally met |
| 28 | ✅ Done | Schema deployed to `realign` |
| 29 | ✅ Built | Sign-in (email, link, Google, reset); **Google OAuth client not created** |
| 30 | ✅ Built | Sync; **never run against Supabase** |
| 31 | ✅ Built | Profile sync, export, account deletion, keep/wipe sign-out; **Edge Function not deployed** |
| **32** | ⬜ **Next** | Companion PWA |
| 33–41 | ⬜ Not started | |

### The standing rules this project runs on

- **"Start phase N"** → Claude builds it, updates ROADMAP (ticks, notes, ⚠️ status) and CHANGELOG,
  runs typecheck, lint, format, Clippy and build, then **commits automatically on `main`**.
- **Never push unless asked.**
- **Skip tests for now:** no new automated tests and no hands-on/e2e checks.
- **Silent terminal installs only** (no GUI installers, no Visual Studio IDE).
- **Check a cloud target read-only before writing to it.** The Re:Align project is `realign`;
  never touch `itapon-dev` or `schoolfix-production`.
- Keep `docs/alpha-testers.md`, `.env.local` and keys out of git.

---

## 2. Your to-do list (things only you can do)

In rough priority order:

| # | Task | Why | How |
| --- | --- | --- | --- |
| 1 | **Back up `~/.tauri/realign-updater.key`** (password manager) | If it's lost, installed apps can never update again | Copy the file contents somewhere safe |
| 2 | **Push to GitHub** | First CI run on Phases 12–31 will surface any build problems on a clean machine | `git push origin main` |
| 3 | **Try the app once** with your account | Nothing since Phase 7 has been run end to end | `pnpm dev`, create an account, try profile, export, sign-out wipe and account deletion |
| 4 | **Deploy the delete-account function** | Account deletion returns an error until it exists | Confirm the linked project is `realign`, then `pnpm exec supabase functions deploy delete-account` |
| 5 | Google sign-in | The Google button won't work until it's configured | [supabase.md › Turning on Google sign-in](../docs/supabase.md) |
| 6 | Releases repo + secrets | Needed before the first tagged release / auto-update | [releasing.md › One-time setup](../docs/releasing.md) |
| 7 | Sentry project + DSN | Crash reports and in-app "Send" for feedback | `.env.local` `VITE_SENTRY_DSN` + CI secret `SENTRY_DSN` |
| 8 | Custom SMTP (e.g. Brevo) | Built-in email only reaches your team's addresses | [supabase.md › Email sending](../docs/supabase.md) (needed before any other users) |
| 9 | Code signing | Removes the SmartScreen warning | [code-signing.md](../docs/code-signing.md) (before the public beta) |
| 10 | Upgrade Node 20 → 22 LTS | Node 20 is end-of-life | `winget install OpenJS.NodeJS.LTS`, then `pnpm install` |

---

## 3. The verification backlog

Because tests were skipped, these are **built but unproven**. When the "skip tests" rule is
lifted, or at the latest before the public beta (Phase 38), run a verification pass in roughly
this order:

1. **Fresh-install smoke test:** install, onboarding, calibration, a 30-minute session, Today
   and History fill in.
2. **Nudges:** glow, notification and chime timing; muting in fullscreen, presenting and Do Not
   Disturb; quiet hours.
3. **Reminders:** break detection when you actually get up; eye-rest countdown; water reminder;
   the corner card never taking focus.
4. **Sign-in:** email confirm link, sign-in link, reset link, Google (deep links coming back into
   the app); tokens in Credential Manager; still signed in after a restart.
5. **Sync:** first-sign-in upload with real history; two PCs editing offline, then converging;
   profile name reaching the other PC; upload on Quit; other-account block.
6. **Data rights:** export with real history (check every table and that the cloud copy is
   present); deploy the delete-account function and delete a throwaway account (confirm all rows
   are gone); sign out with keep vs delete data, then sign in with a different account.
7. **Performance (Phase 24 targets):** background CPU < 5 %, RAM < 250 MB, no leak over 24 h,
   tray in < 2 s. Check that the WebView2 low-memory mode doesn't slow hidden monitoring.
8. **Updates and uninstall:** tag `v0.1.1-alpha.1`, update from 0.1.0, uninstall with and without
   deleting data.
9. **Crash pipeline:** Debug page crash buttons, with Sentry on.
10. **Phase 11 accuracy harness:** labelled recordings to tune the posture thresholds (this also
    closes milestone M1).

Each phase's "⚠️ Status" block in ROADMAP.md lists its specific gaps.

---

## 4. Next: Phase 32 — Companion PWA scaffold & phone inference

**Goal:** turn a phone into a posture camera without installing an app. The phone runs MediaPipe
itself and sends only landmarks; nothing is stored.

Suggested build plan for this codebase:

1. **Make `apps/companion` a real PWA** (it is still the placeholder): Vite + React app with a
   manifest, service worker / `vite-plugin-pwa`, icons, and an offline shell. It must be served
   over **HTTPS** for camera access, so plan on Vercel.
2. **Camera setup screen:** rear/front camera choice, framing guide with an illustration for
   propping the phone at your side, and clear permission/error states.
3. **On-device inference:** reuse the desktop worker pattern and `packages/posture-core`; load
   MediaPipe Tasks Vision on the phone (WASM, GPU delegate with CPU fallback). Target **≥ 5 fps**
   on a mid-range Android phone.
4. **Wake Lock** (with a dimmed "low power" screen) and a visible pause control.
5. **Device support pass:** test on a mid-range Android and iOS Safari; check thermal/battery
   behaviour over 10 minutes.
6. Update the user manual and ROADMAP/CHANGELOG when it is built.

**Done when:** the phone page runs pose detection at 5 fps or more on a mid-range Android phone.

---

## 5. After Phase 32

| Phase | What | Key dependencies / notes |
| --- | --- | --- |
| **33** | Pairing (QR) + WebRTC data channel carrying landmarks only | Supabase Realtime for signaling; an Edge Function for guest pairing tokens; protocol types in `shared-types` |
| **34** | Side-view metrics, source switching (webcam / phone / both), resilience | Separate phone calibration; fall back to the webcam. **Milestone M3** |
| **35** | Premium **mockup**: entitlement layer (always premium), pricing page, mock checkout (GCash/Maya/Card **visual only**, no data collected), "Demo mode" labels | `entitlement` table already exists locally. Write `docs/billing-future.md` |
| **36** | Legal: RA 10173 privacy policy, Terms, "not a medical device", NPC registration check, license notices | Consent recording already exists (bump `CONSENT_VERSION` when the policy changes) |
| **37** | Accessibility (WCAG AA, reduced motion), i18n extraction (Filipino/Taglish stretch), polish, multi-monitor overlay check | |
| **38** | Public beta (50–100 students), opt-in PostHog funnel events, community group, weekly beta releases | Needs to-do items 2, 6–9 above and the verification backlog |
| **39** | Landing page (Vercel), downloads, winget / Microsoft Store, TikTok/IG content, press kit | |
| **40** | v1.0: feature freeze, regression + accuracy pass, tag `v1.0.0`, launch, 72 h watch. **Milestone M4** | |
| **41** | Ongoing: patch/feature releases, metrics reviews, dependency updates, backlog | |

Post-v1 backlog (ROADMAP §11): real payments (PayMongo/Xendit), macOS, blink tracking, screen
distance, an AI coach, a custom classifier, study-group challenges.

---

## 6. Decisions already made (don't re-litigate without reason)

| Decision | Where recorded |
| --- | --- |
| Tauri + React + MediaPipe, Windows only, solo developer | ROADMAP §2 |
| Payments are a mockup; everyone gets the full experience; no school/university dashboard | ROADMAP §2, Phase 35 |
| Inference stays in WebView2 (no Rust/ONNX), since there's no background throttling | docs/spikes.md |
| Phase 11 deferred | ROADMAP |
| Closed alpha with testers skipped (in-app survey tools kept) | ROADMAP Phase 27 |
| **One Supabase project** (`realign`, Seoul) for dev and prod; GitHub integration off; migrations pushed by hand after a dry run | docs/supabase.md |
| Sync pulls by server time; last write wins; posture_days not synced; active calibration per PC; first account owns a PC's data until "delete data" is chosen | docs/supabase.md, Phases 30–31 |
| Profile display name syncs; the avatar is initials only (no photo, no Storage bucket) | Phase 31 |
| Export is JSON for every table plus CSV for the big ones, saved to `Documents\Re-Align`; no zip | Phase 31 |
| Account deletion uses an Edge Function with the service role; `auth.users` delete cascades to every table | Phase 31 |
| Releases from a separate **public** repo `realign-releases`; alpha/beta/stable channels | docs/releasing.md |
| Ship the alpha unsigned; sign before the public beta | docs/code-signing.md |
| GPU "Auto" = integrated on battery | Phase 24 |

---

## 7. How to resume

1. Open the repo in VS Code and start a Claude session in it.
2. Optionally do to-do items 1–4 above first.
3. Say **"start phase 32"**.
