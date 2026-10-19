//! Global hotkey: Ctrl+Alt+W logs a cup of water from anywhere, even with the app in the tray.
//! It goes through the same "tray-action" path as the tray's "Log water".

use tauri::{AppHandle, Emitter, Runtime};
use tauri_plugin_global_shortcut::{Builder, ShortcutState};

pub const LOG_WATER: &str = "ctrl+alt+w";

/// Register the plugin and the hotkey. If another app already owns the shortcut, Re:Align
/// still starts; the hotkey just isn't available (logged).
pub fn setup<R: Runtime>(app: &AppHandle<R>) {
    let plugin = Builder::new().with_shortcuts([LOG_WATER]).map(|b| {
        b.with_handler(|app, _shortcut, event| {
            if event.state == ShortcutState::Pressed {
                let _ = app.emit("tray-action", "water");
            }
        })
        .build()
    });
    match plugin {
        Ok(p) => {
            if let Err(e) = app.plugin(p) {
                log::warn!("water hotkey unavailable: {e}");
            }
        }
        Err(e) => log::warn!("water hotkey unavailable: {e}"),
    }
}
