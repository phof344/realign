//! Main window behaviour: close hides to the tray, and the UI is told whether it's visible
//! (WebView2 keeps `document.visibilityState` at "visible" even when hidden — docs/spikes.md).

use tauri::{AppHandle, Emitter, Manager, Runtime, WebviewWindow, WindowEvent};

pub const MAIN: &str = "main";
/// Passed by the autostart entry so a login launch starts quietly in the tray.
pub const AUTOSTART_ARG: &str = "--autostart";

fn main_window<R: Runtime>(app: &AppHandle<R>) -> Option<WebviewWindow<R>> {
    app.get_webview_window(MAIN)
}

pub fn show_main<R: Runtime>(app: &AppHandle<R>) {
    if let Some(w) = main_window(app) {
        let _ = w.unminimize();
        let _ = w.show();
        let _ = w.set_focus();
        let _ = app.emit("window-visibility", true);
    }
}

pub fn hide_main<R: Runtime>(app: &AppHandle<R>) {
    if let Some(w) = main_window(app) {
        let _ = w.hide();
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
