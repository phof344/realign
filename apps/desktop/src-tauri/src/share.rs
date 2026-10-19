//! Saving the weekly summary image (Phase 23) to the user's Pictures folder.

use std::path::PathBuf;

use tauri::{AppHandle, Manager};

const FOLDER: &str = "Re-Align";

/// Write PNG bytes to `Pictures\Re-Align\<file_name>` and return the full path.
/// Only a plain `*.png` file name is accepted, so the page can't write anywhere else.
#[tauri::command]
pub async fn save_image(
    app: AppHandle,
    file_name: String,
    bytes: Vec<u8>,
) -> Result<String, String> {
    let valid = file_name.ends_with(".png")
        && !file_name.is_empty()
        && file_name
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_' || c == '.')
        && !file_name.starts_with('.');
    if !valid {
        return Err(format!("invalid file name: {file_name}"));
    }
    if !bytes.starts_with(&[0x89, b'P', b'N', b'G']) {
        return Err("not a PNG image".into());
    }
    let dir: PathBuf = app
        .path()
        .picture_dir()
        .map_err(|e| e.to_string())?
        .join(FOLDER);
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let path = dir.join(file_name);
    std::fs::write(&path, bytes).map_err(|e| e.to_string())?;
    Ok(path.to_string_lossy().into_owned())
}
