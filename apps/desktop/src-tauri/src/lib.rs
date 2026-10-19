mod permissions;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .on_permission_request(permissions::on_permission_request)
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
