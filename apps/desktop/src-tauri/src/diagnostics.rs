//! Logs, the panic hook and bug-report helpers (Phase 25).
//!
//! Logs go to `%LOCALAPPDATA%\<identifier>\logs\realign.log` (1 MB, the last 5 kept). A panic
//! is logged and also written to `crash-pending.json`, which the UI picks up on the next launch
//! and reports only if the user opted in. Nothing here leaves the PC by itself.

use std::io::{Read, Seek, SeekFrom};
use std::path::PathBuf;
use std::sync::OnceLock;

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Manager, Runtime};
use tauri_plugin_log::{RotationStrategy, Target, TargetKind, TimezoneStrategy};

const LOG_NAME: &str = "realign";
const CRASH_FILE: &str = "crash-pending.json";
/// How much of the newest log a bug report may include.
const TAIL_BYTES: u64 = 64 * 1024;

static LOG_DIR: OnceLock<PathBuf> = OnceLock::new();

/// `%LOCALAPPDATA%\<identifier>\logs`, the same folder tauri-plugin-log uses on Windows.
fn log_dir_for(identifier: &str) -> Option<PathBuf> {
    std::env::var_os("LOCALAPPDATA").map(|d| PathBuf::from(d).join(identifier).join("logs"))
}

pub fn plugin<R: Runtime>() -> tauri::plugin::TauriPlugin<R> {
    let mut b = tauri_plugin_log::Builder::new()
        .clear_targets()
        .target(Target::new(TargetKind::LogDir {
            file_name: Some(LOG_NAME.into()),
        }))
        .level(log::LevelFilter::Info)
        // Window-system crates are chatty at info.
        .level_for("tao", log::LevelFilter::Warn)
        .level_for("wry", log::LevelFilter::Warn)
        .rotation_strategy(RotationStrategy::KeepSome(5))
        .max_file_size(1024 * 1024)
        .timezone_strategy(TimezoneStrategy::UseLocal);
    if cfg!(debug_assertions) {
        b = b.target(Target::new(TargetKind::Stdout));
    }
    b.build()
}

#[derive(Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CrashReport {
    message: String,
    location: Option<String>,
    version: String,
    at: String,
}

/// Log panics and leave a note for the next launch. Must run before anything else.
pub fn install_panic_hook(identifier: &str, version: String) {
    if let Some(dir) = log_dir_for(identifier) {
        let _ = LOG_DIR.set(dir);
    }
    let previous = std::panic::take_hook();
    std::panic::set_hook(Box::new(move |info| {
        let message = info
            .payload()
            .downcast_ref::<&str>()
            .map(|s| s.to_string())
            .or_else(|| info.payload().downcast_ref::<String>().cloned())
            .unwrap_or_else(|| "panic".into());
        let location = info
            .location()
            .map(|l| format!("{}:{}", l.file(), l.line()));
        log::error!(target: "panic", "{message} at {}", location.as_deref().unwrap_or("?"));
        if let Some(dir) = LOG_DIR.get() {
            let report = CrashReport {
                message,
                location,
                version: version.clone(),
                at: humantime_now(),
            };
            if let (Ok(()), Ok(json)) =
                (std::fs::create_dir_all(dir), serde_json::to_string(&report))
            {
                let _ = std::fs::write(dir.join(CRASH_FILE), json);
            }
        }
        previous(info);
    }));
}

/// Seconds since the Unix epoch, as text (no extra date crate needed).
fn humantime_now() -> String {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_secs().to_string())
        .unwrap_or_default()
}

fn log_dir<R: Runtime>(app: &AppHandle<R>) -> Result<PathBuf, String> {
    app.path().app_log_dir().map_err(|e| e.to_string())
}

/// A crash from the last run, if any. Removed once read, so it's reported at most once.
#[tauri::command]
pub fn take_crash_report(app: AppHandle) -> Option<CrashReport> {
    let path = log_dir(&app).ok()?.join(CRASH_FILE);
    let text = std::fs::read_to_string(&path).ok()?;
    let _ = std::fs::remove_file(&path);
    serde_json::from_str(&text).ok()
}

/// The end of the current log file (the UI scrubs it before showing or sending it).
#[tauri::command]
pub fn recent_logs(app: AppHandle) -> Result<String, String> {
    let path = log_dir(&app)?.join(format!("{LOG_NAME}.log"));
    let mut file = match std::fs::File::open(&path) {
        Ok(f) => f,
        Err(_) => return Ok(String::new()),
    };
    let len = file.metadata().map_err(|e| e.to_string())?.len();
    file.seek(SeekFrom::Start(len.saturating_sub(TAIL_BYTES)))
        .map_err(|e| e.to_string())?;
    let mut bytes = Vec::new();
    file.read_to_end(&mut bytes).map_err(|e| e.to_string())?;
    let text = String::from_utf8_lossy(&bytes);
    // Start at a whole line.
    let start = if len > TAIL_BYTES {
        text.find('\n').map_or(0, |i| i + 1)
    } else {
        0
    };
    Ok(text[start..].to_string())
}

#[tauri::command]
pub fn log_folder(app: AppHandle) -> Result<String, String> {
    Ok(log_dir(&app)?.to_string_lossy().into_owned())
}

/// Save a bug report as text to `Documents\Re-Align` and return the path.
#[tauri::command]
pub async fn save_report(app: AppHandle, text: String) -> Result<String, String> {
    let dir = app
        .path()
        .document_dir()
        .map_err(|e| e.to_string())?
        .join("Re-Align");
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let path = dir.join(format!("realign-report-{}.txt", humantime_now()));
    std::fs::write(&path, text).map_err(|e| e.to_string())?;
    Ok(path.to_string_lossy().into_owned())
}

/// Debug page only: panic on purpose to check the crash pipeline end to end.
#[tauri::command]
pub fn force_panic() {
    panic!("forced test crash from the Debug page");
}
