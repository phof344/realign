# Re:Align — Product Brief

> One-page summary of what we're building and why. Source: *Re:Align Venture Viability Analysis* (TIP Quezon City).
> Status: v1.0 draft · Phase 0 · 2026-10-19

## One-liner
A Windows desktop app that uses your webcam and on-device AI to watch your posture while you study. It nudges you gently, without breaking your focus, and also reminds you to take breaks, rest your eyes, stretch, and drink water.

## Problem
- **87.5%** of university students report musculoskeletal pain, mostly in the lower back and neck (NCBI/PMC, 2025).
- Long, uninterrupted study sessions at a desk cause:
  - neck, back, and wrist strain
  - digital eye fatigue
  - burnout
- **Root causes:**
  - Heavy workloads keep students at the desk for long stretches.
  - Constant screen time strains the eyes.
  - There are no self-care prompts that *don't disrupt* study.
  - Existing wellness apps are either too expensive or too disruptive.

## Validation
| Signal | Result |
|---|---|
| Students interviewed | 12 (10 in person, 2 online) |
| Say the problem is important to solve | 11 / 12 (92%) |
| Dissatisfied with current alternatives | 9 / 12 (75%) |

## Who it's for
**Primary user:** tech-savvy urban college students under strain from heavy study loads.

**Persona: Sophia Reyes**
- 21, studies in a metro area.
- Very comfortable with tech; on TikTok and social media.
- Shops online; likes gaming and entertainment.

**Out of scope for v1:** institutions and universities.

## Jobs-to-be-done
| Type | Job |
|---|---|
| Functional | Study for long hours without pain. Keep good posture, drink enough water, and rest the eyes. Build healthy habits without missing deadlines. |
| Emotional | Feel awake, calm, and focused. Stop worrying about burnout. Feel proud that good grades don't cost their health. |
| Social | Look like a smart, reliable student who handles hard work well, and seem healthy rather than stressed. |

## What they use today and why it fails
| Current alternative | Why it falls short |
|---|---|
| Phone alarms for breaks | Loud and focus-breaking, so students turn them off |
| Basic health/habit apps | Take effort to use; no posture tracking |
| Premium wellness apps | Too expensive per month for students |
| Water bottle on desk, occasional stretching | No structure, easily forgotten |
| Coffee / energy drinks | Treats the symptom (tiredness), not the cause |

## Our solution
Re:Align runs in the system tray and analyzes posture from the webcam, or from a phone camera through the companion. All analysis happens **on the device**. It reacts with a gentle **escalation ladder**:
1. the tray icon changes color
2. a soft glow appears at the screen edge
3. a quiet toast notification
4. optionally, a soft sound

Nudges stay silent during fullscreen apps, presentations, and Do-Not-Disturb.

**v1 features:**
- **Posture:** real-time detection, personal calibration, a posture score, and auto-pause when you step away.
- **Reminders:** breaks, 20-20-20 eye rest, guided stretches, and hydration with a water log.
- **Progress:** a dashboard, history, personalized recommendations, streaks, and achievements.
- **Connected:** optional accounts with cloud sync, and a phone companion that gives a side-view camera.
- **Premium:** a pricing and checkout mockup only. Every user gets every feature.

## Differentiators
1. **Never breaks your flow.** Nudges that don't interrupt are the core promise and the gap competitors leave open.
2. **Uses hardware students already own:** the webcam, plus their phone as an optional extra.
3. **All-in-one:** posture, breaks, eyes, and hydration in one app instead of four.
4. **Private by design:** video never leaves the device, and only aggregated scores are synced.
5. **Fits a student budget:** no paywall in v1.

## Competitive landscape
- **Direct:** SitSense, SitApp, Postura, PostureGuard, PostureCorrector
- **Indirect:**
  - Upright GO 2 (hardware)
  - HidrateSpark, Waterllama, Hydro Coach (hydration)
  - Forest, Flora, Opal (focus)

## Market context
- **Tailwinds:**
  - Edge AI on everyday cameras.
  - Gen Z puts a priority on preventing burnout.
- **Headwinds:**
  - Subscription fatigue.
  - Strict camera and biometric privacy expectations, under RA 10173 (Data Privacy Act).

## Business model
Subscriptions in PHP. For v1, there is **no real billing**: a mock pricing and checkout UI shows the model, and every user gets the premium experience.

**PDF projections:**

| | Year 1 | Year 2 | Year 3 |
|---|---|---|---|
| Revenue | ₱1.44M | ₱3.6M | ₱7.2M |
| Profit | ₱0.46M | ₱2.13M | ₱5.14M |

## Constraints
- **Team:** solo developer.
- **Platform:** Windows 10 (22H2+) and 11 only.
- **Stack:** Tauri v2, React/TypeScript, MediaPipe, SQLite, Supabase.
- **Not a medical device.** The app gives wellness guidance only.

## How we'll know it works
See [success-criteria.md](success-criteria.md).
