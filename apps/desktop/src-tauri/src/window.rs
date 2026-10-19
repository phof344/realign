//! Main window behaviour: close hides to the tray, and the UI is told whether it's visible
//! (WebView2 keeps `document.visibilityState` at "visible" even when hidden — docs/spikes.md).

use tauri::{
    AppHandle, Emitter, Manager, Runtime, WebviewWindow, WebviewWindowBuilder, WindowEvent,
};

pub const MAIN: &str = "main";
/// Passed by the autostart entry so a login launch starts quietly in the tray.
pub const AUTOSTART_ARG: &str = "--autostart";

/// Create the main window from `tauri.conf.json` (it has `"create": false`) so it gets the same
/// browser arguments as the other windows.
pub fn create_main(app: &AppHandle) -> tauri::Result<()> {
    let config = app
        .config()
        .app
        .windows
        .iter()
        .find(|w| w.label == MAIN)
        .cloned()
        .ok_or_else(|| tauri::Error::WindowNotFound)?;
    WebviewWindowBuilder::from_config(app, &config)?
        .additional_browser_args(&crate::gpu::browser_args(app))
        .build()?;
    Ok(())
}

/// While hidden in the tray, ask WebView2 to keep its memory low (Phase 24: RAM budget);
/// back to normal when shown. Analysis keeps running either way.
fn set_low_memory<R: Runtime>(w: &WebviewWindow<R>, low: bool) {
    #[cfg(windows)]
    {
        let _ = w.with_webview(move |wv| {
            use webview2_com::Microsoft::Web::WebView2::Win32::{
                COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_LOW,
                COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_NORMAL, ICoreWebView2_19,
            };
            use windows::core::Interface;
            let level = if low {
                COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_LOW
            } else {
                COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_NORMAL
            };
            // SAFETY: called on the webview's thread by `with_webview`; older runtimes
            // without ICoreWebView2_19 just skip this.
            unsafe {
                if let Some(core19) = wv
                    .controller()
                    .CoreWebView2()
                    .ok()
                    .and_then(|core| core.cast::<ICoreWebView2_19>().ok())
                {
                    let _ = core19.SetMemoryUsageTargetLevel(level);
                }
            }
        });
    }
    #[cfg(not(windows))]
    let _ = (w, low);
}

fn main_window<R: Runtime>(app: &AppHandle<R>) -> Option<WebviewWindow<R>> {
    app.get_webview_window(MAIN)
}

pub fn show_main<R: Runtime>(app: &AppHandle<R>) {
    if let Some(w) = main_window(app) {
        let _ = w.unminimize();
        let _ = w.show();
        let _ = w.set_focus();
        set_low_memory(&w, false);
        let _ = app.emit("window-visibility", true);
    }
}

pub fn hide_main<R: Runtime>(app: &AppHandle<R>) {
    if let Some(w) = main_window(app) {
        let _ = w.hide();
        set_low_memory(&w, true);
        let _ = app.emit("window-visibility", false);
    }
}

/// Closing the main window hides it; the app keeps running in the tray until "Quit".
pub fn on_window_event<R: Runtime>(window: &tauri::Window<R>, event: &WindowEvent) {
    if window.label() != MAIN {
        return;
    }
    match event {
        WindowEvent::CloseRequested { api, .. } => {
            api.prevent_close();
            hide_main(window.app_handle());
        }
        WindowEvent::Focused(true) => {
            let _ = window.app_handle().emit("window-visibility", true);
        }
        _ => {}
    }
}

/// For the UI on startup: is the window showing (false after an autostart launch)?
#[tauri::command]
pub fn is_window_visible(app: AppHandle) -> bool {
    main_window(&app)
        .and_then(|w| w.is_visible().ok())
        .unwrap_or(true)
}

/// How long the UI gets to save and sync before the app quits anyway.
const QUIT_GRACE: std::time::Duration = std::time::Duration::from_secs(5);

/// Quit from the tray: let the UI finish (last posture minute, session, sync push), then exit.
/// If the UI doesn't answer in time, exit anyway.
pub fn request_quit<R: Runtime>(app: &AppHandle<R>) {
    if app.emit("quit-requested", ()).is_err() {
        app.exit(0);
        return;
    }
    let app = app.clone();
    std::thread::spawn(move || {
        std::thread::sleep(QUIT_GRACE);
        app.exit(0);
    });
}

/// The UI is done and the app can close.
#[tauri::command]
pub fn quit_now(app: AppHandle) {
    app.exit(0);
}

/// Windows computer name, for the devices list ("DESKTOP-ABC123").
#[tauri::command]
pub fn device_name() -> String {
    std::env::var("COMPUTERNAME").unwrap_or_else(|_| "This PC".into())
}
