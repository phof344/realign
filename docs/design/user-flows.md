# User Flows

> Phase 4 · 2026-10-19 · Screens referenced here are wireframed in [wireframes.html](wireframes.html).

## 1. First launch → working in under 2 minutes (S8)

```mermaid
flowchart TD
  A[Install & open] --> B[Welcome]
  B --> C[How it works + privacy promise<br/>'Video never leaves your PC']
  C --> D{Camera permission}
  D -- Allowed --> E[Framing check<br/>shoulders visible? light OK? camera at eye level?]
  D -- Denied / no camera --> D2[Explain + retry<br/>or continue with reminders only]
  E -- Fix tips loop --> E
  E -- Good --> F[Calibration: 'Sit comfortably tall' · 5 s hold]
  F --> G[Pick goals: posture · eyes · water · breaks]
  G --> H[Nudge preview: show the edge glow once]
  H --> I[Start at login? opt-in]
  I --> J[Done → app minimizes to tray<br/>first-day tips tour on next open]
  D2 --> G
```

Rules:
- Every step can be skipped or resumed, and re-run from Settings.
- A missing camera is not a dead end: break, eye, stretch, and water reminders still work.

## 2. A normal study session (background)

```mermaid
flowchart LR
  S[Sit down] --> P{Person present?}
  P -- no --> W[Away: timers paused]
  W --> P
  P -- yes --> M[Monitor posture 3–5 fps]
  M --> C{State}
  C -- Good --> M
  C -- "Drifting / Poor ≥ 30 s" --> N[Nudge ladder → §3]
  N --> M
  M --> T{Sitting ≥ 50 min?}
  T -- yes --> B[Break reminder → §4]
  M --> E{20 min since eye rest?}
  E -- yes --> R[20-20-20 mini overlay]
  M --> H{No water logged in X min<br/>and present?}
  H -- yes --> HW[Hydration toast]
```

## 3. Nudge ladder (never takes over the screen)

```mermaid
flowchart TD
  P[Poor posture sustained ≥ threshold] --> F{Fullscreen / presenting / DND?}
  F -- yes --> Q[Queue silently: tray tint only]
  F -- no --> L1[1 · Tray icon turns amber]
  L1 -- still poor +20 s --> L2[2 · Soft amber glow at screen edges<br/>breathes 3 s, click-through]
  L2 -- still poor +40 s --> L3[3 · Quiet toast with one specific tip<br/>'Chin back a little 🙂']
  L3 -- still poor +60 s & sound enabled --> L4[4 · Soft chime]
  L1 & L2 & L3 & L4 -- fixed --> OK[Glow fades · tray back to green<br/>occasional 'Nice!' after 10 good min]
  OK --> CD[Cooldown: no nudge for N min]
```

- Ladder steps can be switched on or off in Settings.
- Each nudge's outcome (fixed within N seconds, or ignored) is logged for insights.

## 4. Break / eye-rest / stretch

```mermaid
flowchart TD
  R[Reminder due] --> F{Fullscreen?}
  F -- yes --> D[Defer until it ends]
  F -- no --> T[Toast: 'Time for a 5-min break' · Start · Snooze 10 · Skip]
  T -- Start --> S[Stretch player: 3–4 moves, timer, animation]
  S --> V{Optional: camera confirms the move}
  V --> Done[Logged 'done' · streak +1]
  T -- Snooze --> W[Re-fire in 10 min] --> T
  T -- Skip --> L[Logged 'skipped']
  R2[20-20-20 due] --> O[Small 20-s countdown overlay, top-right<br/>'Look at something 6 m away'] --> Done
```

## 5. Phone companion pairing

```mermaid
sequenceDiagram
  participant U as User
  participant D as Desktop app
  participant P as Phone (browser)
  U->>D: Settings → Camera → "Use my phone"
  D->>U: Shows QR code (expires in 5 min)
  U->>P: Scans QR → opens companion page
  P->>U: Camera permission + "prop phone to your side" guide
  P-->>D: Connects (WebRTC, landmarks only)
  D->>U: "Phone connected" + side-view calibration
  Note over D,P: If the phone drops → desktop quietly falls back to the webcam
```

## 6. Account (optional) & premium mock

- **Account:** Settings → Account → Sign in (Google / email). Local data merges into the account; sync status appears in the sidebar footer.
- **Premium mock:** Account → "Plans". Plan cards → mock checkout (GCash / Maya / Card, **visual only**) → "Demo mode — no payment taken" success screen. Every feature stays unlocked whatever is chosen.
