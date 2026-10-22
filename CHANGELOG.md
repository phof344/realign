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
- Design system: competitor teardown, user flows, brand guide, clickable wireframes (`docs/design/`) (Phase 4).
- Brand theme tokens (Align Teal, Glow Amber, Soft Coral; light and dark) and the Plus Jakarta Sans font, bundled offline (Phase 4).
- Camera pipeline: camera service with device memory, default fallback, error handling, busy-retry and unplug recovery; throttled frame grabber (15/5 fps); camera debug page (Phase 5).
- The app grants itself camera access for its own pages, so WebView2 no longer shows a browser-style prompt (Phase 5).
- Pose detection: MediaPipe Pose in a background worker (GPU with CPU fallback, warm-up at startup), One-Euro smoothing with visibility gating, `onLandmarks` stream, skeleton overlay on the debug page (Phase 6).
- MediaPipe WASM and pose model are prepared automatically before dev/build and are no longer committed to git (Phase 6).
- Posture metrics: neck drop, lean-in, shoulder tilt, head roll, head turn and presence, aspect-corrected and normalized by shoulder width, with a 3-second rolling median; live readouts on the debug page (Phase 7).
- Calibration: framing check with fix-it tips, 5-second "sit tall" hold, optional slouch sample, multiple named calibrations with one active, recalibrate prompts; metrics shown relative to the active calibration (Phase 8).
- Posture classifier: Good / Drifting / Poor / Away / Paused with a 30-second "must persist" rule and recovery hysteresis, Relaxed / Balanced / Strict sensitivity, limits tuned to your slouch sample, smoothed 0–100 score, dominant issue with a tip, and events; classifier card on the debug page (Phase 9).
- Presence: away after 10 s out of view, steady return after 2 s, a sitting timer that pauses while away, 5-minute absences count as breaks, 2 fps while away; monitoring pauses with "Paused — camera in use / off" and resumes on its own; presence card on the debug page (Phase 10).
- App shell: tray icon coloured by posture state with quick actions (open, break, water, pause 15 min / 1 h / until tomorrow, resume, quit), close-to-tray, single instance, start at login (hidden in the tray), sidebar navigation with routing, system/light/dark theme, Zustand app store; background frame rate while hidden (Phase 12).
- Local SQLite database: every §6 table with UUID v7 ids and sync columns, versioned migrations with a backup before each new version, typed repositories, one row per monitored minute, 12-month retention with daily roll-ups; loading screen while it opens (Phase 13).
- Study sessions: start when you sit down, end after 30 minutes away or paused (back-dated to when you left) or on quit; active and away time, time in each state and average score, saved every minute; sessions left open by a crash are closed at their last heartbeat; posture minutes linked to their session (Phase 14).
- Nudges: gentle escalation from tray colour to a click-through screen-edge glow (+20 s), a quiet toast with a tip (+40 s) and an optional soft chime (+60 s); fixed posture fades it out with a cooldown; muted during fullscreen, presentations, Do Not Disturb, a locked PC and quiet hours; Focus mode (glow only); occasional "Nice!" praise; outcomes logged; Nudges settings with glow preview (Phase 15).
- Reminders: break reminders after continuous sitting (50/10, 25/5 or custom; done when you actually get up), 20-20-20 eye rest with a countdown, shown on a small corner card that never takes focus; snooze/skip/done logged; muted and deferred during fullscreen, presenting, Do Not Disturb, quiet hours and pauses. Reminders page with settings (Phase 16).
- Stretches: 8 short desk stretches in 3 guided routines with an animated figure, countdown and steps; reachable from the break card and the tray (Phase 16).
- Hydration: daily goal (manual or from body weight), one-click logging from the tray, the Ctrl+Alt+W hotkey, cup buttons and the reminder card, a water reminder only when you're at your desk, below goal and haven't logged for a while, and a progress ring on Today (Phase 17).
- Settings: one page with Camera (device, battery saver), Posture (sensitivity, wait, which issues to watch, recalibrate), Nudges, a Reminders summary, Startup & look, Privacy (pause, crash-report opt-in), Account and About (version, data folder); "Reset to defaults" keeps calibrations and history (Phase 18).
- Onboarding: first-run setup (welcome, how it works and privacy promise, camera, framing check and calibration, goals, nudge preview, start at login, done), skippable and resumable, re-runnable from Settings; consent recorded with a version and time; first-day tips (Phase 19).
- Today dashboard: live score gauge with state and tip (camera preview toggle), sitting time, good-posture %, breaks and eye rests from saved data, water ring, today's posture timeline in 5-minute blocks, most common slip, and quick actions (pause, recalibrate, start break) (Phase 20).
- History: day / week / month views with average score, good posture %, sitting and breaks (each compared with the previous period), good-posture and score charts, sitting time with breaks, most common issues, reminder follow-through, a 12-week calendar heatmap, a table view and an empty state (Phase 21).
- Tips for you: 1–3 personal recommendations on Today from the last week of data (issues, score late in sessions, afternoon slumps, water timing, skipped breaks and eye rests, ignored nudges, long sessions), each with the data behind it and an action; helped / not for me / dismiss feedback; starter tips for new users (Phase 22).
- Streaks and achievements: a daily good-posture goal (adjustable) with a streak that study-free days don't break, 16 badges with progress, a quiet corner note when one unlocks, and a weekly summary (on Today at the start of each week and on the new Achievements page) that can be copied or saved as a shareable image (Phase 23).
- Lower resource use: analysis drops to 2 fps while your posture is steady and speeds back up on any change; the camera is released while the PC is locked or the screen is off; a "Graphics for analysis" setting (integrated GPU on battery by default); WebView2 trims memory and page content unmounts while the app sits in the tray; rarely used pages load on demand; startup time is recorded and shown in Settings › About (Phase 24).
- Diagnostics: rotating log files, a crash screen that keeps the rest of the app running, Rust panics recorded for the next launch, opt-in crash reports with personal details scrubbed, a "Send feedback" page that can attach scrubbed logs (only if you tick the box) or save a report file, a "Show logs" button and crash tests on the Debug page (Phase 25).
- Installer and updates: a per-user Windows installer (no admin needed) with WebView2 included, signed auto-updates from a public releases repo with alpha / beta / stable channels, an "Update ready" banner and Settings › About › Updates, a tag-triggered release workflow, an uninstaller that can keep or delete your data and removes the start-at-login entry, and code-signing options written up in `docs/code-signing.md` (Phase 26).
- Alpha surveys: an occasional one-tap "Was that last nudge disruptive?" on the corner card (at most twice a day, never over a reminder or during focus/quiet hours) and an end-of-alpha survey page with the System Usability Scale, focus disruption and discomfort change; answers stay local until sent or saved; on by default in pre-release builds (Phase 27).
- Cloud schema for accounts and sync: Supabase migration with every synced table, Row Level Security (each user sees only their own rows), last-write-wins and server-time triggers, pull indexes, Supabase CLI scripts and a setup guide (`docs/supabase.md`); deployed to the `realign` project (Phase 28).
- Optional accounts: sign in or create an account with email and password, an emailed sign-in link or Google (in your browser, back through a `realign://` link); forgot / set new password; sessions stored in Windows Credential Manager and refreshed automatically; sign out on this PC keeps your data; Account page and Settings status (Phase 29).
- Sync across PCs when signed in: changes are queued locally and sent every few minutes and on quit, other PCs' changes are pulled and applied (newest wins), existing data uploads on first sign-in, offline-friendly retries, a sync status with "Sync now", and a list of your PCs. Each PC keeps its own active calibration and setup settings (Phase 30).
- Account management and data rights: a profile display name with an initials avatar that syncs across PCs; "Export my data" writes a complete JSON export plus CSV for sessions, minutes, reminders and water, including the cloud copy when signed in; account deletion through a Supabase Edge Function with a typed confirmation; and sign-out choices to keep or delete this PC's data (Phase 31).

### Changed
- Calibrations, posture settings, theme and water are stored in SQLite instead of localStorage; existing data is imported once (Phase 13).
- The camera keeps retrying after a disconnect, so it recovers after sleep/wake (Phase 12).
- Rust crate renamed from `desktop` to `realign` (binary is now `realign.exe`).
- App icon replaced with the Re:Align colon mark (Phase 4).
