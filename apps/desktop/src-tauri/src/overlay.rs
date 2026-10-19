//! The nudge glow: a transparent, click-through, always-on-top window over the primary screen,
//! and the Windows focus state that decides whether nudging is allowed at all.
//!
//! Lessons from docs/spikes.md: windows are created outside sync commands (sync commands that
//! create windows deadlock on Windows), and the overlay is 1 px shorter than the monitor so
//! Windows doesn't report it as a fullscreen app (which would mute our own nudges).

use std::sync::atomic::{AtomicU64, Ordering};
use std::time::Duration;

use serde::Serialize;
use tauri::{
    AppHandle, Emitter, Manager, PhysicalPosition, PhysicalSize, WebviewUrl, WebviewWindowBuilder,
};

pub const OVERLAY: &str = "overlay";
const FADE_OUT_MS: u64 = 800;

/// Bumped on every show/hide so a pending "hide after fade" can't hide a newer glow.
static GLOW_GENERATION: AtomicU64 = AtomicU64::new(0);

/// Create the overlay once, hidden. Showing it later is instant.
pub fn setup(app: &AppHandle) -> tauri::Result<()> {
    let w = WebviewWindowBuilder::new(app, OVERLAY, WebviewUrl::App("overlay.html".into()))
        .additional_browser_args(&crate::gpu::browser_args(app))
        .title("Re:Align glow")
        .transparent(true)
        .decorations(false)
        .shadow(false)
        .always_on_top(true)
        .skip_taskbar(true)
        .focused(false)
        .focusable(false)
        .resizable(false)
        .visible(false)
        .build()?;
    w.set_ignore_cursor_events(true)?;
    Ok(())
}

/// Cover the primary monitor, minus one pixel so it never looks like a fullscreen app.
fn fit_to_primary(w: &tauri::WebviewWindow) -> tauri::Result<()> {
    if let Some(m) = w.primary_monitor()? {
        let pos = m.position();
        let size = m.size();
        w.set_position(PhysicalPosition::new(pos.x, pos.y))?;
        w.set_size(PhysicalSize::new(size.width, size.height.saturating_sub(1)))?;
    }
    Ok(())
}

#[derive(Clone, Serialize)]
struct GlowPayload {
    on: bool,
    alpha: f64,
}

/// Fade the glow in (`on`) or out. `alpha` is the peak opacity of the edge colour.
#[tauri::command]
pub fn set_glow(app: AppHandle, on: bool, alpha: f64) -> Result<(), String> {
    let w = app
        .get_webview_window(OVERLAY)
        .ok_or("overlay window missing")?;
    let generation = GLOW_GENERATION.fetch_add(1, Ordering::SeqCst) + 1;
    let e = |err: tauri::Error| err.to_string();
    if on {
        fit_to_primary(&w).map_err(e)?;
        w.show().map_err(e)?;
        // Showing can reset these on some Windows builds; reapply.
        w.set_ignore_cursor_events(true).map_err(e)?;
        w.set_always_on_top(true).map_err(e)?;
        w.emit("overlay-glow", GlowPayload { on: true, alpha })
            .map_err(e)?;
    } else {
        w.emit("overlay-glow", GlowPayload { on: false, alpha })
            .map_err(e)?;
        // Hide once the fade-out has finished, unless a newer glow started meanwhile.
        std::thread::spawn(move || {
            std::thread::sleep(Duration::from_millis(FADE_OUT_MS));
            if GLOW_GENERATION.load(Ordering::SeqCst) == generation {
                let _ = w.hide();
            }
        });
    }
    Ok(())
}

/// Whether the user is in something we must not interrupt (docs/spikes.md, Spike F).
/// Returns one of: "ok", "fullscreen", "presentation", "dnd", "locked".
#[tauri::command]
pub fn focus_state() -> String {
    #[cfg(windows)]
    {
        use windows::Win32::UI::Shell::*;
        match unsafe { SHQueryUserNotificationState() } {
            Ok(QUNS_BUSY) | Ok(QUNS_RUNNING_D3D_FULL_SCREEN) | Ok(QUNS_APP) => "fullscreen",
            Ok(QUNS_PRESENTATION_MODE) => "presentation",
            Ok(QUNS_QUIET_TIME) => "dnd",
            Ok(QUNS_NOT_PRESENT) => "locked",
            _ => "ok",
        }
        .to_string()
    }
    #[cfg(not(windows))]
    {
        "ok".to_string()
    }
}
