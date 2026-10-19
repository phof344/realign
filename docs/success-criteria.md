# Re:Align — Success Criteria & Target Hardware

> Measurable targets for v1.0, including when and how each one is checked.
> Status: v1.0 draft · Phase 0 · 2026-10-19

## 1. Success metrics

| # | Area | Metric | Target | Measured how | Checked at |
|---|---|---|---|---|---|
| S1 | Accuracy | The classifier agrees with human labels (good / slouch / lean / tilt) | **≥ 85%** | Replay harness over labeled landmark fixtures | Phase 11, 34, 40 |
| S2 | Accuracy | False "Poor" alerts during 5 min of good, natural posture | **0** | Fixture replay plus a live self-test | Phase 9, 11 |
| S3 | Responsiveness | Time from a sustained slouch starting to the first nudge | **≤ threshold + 5 s** (default 35 s) | Fixture replay with timestamps | Phase 9 |
| S4 | Resources | Background CPU (3 fps, window hidden) | **< 5%** average | Task Manager / `perfmon` over a 1 h session | Phase 2, 24 |
| S5 | Resources | Memory (all processes, including WebView2) | **< 250 MB** | Same as S4 | Phase 2, 24 |
| S6 | Stability | No memory growth over a 24 h soak | **< 10% growth** | Soak test log | Phase 24 |
| S7 | Startup | Cold start until the app is in the tray | **< 2 s** | Stopwatch / log timestamps | Phase 24 |
| S8 | Onboarding | A new user finishes onboarding and calibration unaided | **< 2 min**, at least 80% of testers | Observed alpha sessions | Phase 19, 27 |
| S9 | Non-disruption | "Nudges didn't break my focus" rating | **≥ 4.0 / 5** average | In-app micro-survey plus exit survey | Phase 27, 38 |
| S10 | Retention | Alpha testers still using it on day 7 | **≥ 60%** | Session logs or self-report | Phase 27 |
| S11 | Usability | System Usability Scale (SUS) | **≥ 70** | Exit survey | Phase 27, 38 |
| S12 | Outcome | Testers report less neck/back strain after 2 weeks | **≥ 50%** of testers | Exit survey (self-reported, 1–5 pain scale before and after) | Phase 27 |
| S13 | Reliability | Crash-free sessions | **≥ 99.5%** | Sentry (opted-in users) | Phase 38, 40 |
| S14 | Companion | Phone pairs by QR code on the same Wi-Fi | **≤ 5 s**, at least 90% of attempts | Manual test log | Phase 33 |
| S15 | Privacy | Video frames sent off-device | **0, ever** | Code review plus network inspection | Phase 33, 36 |

**Gate rule:** a milestone can only be declared done once all of its metrics pass:
- **M1:** S1–S3
- **M2:** S4–S12
- **M3:** S14–S15
- **M4:** all

If a metric misses, either fix the problem or write down a deliberate decision to relax the target, with the reason.

## 2. Target hardware & environment

The **minimum supported** spec is what the success metrics above are measured against.

| Component | Minimum | Typical student setup |
|---|---|---|
| OS | Windows 10 22H2 (64-bit) | Windows 11 23H2+ |
| CPU | Intel Core i5 8th gen / Ryzen 5 3000 series | i5/Ryzen 5, 11th gen+ |
| GPU | Integrated (Intel UHD / Radeon Vega) | Integrated Iris Xe / Radeon 680M |
| RAM | 8 GB | 8–16 GB |
| Camera | Built-in 720p laptop webcam | 720p–1080p built-in or USB |
| WebView2 | Evergreen runtime (preinstalled on Windows 11) | — |
| Network | Not required (fully offline-capable) | Wi-Fi for sync and companion |
| Phone (companion) | Android 10+ with Chrome, iOS 16+ with Safari | Mid-range Android |

**Test lab plan:** test on your own laptop, plus at least two more machines borrowed from alpha testers, and at least one of those should be a low-end laptop with integrated graphics. Run the companion tests on one low-end Android phone and one iPhone.

## 3. Real-world conditions to test against
- Lighting: daylight, warm lamp at night, backlit by a window, dim room.
- Users: with and without glasses, long hair covering the shoulders, hoodies.
- Setups: laptop on a desk, laptop on a bed or lap, external monitor with a webcam on top.
- Interruptions: Zoom/Meet holding the camera, sleep/wake, locking the PC, unplugging the webcam.
