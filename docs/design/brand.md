# Re:Align — Brand & Design System

> Phase 4 · 2026-10-19 · Tokens live in [`packages/ui/src/theme.css`](../../packages/ui/src/theme.css); see them applied in [wireframes.html](wireframes.html).

## 1. Name & logo
- **Name:** "Re:Align", always with the colon and a capital A.
  - In file names, the exe, and URLs, where a colon isn't allowed, use **ReAlign** / `realign`.
- **Logo idea, the colon *is* the mark:** two dots stacked in a perfect vertical line, a head sitting right over the spine.
  - The **app icon** is a rounded square in teal with two white dots stacked vertically.
  - The **wordmark** is "Re:Align" in Plus Jakarta Sans Bold. In the wordmark, the colon dots take the brand teal.
- **Tray icon states** (16 px, same two dots on a transparent background):

| State | Dots color |
|---|---|
| Good | teal `#008176` |
| Drifting (nudge step 1) | amber `#f5a939` |
| Poor | coral `#e6715b` |
| Paused / away / camera off | grey `#97a9a9`, plus a slash for "paused" |

## 2. Color

All colors are defined in OKLCH. Hex values are close approximations. Contrast ratios are WCAG 2 measurements.

### Brand & status
| Token | Light | Dark | Use |
|---|---|---|---|
| `--primary` (Align Teal) | `oklch(0.54 0.1 185)` ≈ `#008176` | `oklch(0.74 0.11 185)` ≈ `#45c1b4` | Buttons, links, active nav, "good" |
| `--primary-foreground` | white (≈ 4.8:1 ✅) | `#0f1d20` (7.8:1 ✅) | Text on primary |
| `--good` | `oklch(0.7 0.13 155)` ≈ `#51b67a` | same | Good-posture indicators and charts |
| `--drifting` / `--glow` (Glow Amber) | `oklch(0.79 0.15 72)` ≈ `#f5a939` | same | Drifting state, **nudge glow**, tray step 1. Dark text on top (8.7:1 ✅) |
| `--poor` (Soft Coral) | `oklch(0.68 0.15 32)` ≈ `#e6715b` | same | Poor state indicators. **Dark text only** on coral (5.7:1); white fails (3.0:1 ❌) |
| `--destructive` | shadcn red | shadcn red | Delete account and similar. Never used for posture |

**Why not red for bad posture?** Red reads as "error" or "failure". The brand promise is *supportive*, so coral is warm and visible without scolding.

### Neutrals (slightly teal-tinted)
| Token | Light | Dark |
|---|---|---|
| `--background` | `#f7fbfa` | `#071417` |
| `--card` | `#ffffff` | `#0e1d21` |
| `--foreground` | `#0f1d20` (16.6:1) | `#ecf4f2` (16.8:1) |
| `--muted-foreground` | `#5c6c6f` (5.3:1 ✅) | `#97a9a9` (7.6:1 ✅) |
| `--border` | `#dde7e7` | `#273639` |

## 3. Typography
- **Plus Jakarta Sans (variable)** for everything. It's friendly, modern, and reads young without being childish. It's bundled locally through `@fontsource-variable/plus-jakarta-sans` because the app must work offline.
- Numbers on the dashboard use `font-variant-numeric: tabular-nums` so they don't jitter.

| Role | Size / weight |
|---|---|
| Display (score) | 48 / 700 |
| H1 | 24 / 700 |
| H2 | 18 / 600 |
| Body | 14 / 400 |
| Small / caption | 12 / 500 |

## 4. Shape, space, motion
- **Radius:** 12 px for cards (`--radius: 0.75rem`) and fully round for pills and the score ring. Soft shapes say "calm".
- **Spacing:** 4 px base grid. Cards have 16–24 px padding.
- **Motion:** 150–250 ms ease-out for UI. The glow breathes on a 3 s cycle.
  - **Reduced motion** (`prefers-reduced-motion`) turns the breathing off and shows a static glow at 40% opacity.

## 5. Icons
- **Lucide** (`lucide-react`), 1.75 px stroke, 16/20/24 px.
- Common icons:
  - `Activity` (posture)
  - `Eye` (eye rest)
  - `GlassWater` (water)
  - `Coffee` (break)
  - `StretchHorizontal` or `PersonStanding` (stretch)
  - `Smartphone` (companion)
  - `ShieldCheck` (privacy)
  - `Pause`
  - `Flame` (streak)

## 6. Nudge visual language
| Step | Visual | Spec |
|---|---|---|
| 1 · Tray tint | Tray dots turn amber | Immediate |
| 2 · Edge glow | Inset glow on all four screen edges | `box-shadow: inset 0 0 60px 18px` in `--glow` at 55% alpha. Fades in over 600 ms, then breathes between 35% and 100% opacity on a 3 s cycle. Click-through. Overlay window is **1 px shorter than the monitor** so Windows doesn't report it as fullscreen (Phase 2 Spike E) |
| 3 · Toast | Windows toast: app icon, one line, optional "Start stretch" button | Max one per 5 min |
| 4 · Chime | Soft two-note chime, about 30% volume | **Off by default** |
| Recovery | Glow fades out over 800 ms; tray goes back to teal | — |
| Praise | Small toast: "Nice! 10 minutes of great posture ✨" | At most once per hour |

**We never blur, dim, cover, or steal focus.** That's the line between us and the takeover-style competitors (see [competitor-teardown.md](competitor-teardown.md)).

## 7. Voice & copy tone
**Personality:** a supportive study buddy, not a nagging parent or a doctor.

| Do | Don't |
|---|---|
| "Chin back a little 🙂" | "BAD POSTURE DETECTED" |
| "Sit tall, you've got this ✨" | "Warning: slouching" |
| "Time to rest your eyes, look at something far away for 20 s" | "Eye strain alert!" |
| "Nice! 10 minutes of great posture" | (silence when things are good) |
| "Paused while you're in fullscreen" | "Notifications suppressed" |
| "Video never leaves your PC." | "We value your privacy." |

**Rules:**
- **Short:** one line, ideally under 8 words, for nudges.
- **Specific:** name the fix ("chin back", "shoulders down"), not just the problem.
- **Second person, present tense, sentence case.**
- **Emoji:** at most one, only in nudges and praise, never in settings or errors.
- **No medical claims.** Say "may reduce strain", never "cures" or "treats".
- **Taglish later:** strings get extracted in Phase 37, and the tone carries over ("Ayos! 10 minutes na good posture ✨").
