//! Auto-update (Phase 26). Each release channel has its own signed manifest, published by the
//! release workflow to the public releases repo; the UI chooses the channel.

use std::sync::Mutex;

use serde::Serialize;
use tauri::{AppHandle, Emitter, Manager, Url};
use tauri_plugin_updater::{Update, UpdaterExt};

/// Where installers and manifests are published (public, so testers need no GitHub account).
const RELEASES: &str = "https://github.com/alchemistUser/realign-releases/releases/download";

/// The update found by the last check, kept until it's installed.
#[derive(Default)]
pub struct PendingUpdate(Mutex<Option<Update>>);

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateInfo {
    version: String,
    current_version: String,
    notes: Option<String>,
    date: Option<String>,
}

fn manifest_url(channel: &str) -> Result<Url, String> {
    let channel = match channel {
        "alpha" | "beta" | "stable" => channel,
        other => return Err(format!("unknown channel: {other}")),
    };
    // One fixed release per channel holds that channel's latest.json.
    Url::parse(&format!("{RELEASES}/channel-{channel}/latest.json")).map_err(|e| e.to_string())
}

/// Look for a newer version on `channel`. Returns None when up to date.
#[tauri::command]
pub async fn check_update(app: AppHandle, channel: String) -> Result<Option<UpdateInfo>, String> {
    let update = app
        .updater_builder()
        .endpoints(vec![manifest_url(&channel)?])
        .map_err(|e| e.to_string())?
        .build()
        .map_err(|e| e.to_string())?
        .check()
        .await
        .map_err(|e| e.to_string())?;
    let info = update.as_ref().map(|u| UpdateInfo {
        version: u.version.clone(),
        current_version: u.current_version.clone(),
        notes: u.body.clone(),
        date: u.date.map(|d| d.to_string()),
    });
    *app.state::<PendingUpdate>()
        .0
        .lock()
        .map_err(|e| e.to_string())? = update;
    Ok(info)
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct Progress {
    downloaded: u64,
    total: Option<u64>,
}

/// Download, verify the signature and run the installer. On Windows the installer closes the
/// app and starts the new version, so this only returns on failure.
#[tauri::command]
pub async fn install_update(app: AppHandle) -> Result<(), String> {
    let update = app
        .state::<PendingUpdate>()
        .0
        .lock()
        .map_err(|e| e.to_string())?
        .take()
        .ok_or("no update to install: check first")?;
    log::info!("installing update {}", update.version);
    let mut downloaded: u64 = 0;
    let progress_app = app.clone();
    update
        .download_and_install(
            move |chunk, total| {
                downloaded += chunk as u64;
                let _ = progress_app.emit("update-progress", Progress { downloaded, total });
            },
            || log::info!("update downloaded, starting installer"),
        )
        .await
        .map_err(|e| e.to_string())?;
    app.restart();
}
