# Phase 2 — Technical Spikes: Results

> Date: 2026-10-19 · Branch: `spike/phase-2` (throwaway code) · Harness: `apps/desktop` on that branch, scripts in [`spikes/`](../spikes)
> Raw numbers: [`spikes/results/measurements.jsonl`](../spikes/results/measurements.jsonl)

## TL;DR — Decision

**Keep the plan: run pose inference in the WebView2 page with MediaPipe JS/WASM.** The big risk, Spike C, didn't happen. Hidden in the tray for 7 minutes, the page ran at a steady 5 fps with **zero throttling**. The Rust + ONNX fallback is **not needed**, and Phases 5–6 stay as written.

Four findings change later phases (see [Impact on the roadmap](#impact-on-the-roadmap)):
1. **Memory is over budget.** It runs at 290–330 MB against a 250 MB target. WebView2 alone is 145 MB.
2. **WebView2 uses the NVIDIA GPU by default.** It can be forced onto the Iris Xe, but that costs about 130 MB more RAM.
3. **A full-screen overlay looks like a "fullscreen app" to Windows.** That would mute our own nudges. Shrinking it by 1 px fixes it.
4. **Creating a window from a sync Tauri command deadlocks on Windows.** Window-creating commands must be `async`.

## Test machine
| | |
|---|---|
| CPU | Intel Core i5-12500H (16 logical cores) |
| GPU | Intel Iris Xe (integrated) + NVIDIA RTX 3050 Laptop (discrete) |
| RAM | 16 GB |
| Camera | ACER HD User Facing, 640×480 @ 30 used |
| OS / WebView2 | Windows 11 (26200), WebView2 155 |
| Build | Release (`tauri build --no-bundle`), Tauri 2.12, MediaPipe tasks-vision 1.1.1 |

This machine is **stronger than the minimum target** (see [success-criteria.md](success-criteria.md#2-target-hardware--environment)). Re-test on a low-end laptop during the Phase 27 alpha.

## Results by spike

### A — Camera in WebView2 ✅
- `getUserMedia` works inside Tauri. Device listing shows the webcam with its real label, `ACER HD User Facing (04f2:b76f)`.
- **WebView2 shows its own browser-style permission prompt.** It asks once per origin and then remembers.
  - The dev server (`localhost:1420`) and the release build (`tauri://`) are different origins, so the prompt appeared again for release.
- **Follow-up for Phase 5:** a browser-style prompt looks out of place in our app.
  - Handle WebView2's `PermissionRequested` event in Rust and auto-grant the camera for our own origin only.
  - Get consent through our own onboarding screen (Phase 19) instead.

### B — MediaPipe Pose in WebView2 ✅
- The pose model loads in **0.4–0.7 s**, using locally bundled WASM and model files, with no network.
- It holds the target fps exactly at 3, 5, 10, and 15 fps.
- When someone was in view, detection rate was **5/5 frames**.

| Config (5 fps unless noted) | Avg inference / frame |
|---|---|
| lite · GPU (NVIDIA) | 18.4 ms |
| lite · GPU (NVIDIA) · 15 fps | 13.6 ms |
| full · GPU (NVIDIA) | 18.3 ms |
| lite · CPU delegate | 38.4 ms |
| lite · GPU (Iris Xe, forced) | 23.6 ms (first frame 3.2 s for shader warm-up) |

### C — Background throttling (the critical one) ✅
Tested by hiding the window to the tray with `window.hide()` and default browser args, for 7 minutes:

| Measure | Result |
|---|---|
| Frame rate while hidden | **5.0 fps the whole time**, including after the 5-minute mark when Chromium normally starts heavy throttling |
| Longest gap between 1-second metric ticks | **1.02 s** |
| `document.visibilityState` | Stays `"visible"`. WebView2 doesn't report hidden for `hide()` |
| Camera frames while hidden | **Live**: brightness steady around 125 and per-frame sensor noise present, so frames aren't black or frozen |
| Restoring from tray | Instant, with no reload |

- The Tauri `backgroundThrottling` config option is **not supported on Windows**, so we can't use it, but we don't need it.
- The Chromium flags `--disable-background-timer-throttling` etc. were wired up (`SPIKE_NO_THROTTLE=1`) but turned out **not to be needed**.
- **Not directly verified:** pose *detection* while hidden with a person in view. Nobody was at the desk during the hidden runs, so detection read 0 both before and after hiding.
  - The camera-frame check proves the same live frames reach the model, so this is very likely fine.
  - **Verified in Phase 6:** with a person in view and the window hidden for 20 s, the person was detected in 40 of 40 samples at 5 fps.

### D — Resource use (CPU · private memory · GPU 3D) ⚠️
Whole process tree: `desktop.exe` plus every WebView2 child, about 60 s each, window visible unless noted. Nobody was in view, so MediaPipe ran its person detector each frame but not the landmark stage.

| Config | CPU % | RAM (MB) | GPU 3D % |
|---|---|---|---|
| **Idle baseline**: app open, no camera, no pose | 1.2 | **145** | 1.7 |
| lite · GPU (NVIDIA) · 3 fps | 3.7 | 324 | 5.7 |
| lite · GPU (NVIDIA) · 5 fps | 2.2–4.3 | 323–327 | 4–8 |
| lite · GPU (NVIDIA) · 15 fps | 4.9 | 323 | 12.6 |
| full · GPU (NVIDIA) · 5 fps | 3.3 | 294 | 7.4 |
| lite · CPU delegate · 5 fps | 3.9 | 295 | 3.5 |
| lite · GPU (**Iris Xe** via `--force_low_power_gpu`) · 5 fps | 4.9 | **455** | 12.2 |
| lite · GPU (NVIDIA) · 5 fps · **hidden** 1–2 min | 2.2 | 325 | 4.6 |
| lite · GPU (NVIDIA) · 5 fps · **hidden > 5 min** | 2.1 | **255** | 7.7 |

**Against [success criteria](success-criteria.md):**
- **S4, CPU < 5%: ✅ passes in every configuration.**
  - The visible numbers include React re-rendering the debug UI every second. Hidden is lower, at about 2.1%.
- **S5, RAM < 250 MB: ❌ fails.**
  - Camera and pose add about 180 MB on top of WebView2's 145 MB baseline.
  - WebView2 trims to about 255 MB after roughly 5 minutes hidden, so normal tray use sits close to the target.
  - Forcing the Iris Xe adds about 130 MB, because integrated graphics memory comes out of system RAM and counts as private memory.
- **Accuracy vs cost:** the full model costs the same per frame as lite on the NVIDIA GPU. Pick between them on accuracy in Phase 11.

### E — Glow overlay window ✅
- A transparent, borderless, always-on-top window covering the monitor works.
  - Window flags: `WS_EX_TOPMOST`, `WS_EX_LAYERED`, and `WS_EX_TRANSPARENT` (click-through).
  - Clicking anywhere on screen reaches the app underneath, not the overlay.
- The glow (inset amber `box-shadow`, 3 s "breathe" animation) is drawn at the screen edges. A screenshot showed amber-tinted edge pixels and an untouched centre.
- **Gotcha 1, deadlock:** creating the overlay from a **synchronous** Tauri command froze the whole app on Windows. Making the command `async` fixed it.
  - This is a known Tauri-on-Windows rule: any command that creates a window must be `async`.
- **Gotcha 2, self-suppression:** a click-through window exactly the size of the monitor makes Windows report **`QUNS_BUSY` ("fullscreen app")**. Our own focus detection (Spike F) would then mute our own nudges.
  - **Fix confirmed:** make the overlay **1 px shorter** than the monitor. Focus state stays `accepts_notifications` while the overlay is up, and still flips to `busy` for a real fullscreen app.

### F — Fullscreen / Do-Not-Disturb detection ✅
- `SHQueryUserNotificationState` works from Rust through the `windows` 0.62 crate (`Win32_UI_Shell`).
- Real fullscreen gets reported as `busy (fullscreen app)` within about **1 s**, and `accepts_notifications` returns within about 1 s after leaving.
- Pose kept running at 5 fps while fullscreen.
- **Not tested:** Focus Assist / Do-Not-Disturb, which should report `quiet_time`, and PowerPoint presentation mode (`presentation_mode`). Both need you to toggle Windows settings by hand, which can be done any time with the harness.

## Impact on the roadmap

| Finding | Change |
|---|---|
| Inference in WebView2 works hidden | **No change.** Phases 5–6 proceed as planned. Remove the Rust/ONNX fallback from the Phase 2 decision gate |
| `backgroundThrottling` unsupported on Windows | Remove it from the Risks table; the risk is retired |
| RAM 290–330 MB vs the 250 MB target | **Decision needed.** Either revise S5 to "< 350 MB visible, < 275 MB after 5 min in tray", or add memory work to Phase 24 (unload the debug UI, close the main webview when hidden and run inference in a minimal hidden window, smaller input resolution) |
| WebView2 picks the NVIDIA GPU | Phase 24: default to `--force_low_power_gpu` on battery, or always, and measure **battery drain** (the real cost of waking the NVIDIA GPU) against the +130 MB RAM |
| Browser-style camera prompt | Phase 5: grant the camera to our own origin in Rust; consent comes from Phase 19 onboarding |
| Window-creating commands deadlock if sync | Phase 12/15 coding rule: every command that creates a window is `async` |
| Full-monitor overlay triggers `QUNS_BUSY` | Phase 15: overlay is 1 px shorter than the monitor (or excludes our own window from focus checks) |
| `visibilityState` stays `visible` when hidden | Phase 24: we can't rely on `visibilitychange` to detect "in tray". Track tray state in Rust and tell the page |
| First GPU inference takes ~3 s on Iris Xe | Phase 6: warm up the model during the splash or onboarding |
| CPU delegate is viable (38 ms/frame at 5 fps) | Phase 6: keep the CPU fallback for machines without working WebGL |

## How to re-run
1. The harness was removed from `main` in Phase 3. Check out the tag with `git checkout spike-phase-2` (it is the old single-package layout), run `pnpm install`, then run `pnpm tauri build --no-bundle` in `apps/desktop`.
2. Run a scenario:
   ```bash
   bash spikes/run.sh "model=lite;delegate=GPU;fps=5;warmup=90;hide=hide:420"
   ```
   - Scenario keys: `model`, `delegate`, `fps`, `warmup`, `hide=<hide|minimize|offscreen>:<secs>`, `overlay=1`, `fullscreen=<after>:<duration>`.
   - Environment variables: `SPIKE_NO_THROTTLE=1`, `SPIKE_EXTRA_ARGS="--force_low_power_gpu"`, `SPIKE_OVERLAY_INSET=1`.
3. Measure: `powershell -File spikes/measure.ps1 -Seconds 60 -Label "..."`.
4. Run the full Spike D matrix: `bash spikes/matrix.sh`.
5. Check the overlay: `powershell -File spikes/overlay-check.ps1`. It saves a screenshot to `%TEMP%`, so delete it afterwards.

Logs are written to `%TEMP%\realign-spike\` (`metrics.log`, `measurements.jsonl`).
