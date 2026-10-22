mod db;
mod diagnostics;
mod export;
mod gpu;
mod hotkey;
mod overlay;
mod permissions;
mod power;
mod reminder;
mod secure_store;
mod share;
mod startup;
mod tray;
mod updates;
mod window;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    startup::mark_start();
    let context = tauri::generate_context!();
    // Before any window: every webview must be created with the same browser arguments.
    let gpu = gpu::GpuChoice::decide(&context.config().identifier);
    diagnostics::install_panic_hook(
        &context.config().identifier,
        context.package_info().version.to_string(),
    );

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
        .plugin(diagnostics::plugin())
        // After single-instance: a realign:// link opened while the app runs is forwarded to it.
        .plugin(tauri_plugin_deep_link::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .manage(updates::PendingUpdate::default())
        .plugin(tauri_plugin_notification::init())
        .plugin(
            tauri_plugin_sql::Builder::new()
                .add_migrations(db::DB_URL, db::migrations())
                .build(),
        )
        .manage(gpu)
        .on_permission_request(permissions::on_permission_request)
        .on_window_event(window::on_window_event)
        .setup(|app| {
            // Before the UI opens the database (which runs any new migrations).
            if let Err(e) = db::backup_before_migrations(app.handle()) {
                log::error!("database backup failed: {e}");
            }
            window::create_main(app.handle())?;
            // Sign-in links (realign://auth-callback). The installer registers the scheme too;
            // registering here also covers dev builds and moved installs.
            {
                use tauri_plugin_deep_link::DeepLinkExt;
                if let Err(e) = app.deep_link().register_all() {
                    log::warn!("couldn't register the realign:// link handler: {e}");
                }
            }
            tray::setup(app.handle())?;
            startup::mark_tray();
            overlay::setup(app.handle())?;
            reminder::setup(app.handle())?;
            hotkey::setup(app.handle());
            power::setup(app.handle());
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
            gpu::gpu_info,
            secure_store::secure_get,
            secure_store::secure_set,
            secure_store::secure_remove,
            updates::check_update,
            updates::install_update,
            diagnostics::take_crash_report,
            diagnostics::recent_logs,
            diagnostics::log_folder,
            diagnostics::save_report,
            diagnostics::force_panic,
            export::save_export,
            startup::mark_ui_ready,
            startup::startup_times,
            gpu::set_gpu_preference,
            power::system_state,
            window::is_window_visible,
            window::quit_now,
            window::device_name
        ])
        .run(context)
        .expect("error while running tauri application");
}
