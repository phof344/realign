mod db;
mod hotkey;
mod overlay;
mod permissions;
mod reminder;
mod share;
mod tray;
mod window;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        // Must be first: a second launch just focuses the running app.
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            window::show_main(app)
        }))
        .plugin(
            tauri_plugin_autostart::Builder::new()
                .args([window::AUTOSTART_ARG])
                .build(),
        )
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_notification::init())
        .plugin(
            tauri_plugin_sql::Builder::new()
                .add_migrations(db::DB_URL, db::migrations())
                .build(),
        )
        .on_permission_request(permissions::on_permission_request)
        .on_window_event(window::on_window_event)
        .setup(|app| {
            // Before the UI opens the database (which runs any new migrations).
            if let Err(e) = db::backup_before_migrations(app.handle()) {
                eprintln!("database backup failed: {e}");
            }
            tray::setup(app.handle())?;
            overlay::setup(app.handle())?;
            reminder::setup(app.handle())?;
            hotkey::setup(app.handle());
            // Launched at login: start quietly in the tray.
            if std::env::args().any(|a| a == window::AUTOSTART_ARG) {
                window::hide_main(app.handle());
            }
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            tray::set_tray_state,
            overlay::set_glow,
            overlay::focus_state,
            reminder::show_reminder,
            reminder::hide_reminder,
            reminder::open_main,
            share::save_image,
            window::is_window_visible
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
