# Competitor Teardown

> Phase 4 · 2026-10-19 · Based on **public listings and developer write-ups only**. The apps were not installed, so treat feature claims as each vendor's own and re-check before quoting them.

## Direct competitors (webcam posture apps)

| App | Platform | Nudge style | Pricing | Notes |
|---|---|---|---|---|
| **SitApp** | Mac (Windows/Linux per some directories) | Corner popup or voice alert | Free 1 h/day; Pro about **$3.99/mo**; App Store also lists about $34.99 and $89.99 (likely yearly and lifetime) | About 3-min setup that learns your posture; on-device; streaks and weekly trends; break/stretch reminders; aware of Zoom/Teams |
| **StopSlouching** | Windows (tray app) | Reminder when posture passes a threshold you set | $40 one-time, or about $2–3/mo; 60-min trial | Closest "Windows tray utility" to us |
| **NeckCure** | Windows | Warning, then **gradual screen dimming** until you sit up | Posture free; blink counting and breaks are Pro at **$3.99/mo** | On-device; baseline set by the user |
| **Dorso**, **Posturr** | macOS | **Blurs the screen**, more strongly the worse the posture | — | Effective, but takes over the screen |
| **Slouch Sniper** | Desktop | Dims the screen "when you sit like a shrimp" | — | Same takeover idea |
| **PostureGuard** (open source) | Desktop (Python + MediaPipe) | Native notifications after calibration | Free | Same core tech as ours (MediaPipe) |
| **PostureCorrector**, **PostureSmart**, **PostuReveal** | Chrome extensions | Alerts / blur | Free | Only work while the browser is open |

## Indirect competitors (habit / focus / hydration)

| App | What to learn from it |
|---|---|
| **Upright GO 2** (wearable) | Vibrates on slouch: instant feedback, but you need hardware (about $80+). Its training-plan framing ("train 15 min/day") works well |
| **Forest / Flora** | Turn focus time into a growing tree: **gentle, positive reinforcement**, strong social sharing (Gen Z) |
| **Opal** | Focus sessions + "screen time" reports; premium, polished, calm aesthetic |
| **Waterllama / Hydro Coach / HidrateSpark** | **One-tap water logging**, cute characters, streaks, daily goal rings |

## Patterns we see

1. **Calibration-first.** Everyone serious does a short "sit up straight" baseline. → We do too (Phase 8), and keep it under 30 s.
2. **Nudges cluster at two extremes:**
   - **Interruptive:** popups, voice, sound. Easy to ignore or turn off. This is the same "alarm fatigue" our interviewees described.
   - **Takeover:** blur or dim the whole screen. Effective but punitive, and it breaks focus, which is the opposite of our promise.
3. **The paywall sits right on the core feature.** Free tiers are capped at 1 h/day, and Pro is about $3.99/mo (about ₱230), which is above the PDF's student budget concern ("subscription fatigue").
4. **On-device privacy is already the norm.** It's table stakes, not a differentiator by itself; we need to *show* it (a camera indicator and a plain-language promise).
5. **Most apps do one job.** Posture *or* water *or* focus. Combining them is rare.
6. **Mac-first market.** Windows options are thinner and plainer, which leaves room for a polished Windows app.

## Where Re:Align should sit

| Dimension | Competitors | Re:Align |
|---|---|---|
| Nudge | Popup/sound, or blur/dim takeover | **Escalation ladder that stays peripheral**: tray tint → soft edge glow → quiet toast → optional sound. Never blurs, dims, or covers content |
| Tone | Corrective ("bad posture!") | **Supportive, a bit playful** ("Chin back a little 🙂"), with positive reinforcement like Forest |
| Scope | Single-purpose | Posture + breaks + 20-20-20 eyes + stretches + water in one tray app |
| Price | $3.99/mo, posture capped at 1 h/day free | Everything unlocked in v1 (mock pricing at about ₱99/mo when billing arrives) |
| Platform | Mac-first | Windows-first, plus phone as a side camera |
| Focus awareness | Some (Zoom/Teams) | Uses the Windows fullscreen/presentation/DND state (Phase 2 Spike F) |

## Ideas worth borrowing
- SitApp-style **"learns your posture in 3 minutes"** messaging, but ours is about 30 s.
- NeckCure's **progressive escalation**, but stopping at the screen edges instead of dimming.
- Forest's **positive visual metaphor** for streaks: something calm that grows.
- Waterllama's **one-tap logging** and goal ring.
- Upright GO's **"training" framing** for the first week.

## Sources
- [SitApp on Capterra](https://www.capterra.com/p/10049908/SitApp/) · [SitApp on the Mac App Store](https://apps.apple.com/us/app/sitapp-posture-reminder/id6768987893?mt=12) · [SitApp on GetApp](https://www.getapp.com/all-software/a/sitapp/) · [Digital Trends on SitApp](https://digitaltrends.com/computing/i-fixed-my-back-sitapp/)
- [NeckCure (Indie Hackers)](https://www.indiehackers.com/product/neckcure) · [StopSlouching (AlternativeTo)](https://alternativeto.net/software/stopslouching/about/) · [Postured alternatives (AlternativeTo)](https://alternativeto.net/software/postured)
- [Dorso (GitHub)](https://github.com/tldev/dorso) · [Dorso write-up](https://feedbagel.com/post/dorso-macos-app-that-blurs-screen-when-detecting-poor-posture) · [desk-ai (GitHub)](https://github.com/psykidlearn/desk-ai)
- [PostureGuard (Peerlist)](https://peerlist.io/barsan/project/posture-guard--smart-posture-detection) · [PostureGuard (hunted.space)](https://hunted.space/product/postureguard) · [Slouch Sniper (Product Hunt)](https://www.producthunt.com/products/slouch-sniper-improve-posture)
- [PostureCorrector extension](https://extensionauditor.com/scan/posturecorrector-posture-assistance-app-glbckpboobaemcfljiijgndjlkcokppi) · [PostureSmart extension](https://extensionauditor.com/scan/posturesmart-correct-your-posture-with-ai-jjdbjpcdikaljelndnmnbacecmipbono) · [PostuReveal extension](https://www.extscope.org/extension/nndcdcicdddjendpifejmmghddpnjhfd)
