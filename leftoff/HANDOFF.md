# Re:Align — Where We Left Off & What's Next

*Written 2026-10-20, after Phase 30. Read with [SYSTEM.md](SYSTEM.md) (how it's built) and
[ROADMAP.md](../ROADMAP.md) (the plan).*

---

## 1. Where building stopped

- **Last finished phase:** **Phase 30, sync engine** (commit `4f9c1a5`).
- **Next phase:** **Phase 31, account management & data rights.**
- **Branch:** everything is on `main`, which is **~23 commits ahead of GitHub** (Phases 12–30 plus
  docs). It has **never been pushed or run through CI**.
- **Cloud:** Supabase project `realign` (ref `mwwuwftqtqptbtnbyeuz`) has the schema, RLS and auth
  settings live. The CLI on the dev PC is logged in to that account and linked.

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
| **31** | ⬜ **Next** | |
| 32–41 | ⬜ Not started | |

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
| 2 | **Push to GitHub** | First CI run on Phases 12–30 will surface any build problems on a clean machine | `git push origin main` |
| 3 | **Try the app once** with your account | Nothing since Phase 7 has been run end to end | `pnpm dev`, create an account, watch Account › Sync and the Supabase Table Editor |
| 4 | Google sign-in | The Google button won't work until it's configured | [supabase.md › Turning on Google sign-in](../docs/supabase.md) |
| 5 | Releases repo + secrets | Needed before the first tagged release / auto-update | [releasing.md › One-time setup](../docs/releasing.md) |
| 6 | Sentry project + DSN | Crash reports and in-app "Send" for feedback | `.env.local` `VITE_SENTRY_DSN` + CI secret `SENTRY_DSN` |
| 7 | Custom SMTP (e.g. Brevo) | Built-in email only reaches your team's addresses | [supabase.md › Email sending](../docs/supabase.md) (needed before any other users) |
| 8 | Code signing | Removes the SmartScreen warning | [code-signing.md](../docs/code-signing.md) (before the public beta) |
| 9 | Upgrade Node 20 → 22 LTS | Node 20 is end-of-life | `winget install OpenJS.NodeJS.LTS`, then `pnpm install` |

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
   upload on Quit; other-account block.
6. **Performance (Phase 24 targets):** background CPU < 5 %, RAM < 250 MB, no leak over 24 h,
   tray in < 2 s. Check that the WebView2 low-memory mode doesn't slow hidden monitoring.
7. **Updates and uninstall:** tag `v0.1.1-alpha.1`, update from 0.1.0, uninstall with and without
   deleting data.
8. **Crash pipeline:** Debug page crash buttons, with Sentry on.
9. **Phase 11 accuracy harness:** labelled recordings to tune the posture thresholds (this also
   closes milestone M1).

Each phase's "⚠️ Status" block in ROADMAP.md lists its specific gaps.

---

## 4. Next: Phase 31 — Account management & data rights

**Goal:** respect user data rights under the Philippine Data Privacy Act (RA 10173). This also
unblocks the "another account on this PC" case left by Phase 30.

Suggested build plan for this codebase:

1. **Profile screen** (Account page): display name, and an avatar optional.
   - Start syncing the `profile` table, which exists locally and in the cloud with `id =
     user id`. Add it to `src/sync/tables.ts` and an outbox trigger (local migration 0005).
   - An avatar needs a Supabase Storage bucket with an RLS policy (new Supabase migration).
     Consider initials-only to keep it small.
2. **Export my data** (Settings › Privacy, already a placeholder row):
   - Local: dump every table from SQLite to JSON (and CSV for the big ones: sessions, minutes,
     logs).
   - Cloud: when signed in, also `select *` the user's rows from each synced table.
   - Save to `Documents\Re-Align` (reuse `save_report`, or a new `save_export` Rust command for
     a zip).
3. **Delete my account:**
   - A Supabase **Edge Function** (`supabase/functions/delete-account`) that verifies the
     caller's JWT and calls `auth.admin.deleteUser(uid)` with the service role. All tables
     cascade on `auth.users` delete.
   - The app needs a typed confirmation ("delete"), then signs out and offers to wipe local data.
   - Deploy with `pnpm exec supabase functions deploy delete-account`. Check the target first.
4. **Sign out and keep / wipe local data:**
   - *Keep:* the current behaviour.
   - *Wipe:* clear the synced tables, `sync_outbox`, `sync_local`'s `account_user_id` and cursors,
     then reset stores (similar to `settings/reset.ts`). This lets a different account use the PC.
5. Update `docs/supabase.md`, the user manual (§13, §16, §18) and ROADMAP.

**Done when:** the export is complete, and deletion leaves nothing in the cloud.

---

## 5. After Phase 31

| Phase | What | Key dependencies / notes |
| --- | --- | --- |
| **32** | Phone companion PWA: phone camera, MediaPipe on the phone, Wake Lock | Deploy `apps/companion` on Vercel (HTTPS required). Test on mid-range Android and iOS Safari. Reuse `posture-core` |
| **33** | Pairing (QR) + WebRTC data channel carrying landmarks only | Supabase Realtime for signaling; an Edge Function for guest pairing tokens; protocol types in `shared-types` |
| **34** | Side-view metrics, source switching (webcam / phone / both), resilience | Separate phone calibration; fall back to the webcam. **Milestone M3** |
| **35** | Premium **mockup**: entitlement layer (always premium), pricing page, mock checkout (GCash/Maya/Card **visual only**, no data collected), "Demo mode" labels | `entitlement` table already exists locally. Write `docs/billing-future.md` |
| **36** | Legal: RA 10173 privacy policy, Terms, "not a medical device", NPC registration check, license notices | Consent recording already exists (bump `CONSENT_VERSION` when the policy changes) |
| **37** | Accessibility (WCAG AA, reduced motion), i18n extraction (Filipino/Taglish stretch), polish, multi-monitor overlay check | |
| **38** | Public beta (50–100 students), opt-in PostHog funnel events, community group, weekly beta releases | Needs to-do items 2, 5–8 above and the verification backlog |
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
| Sync pulls by server time; last write wins; posture_days not synced; active calibration per PC; first account owns a PC's data | docs/supabase.md, Phase 30 |
| Releases from a separate **public** repo `realign-releases`; alpha/beta/stable channels | docs/releasing.md |
| Ship the alpha unsigned; sign before the public beta | docs/code-signing.md |
| GPU "Auto" = integrated on battery | Phase 24 |

---

## 7. How to resume

1. Open the repo in VS Code and start a Claude session in it.
2. Optionally do to-do items 1–3 above first.
3. Say **"start phase 31"**.
