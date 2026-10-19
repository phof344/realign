//! Sign-in tokens in the Windows Credential Manager (Phase 29), never in localStorage.
//!
//! supabase-js stores its session through these commands. A session (JWTs plus the user
//! record) can be larger than one credential's 2,560-byte limit, so each value is split into
//! chunks: `<key>` holds the chunk count and `<key>#0`, `<key>#1`, … hold the bytes.

use keyring::{Entry, Error as KeyringError};

const SERVICE: &str = "com.realign.app";
/// Comfortably under CRED_MAX_CREDENTIAL_BLOB_SIZE (2,560 bytes).
const CHUNK: usize = 2000;
const MAX_CHUNKS: usize = 32;

/// Only supabase-js keys (e.g. `sb-<ref>-auth-token`), so this can't become a general
/// credential reader for the page.
fn check_key(key: &str) -> Result<(), String> {
    let ok = key.starts_with("sb-")
        && key.len() <= 128
        && key
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_' || c == '.');
    if ok {
        Ok(())
    } else {
        Err(format!("key not allowed: {key}"))
    }
}

fn entry(name: &str) -> Result<Entry, String> {
    Entry::new(SERVICE, name).map_err(|e| e.to_string())
}

fn chunk_name(key: &str, i: usize) -> String {
    format!("{key}#{i}")
}

fn chunk_count(key: &str) -> Result<Option<usize>, String> {
    match entry(key)?.get_password() {
        Ok(n) => Ok(n.parse().ok()),
        Err(KeyringError::NoEntry) => Ok(None),
        Err(e) => Err(e.to_string()),
    }
}

fn remove_all(key: &str) -> Result<(), String> {
    let count = chunk_count(key)?.unwrap_or(0);
    for i in 0..count.min(MAX_CHUNKS) {
        match entry(&chunk_name(key, i))?.delete_credential() {
            Ok(()) | Err(KeyringError::NoEntry) => {}
            Err(e) => return Err(e.to_string()),
        }
    }
    match entry(key)?.delete_credential() {
        Ok(()) | Err(KeyringError::NoEntry) => Ok(()),
        Err(e) => Err(e.to_string()),
    }
}

#[tauri::command]
pub fn secure_get(key: String) -> Result<Option<String>, String> {
    check_key(&key)?;
    let Some(count) = chunk_count(&key)? else {
        return Ok(None);
    };
    let mut bytes = Vec::new();
    for i in 0..count.min(MAX_CHUNKS) {
        match entry(&chunk_name(&key, i))?.get_secret() {
            Ok(part) => bytes.extend(part),
            // A half-written value (crash mid-write): treat as signed out.
            Err(KeyringError::NoEntry) => return Ok(None),
            Err(e) => return Err(e.to_string()),
        }
    }
    String::from_utf8(bytes)
        .map(Some)
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn secure_set(key: String, value: String) -> Result<(), String> {
    check_key(&key)?;
    let chunks: Vec<&[u8]> = value.as_bytes().chunks(CHUNK).collect();
    if chunks.len() > MAX_CHUNKS {
        return Err("value too large".into());
    }
    remove_all(&key)?;
    for (i, part) in chunks.iter().enumerate() {
        entry(&chunk_name(&key, i))?
            .set_secret(part)
            .map_err(|e| e.to_string())?;
    }
    // Count last: a reader never sees a count whose chunks aren't all there yet.
    entry(&key)?
        .set_password(&chunks.len().to_string())
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn secure_remove(key: String) -> Result<(), String> {
    check_key(&key)?;
    remove_all(&key)
}
