//! The reminder card: a small always-on-top window in the top-right corner for break and
//! eye-rest reminders. It can be clicked but never takes keyboard focus, so typing isn't
//! interrupted. (Windows toasts can't carry buttons for unpackaged desktop apps.)

use tauri::{
    AppHandle, Emitter, Manager, PhysicalPosition, Runtime, WebviewUrl, WebviewWindowBuilder,
};

use crate::window;

pub const REMINDER: &str = "reminder";
/// Logical size of the card; scaled for the monitor's DPI when positioned.
const WIDTH: f64 = 360.0;
const HEIGHT: f64 = 168.0;
const MARGIN: f64 = 16.0;

/// Create the card once, hidden (outside a command: creating windows in sync commands deadlocks).
pub fn setup<R: Runtime>(app: &AppHandle<R>) -> tauri::Result<()> {
    WebviewWindowBuilder::new(app, REMINDER, WebviewUrl::App("reminder.html".into()))
        .additional_browser_args(&crate::gpu::browser_args(app))
        .title("Re:Align reminder")
        .inner_size(WIDTH, HEIGHT)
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
    Ok(())
}

/// Top-right corner of the primary monitor's work area (clear of the taskbar).
fn place<R: Runtime>(w: &tauri::WebviewWindow<R>) -> tauri::Result<()> {
    if let Some(m) = w.primary_monitor()? {
        let area = m.work_area();
        let scale = m.scale_factor();
        let x = area.position.x + area.size.width as i32 - ((WIDTH + MARGIN) * scale) as i32;
        let y = area.position.y + (MARGIN * scale) as i32;
        w.set_position(PhysicalPosition::new(x, y))?;
    }
    Ok(())
}

/// Show the card with the given content (the card page renders `payload`).
#[tauri::command]
pub fn show_reminder(app: AppHandle, payload: serde_json::Value) -> Result<(), String> {
    let w = app
        .get_webview_window(REMINDER)
        .ok_or("reminder window missing")?;
    let e = |err: tauri::Error| err.to_string();
    place(&w).map_err(e)?;
    w.emit("reminder-show", payload).map_err(e)?;
    w.show().map_err(e)?;
    w.set_always_on_top(true).map_err(e)?;
    Ok(())
}

#[tauri::command]
pub fn hide_reminder(app: AppHandle) -> Result<(), String> {
    if let Some(w) = app.get_webview_window(REMINDER) {
        w.hide().map_err(|e| e.to_string())?;
    }
    Ok(())
}

/// Bring the main window up, optionally on a given page (e.g. "/stretches").
#[tauri::command]
pub fn open_main(app: AppHandle, route: Option<String>) {
    window::show_main(&app);
    if let Some(route) = route {
        let _ = app.emit("navigate", route);
    }
}
