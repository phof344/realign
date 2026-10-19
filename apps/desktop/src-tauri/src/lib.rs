// Phase 2 spike harness — throwaway code, see docs/spikes.md.
use std::fs::OpenOptions;
use std::io::Write;
use std::path::PathBuf;
use std::time::{SystemTime, UNIX_EPOCH};

use tauri::menu::{Menu, MenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Manager, PhysicalPosition, WebviewUrl, WebviewWindowBuilder};

const DEFAULT_ARGS: &str = "--disable-features=msWebOOUI,msPdfOOUI,msSmartScreenProtection";
// Chromium switches that stop hidden/occluded pages from being throttled.
const NO_THROTTLE_ARGS: &str = " --disable-background-timer-throttling --disable-renderer-backgrounding --disable-backgrounding-occluded-windows";

fn browser_args() -> String {
    let mut args = DEFAULT_ARGS.to_string();
    if std::env::var("SPIKE_NO_THROTTLE").as_deref() == Ok("1") {
        args.push_str(NO_THROTTLE_ARGS);
    }
    if let Ok(extra) = std::env::var("SPIKE_EXTRA_ARGS") {
        args.push(' ');
        args.push_str(&extra);
    }
    args
}

fn log_path() -> PathBuf {
    let dir = std::env::temp_dir().join("realign-spike");
    let _ = std::fs::create_dir_all(&dir);
    dir.join("metrics.log")
}

fn now_ms() -> u128 {
    SystemTime::now().duration_since(UNIX_EPOCH).unwrap().as_millis()
}

#[tauri::command]
fn log_metric(line: String) {
    if let Ok(mut f) = OpenOptions::new().create(true).append(true).open(log_path()) {
        let _ = writeln!(f, "{} {}", now_ms(), line);
    }
}

#[tauri::command]
fn browser_args_in_use() -> String {
    browser_args()
}

/// Hands-free scenario, e.g. SPIKE_AUTO="model=lite;delegate=GPU;fps=5;warmup=30;hide=hide:420"
#[tauri::command]
fn auto_config() -> Option<String> {
    std::env::var("SPIKE_AUTO").ok()
}

/// Spike F: is the user fullscreen / presenting / in Do-Not-Disturb?
#[tauri::command]
fn focus_state() -> String {
    #[cfg(windows)]
    {
        use windows::Win32::UI::Shell::*;
        match unsafe { SHQueryUserNotificationState() } {
            Ok(s) => match s {
                QUNS_NOT_PRESENT => "not_present (locked/screensaver)",
                QUNS_BUSY => "busy (fullscreen app)",
                QUNS_RUNNING_D3D_FULL_SCREEN => "d3d_fullscreen (game/video)",
                QUNS_PRESENTATION_MODE => "presentation_mode",
                QUNS_ACCEPTS_NOTIFICATIONS => "accepts_notifications",
                QUNS_QUIET_TIME => "quiet_time",
                QUNS_APP => "app (Windows Store fullscreen)",
                _ => "unknown",
            }
            .to_string(),
            Err(e) => format!("error: {e}"),
        }
    }
    #[cfg(not(windows))]
    {
        "unsupported".into()
    }
}

/// Spike C: different ways of getting the main window out of sight.
#[tauri::command]
fn hide_main(app: AppHandle, mode: String, restore_after_secs: Option<u64>) -> Result<(), String> {
    let w = app.get_webview_window("main").ok_or("no main window")?;
    log_metric(format!("event hide_main mode={mode}"));
    match mode.as_str() {
        "hide" => w.hide(),
        "minimize" => w.minimize(),
        "offscreen" => w.set_position(PhysicalPosition::new(-32000, -32000)),
        _ => return Err("unknown mode".into()),
    }
    .map_err(|e| e.to_string())?;
    // The restore timer lives in Rust because JS timers are exactly what we suspect gets throttled.
    if let Some(secs) = restore_after_secs {
        std::thread::spawn(move || {
            std::thread::sleep(std::time::Duration::from_secs(secs));
            show_main(&app);
        });
    }
    Ok(())
}

/// Spike F helper: put the main window in real fullscreen so Windows reports "busy".
#[tauri::command]
fn set_main_fullscreen(app: AppHandle, on: bool) -> Result<(), String> {
    let w = app.get_webview_window("main").ok_or("no main window")?;
    log_metric(format!("event fullscreen={on}"));
    w.set_fullscreen(on).map_err(|e| e.to_string())
}

fn show_main(app: &AppHandle) {
    if let Some(w) = app.get_webview_window("main") {
        log_metric("event show_main".into());
        let _ = w.unminimize();
        let _ = w.show();
        let _ = w.center();
        let _ = w.set_focus();
    }
}

/// Spike E: transparent, always-on-top, click-through glow overlay.
/// Must be async: creating a window from a sync command deadlocks on Windows.
#[tauri::command]
async fn overlay(app: AppHandle, on: bool) -> Result<(), String> {
    if !on {
        if let Some(w) = app.get_webview_window("overlay") {
            w.close().map_err(|e| e.to_string())?;
        }
        return Ok(());
    }
    if app.get_webview_window("overlay").is_some() {
        return Ok(());
    }
    let main = app.get_webview_window("main").ok_or("no main window")?;
    let monitor = main
        .primary_monitor()
        .map_err(|e| e.to_string())?
        .ok_or("no monitor")?;
    let size = monitor.size();
    let scale = monitor.scale_factor();
    // A window exactly the size of the monitor makes Windows report "fullscreen app running"
    // (QUNS_BUSY). SPIKE_OVERLAY_INSET shrinks the overlay by N physical pixels to test the fix.
    let inset: u32 = std::env::var("SPIKE_OVERLAY_INSET")
        .ok()
        .and_then(|v| v.parse().ok())
        .unwrap_or(0);
    let w = WebviewWindowBuilder::new(&app, "overlay", WebviewUrl::App("overlay.html".into()))
        .title("Re:Align overlay")
        .additional_browser_args(&browser_args())
        .transparent(true)
        .decorations(false)
        .shadow(false)
        .always_on_top(true)
        .skip_taskbar(true)
        .focused(false)
        .resizable(false)
        .position(0.0, 0.0)
        .inner_size(size.width as f64 / scale, (size.height - inset) as f64 / scale)
        .build()
        .map_err(|e| e.to_string())?;
    w.set_ignore_cursor_events(true).map_err(|e| e.to_string())?;
    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .setup(|app| {
            log_metric(format!("event start args=\"{}\"", browser_args()));
            WebviewWindowBuilder::new(app, "main", WebviewUrl::default())
                .title("Re:Align — Phase 2 spikes")
                .inner_size(1100.0, 820.0)
                .additional_browser_args(&browser_args())
                .build()?;

            let show = MenuItem::with_id(app, "show", "Show window", true, None::<&str>)?;
            let quit = MenuItem::with_id(app, "quit", "Quit", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&show, &quit])?;
            TrayIconBuilder::new()
                .icon(app.default_window_icon().unwrap().clone())
                .tooltip("Re:Align spike")
                .menu(&menu)
                .show_menu_on_left_click(false)
                .on_menu_event(|app, e| match e.id.as_ref() {
                    "show" => show_main(app),
                    "quit" => app.exit(0),
                    _ => {}
                })
                .on_tray_icon_event(|tray, e| {
                    if let TrayIconEvent::Click {
                        button: MouseButton::Left,
                        button_state: MouseButtonState::Up,
                        ..
                    } = e
                    {
                        show_main(tray.app_handle());
                    }
                })
                .build(app)?;
            Ok(())
        })
        .on_window_event(|window, event| {
            // Closing the main window hides it to the tray instead of quitting.
            if let tauri::WindowEvent::CloseRequested { api, .. } = event {
                if window.label() == "main" {
                    api.prevent_close();
                    let _ = window.hide();
                    log_metric("event hide_main mode=close".into());
                }
            }
        })
        .invoke_handler(tauri::generate_handler![
            log_metric,
            browser_args_in_use,
            auto_config,
            focus_state,
            hide_main,
            set_main_fullscreen,
            overlay
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
