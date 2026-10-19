//! Browser permission requests from our own webviews.
//!
//! WebView2 would otherwise show its own browser-style camera prompt, once per origin
//! (docs/spikes.md, Spike A). Re:Align asks for consent in its own onboarding instead,
//! so the camera is granted here, only for pages the app itself serves. Everything else
//! (microphone, location, ...) keeps the browser default.

use tauri::webview::{PermissionKind, PermissionResponse};
use tauri::{Runtime, Url, Webview};

pub fn on_permission_request<R: Runtime>(
    webview: Webview<R>,
    kind: PermissionKind,
) -> PermissionResponse {
    match (kind, webview.url()) {
        (PermissionKind::Camera, Ok(url)) if is_app_origin(&url) => PermissionResponse::Allow,
        _ => PermissionResponse::Default,
    }
}

/// True for the origins the app serves its own UI from: the bundled assets in release
/// builds, and the Vite dev server in debug builds.
fn is_app_origin(url: &Url) -> bool {
    let host = url.host_str().unwrap_or_default();
    match url.scheme() {
        "tauri" => host == "localhost",
        "http" | "https" if host == "tauri.localhost" => true,
        "http" if cfg!(debug_assertions) => host == "localhost" && url.port() == Some(1420),
        _ => false,
    }
}

#[cfg(test)]
mod tests {
    use super::is_app_origin;
    use tauri::Url;

    fn check(url: &str) -> bool {
        is_app_origin(&Url::parse(url).unwrap())
    }

    #[test]
    fn allows_bundled_app_pages() {
        assert!(check("http://tauri.localhost/index.html"));
        assert!(check("https://tauri.localhost/"));
        assert!(check("tauri://localhost/"));
    }

    #[test]
    fn allows_vite_dev_server_in_debug_builds() {
        assert_eq!(check("http://localhost:1420/"), cfg!(debug_assertions));
    }

    #[test]
    fn rejects_other_sites() {
        assert!(!check("https://example.com/"));
        assert!(!check("http://localhost:3000/"));
        assert!(!check("https://tauri.localhost.evil.com/"));
        assert!(!check("file:///C:/Users/x/page.html"));
    }
}
