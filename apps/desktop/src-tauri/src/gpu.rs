//! Which GPU WebView2 (and so the pose model) runs on (Phase 24, docs/spikes.md Spike D).
//!
//! On hybrid laptops WebView2 picks the discrete GPU by default, which wakes it and drains the
//! battery; forcing the integrated GPU costs about 130 MB more RAM. The choice is read once at
//! launch (every window must share the same browser arguments), so a change needs a restart.

use std::path::PathBuf;

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Manager, Runtime};

/// Same defaults wry uses when no arguments are given; ours are appended.
const BASE_ARGS: &str = "--disable-features=msWebOOUI,msPdfOOUI,msSmartScreenProtection";
const FILE: &str = "gpu-preference";

#[derive(Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum GpuPreference {
    /// Integrated GPU when the app starts on battery, Windows' choice when plugged in.
    Auto,
    /// Always the integrated GPU: best battery life, more RAM.
    PowerSaving,
    /// Windows' choice (usually the discrete GPU): least RAM.
    Default,
}

#[derive(Clone, Copy, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct GpuInfo {
    preference: GpuPreference,
    /// What this launch actually uses.
    low_power_in_use: bool,
}

/// `%APPDATA%\<identifier>` without an AppHandle (needed before any window exists).
fn config_dir(identifier: &str) -> Option<PathBuf> {
    std::env::var_os("APPDATA").map(|d| PathBuf::from(d).join(identifier))
}

fn read_preference(identifier: &str) -> GpuPreference {
    config_dir(identifier)
        .and_then(|d| std::fs::read_to_string(d.join(FILE)).ok())
        .and_then(|s| serde_json::from_str(s.trim()).ok())
        .unwrap_or(GpuPreference::Auto)
}

#[cfg(windows)]
fn on_battery() -> bool {
    use windows::Win32::System::Power::{GetSystemPowerStatus, SYSTEM_POWER_STATUS};
    let mut status = SYSTEM_POWER_STATUS::default();
    // ACLineStatus: 0 = on battery, 1 = plugged in, 255 = unknown (desktops report 1).
    unsafe { GetSystemPowerStatus(&mut status) }.is_ok() && status.ACLineStatus == 0
}

#[cfg(not(windows))]
fn on_battery() -> bool {
    false
}

/// Decided once per launch.
pub struct GpuChoice {
    preference: GpuPreference,
    low_power: bool,
}

impl GpuChoice {
    pub fn decide(identifier: &str) -> Self {
        let preference = read_preference(identifier);
        let low_power = match preference {
            GpuPreference::PowerSaving => true,
            GpuPreference::Default => false,
            GpuPreference::Auto => on_battery(),
        };
        Self {
            preference,
            low_power,
        }
    }

    /// Browser arguments for every webview window.
    pub fn browser_args(&self) -> String {
        if self.low_power {
            format!("{BASE_ARGS} --force_low_power_gpu")
        } else {
            BASE_ARGS.to_string()
        }
    }
}

#[tauri::command]
pub fn gpu_info(choice: tauri::State<'_, GpuChoice>) -> GpuInfo {
    GpuInfo {
        preference: choice.preference,
        low_power_in_use: choice.low_power,
    }
}

/// Save the preference for the next launch.
#[tauri::command]
pub fn set_gpu_preference(app: AppHandle, preference: GpuPreference) -> Result<(), String> {
    let dir = app.path().app_config_dir().map_err(|e| e.to_string())?;
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let json = serde_json::to_string(&preference).map_err(|e| e.to_string())?;
    std::fs::write(dir.join(FILE), json).map_err(|e| e.to_string())
}

/// Browser arguments for windows created after startup (overlay, reminder card).
pub fn browser_args<R: Runtime>(app: &AppHandle<R>) -> String {
    app.state::<GpuChoice>().browser_args()
}
