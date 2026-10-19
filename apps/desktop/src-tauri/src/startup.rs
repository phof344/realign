//! Startup timing (Phase 24 target: under 2 s to the tray). Measured from the start of `run()`,
//! which is within a few milliseconds of process start.

use std::sync::OnceLock;
use std::time::Instant;

use serde::Serialize;

static START: OnceLock<Instant> = OnceLock::new();
static TRAY_MS: OnceLock<u64> = OnceLock::new();
static UI_MS: OnceLock<u64> = OnceLock::new();

fn elapsed_ms() -> u64 {
    START.get().map_or(0, |s| s.elapsed().as_millis() as u64)
}

pub fn mark_start() {
    let _ = START.set(Instant::now());
}

/// The tray icon exists.
pub fn mark_tray() {
    let ms = elapsed_ms();
    let _ = TRAY_MS.set(ms);
    log::info!("startup: tray ready after {ms} ms");
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct StartupTimes {
    tray_ms: Option<u64>,
    ui_ms: Option<u64>,
}

/// Called by the UI once its data is loaded and the first real screen is rendered.
#[tauri::command]
pub fn mark_ui_ready() -> StartupTimes {
    let _ = UI_MS.set(elapsed_ms());
    startup_times()
}

#[tauri::command]
pub fn startup_times() -> StartupTimes {
    StartupTimes {
        tray_ms: TRAY_MS.get().copied(),
        ui_ms: UI_MS.get().copied(),
    }
}
