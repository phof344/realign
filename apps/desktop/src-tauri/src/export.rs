//! Saving a data export (Phase 31) to `Documents\Re-Align\realign-export-<timestamp>`.
//!
//! The page builds the files; this only writes them, and only with plain JSON / CSV / text
//! names, so it can't be used to write anywhere else.

use std::path::PathBuf;

use serde::Deserialize;
use tauri::{AppHandle, Manager};

const FOLDER: &str = "Re-Align";
const MAX_FILES: usize = 50;

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ExportFile {
    name: String,
    content: String,
}

fn safe_name(name: &str) -> bool {
    let extension_ok = matches!(
        name.rsplit_once('.').map(|(_, extension)| extension),
        Some("json" | "csv" | "txt")
    );
    !name.is_empty()
        && name.len() <= 120
        && !name.starts_with('.')
        && extension_ok
        && name
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || matches!(c, '-' | '_' | '.'))
}

fn stamp() -> String {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_millis().to_string())
        .unwrap_or_default()
}

/// Write the files to a new folder and return its path.
#[tauri::command]
pub async fn save_export(app: AppHandle, files: Vec<ExportFile>) -> Result<String, String> {
    if files.is_empty() {
        return Err("nothing to export".into());
    }
    if files.len() > MAX_FILES {
        return Err(format!("too many files (at most {MAX_FILES})"));
    }
    for file in &files {
        if !safe_name(&file.name) {
            return Err(format!("invalid file name: {}", file.name));
        }
    }

    let dir: PathBuf = app
        .path()
        .document_dir()
        .map_err(|e| e.to_string())?
        .join(FOLDER)
        .join(format!("realign-export-{}", stamp()));
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    for file in files {
        let path = dir.join(&file.name);
        std::fs::write(&path, file.content).map_err(|e| {
            format!(
                "couldn't write {}: {e}",
                path.file_name().unwrap_or_default().to_string_lossy()
            )
        })?;
    }
    let path = dir.to_string_lossy().into_owned();
    log::info!("data export saved to {path}");
    Ok(path)
}
