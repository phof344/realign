//! PC locked / screen off (Phase 24): the camera and pose model pause while nobody can be
//! sitting at the PC. A hidden message-only window on its own thread receives the session
//! lock and console display notifications and forwards them as a `system-state` event.

use std::sync::OnceLock;
use std::sync::atomic::{AtomicBool, Ordering};

use serde::Serialize;
use tauri::{AppHandle, Emitter};

static LOCKED: AtomicBool = AtomicBool::new(false);
static DISPLAY_OFF: AtomicBool = AtomicBool::new(false);
static APP: OnceLock<AppHandle> = OnceLock::new();

#[derive(Clone, Copy, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SystemState {
    locked: bool,
    display_off: bool,
}

fn current() -> SystemState {
    SystemState {
        locked: LOCKED.load(Ordering::SeqCst),
        display_off: DISPLAY_OFF.load(Ordering::SeqCst),
    }
}

fn publish() {
    if let Some(app) = APP.get() {
        let _ = app.emit("system-state", current());
    }
}

/// Lock and display state right now (as last reported by Windows).
#[tauri::command]
pub fn system_state() -> SystemState {
    current()
}

#[cfg(windows)]
pub fn setup(app: &AppHandle) {
    let _ = APP.set(app.clone());
    std::thread::spawn(|| {
        if let Err(e) = unsafe { listen() } {
            log::warn!("lock / display notifications unavailable: {e}");
        }
    });
}

#[cfg(not(windows))]
pub fn setup(app: &AppHandle) {
    let _ = APP.set(app.clone());
}

#[cfg(windows)]
unsafe fn listen() -> windows::core::Result<()> {
    use windows::Win32::Foundation::HANDLE;
    use windows::Win32::System::LibraryLoader::GetModuleHandleW;
    use windows::Win32::System::Power::RegisterPowerSettingNotification;
    use windows::Win32::System::RemoteDesktop::{
        NOTIFY_FOR_THIS_SESSION, WTSRegisterSessionNotification,
    };
    use windows::Win32::System::SystemServices::GUID_CONSOLE_DISPLAY_STATE;
    use windows::Win32::UI::WindowsAndMessaging::{
        CreateWindowExW, DEVICE_NOTIFY_WINDOW_HANDLE, DispatchMessageW, GetMessageW, HWND_MESSAGE,
        MSG, RegisterClassW, WINDOW_EX_STYLE, WINDOW_STYLE, WNDCLASSW,
    };
    use windows::core::w;

    unsafe {
        let instance = GetModuleHandleW(None)?.into();
        let class = w!("ReAlignPowerWatcher");
        let wc = WNDCLASSW {
            lpfnWndProc: Some(wndproc),
            hInstance: instance,
            lpszClassName: class,
            ..Default::default()
        };
        RegisterClassW(&wc);
        let hwnd = CreateWindowExW(
            WINDOW_EX_STYLE(0),
            class,
            w!(""),
            WINDOW_STYLE(0),
            0,
            0,
            0,
            0,
            Some(HWND_MESSAGE),
            None,
            Some(instance),
            None,
        )?;
        WTSRegisterSessionNotification(hwnd, NOTIFY_FOR_THIS_SESSION)?;
        // Windows sends the current display state right after registering.
        RegisterPowerSettingNotification(
            HANDLE(hwnd.0),
            &GUID_CONSOLE_DISPLAY_STATE,
            DEVICE_NOTIFY_WINDOW_HANDLE,
        )?;

        let mut msg = MSG::default();
        while GetMessageW(&mut msg, None, 0, 0).as_bool() {
            DispatchMessageW(&msg);
        }
    }
    Ok(())
}

#[cfg(windows)]
unsafe extern "system" fn wndproc(
    hwnd: windows::Win32::Foundation::HWND,
    msg: u32,
    wparam: windows::Win32::Foundation::WPARAM,
    lparam: windows::Win32::Foundation::LPARAM,
) -> windows::Win32::Foundation::LRESULT {
    use windows::Win32::Foundation::LRESULT;
    use windows::Win32::System::Power::POWERBROADCAST_SETTING;
    use windows::Win32::System::SystemServices::GUID_CONSOLE_DISPLAY_STATE;
    use windows::Win32::UI::WindowsAndMessaging::{
        DefWindowProcW, PBT_POWERSETTINGCHANGE, WM_POWERBROADCAST, WM_WTSSESSION_CHANGE,
        WTS_SESSION_LOCK, WTS_SESSION_UNLOCK,
    };

    match msg {
        WM_WTSSESSION_CHANGE => {
            let code = wparam.0 as u32;
            if code == WTS_SESSION_LOCK || code == WTS_SESSION_UNLOCK {
                LOCKED.store(code == WTS_SESSION_LOCK, Ordering::SeqCst);
                publish();
            }
            LRESULT(0)
        }
        WM_POWERBROADCAST if wparam.0 as u32 == PBT_POWERSETTINGCHANGE => {
            // SAFETY: for PBT_POWERSETTINGCHANGE, lparam points to a POWERBROADCAST_SETTING.
            let setting = unsafe { &*(lparam.0 as *const POWERBROADCAST_SETTING) };
            if setting.PowerSetting == GUID_CONSOLE_DISPLAY_STATE && setting.DataLength >= 1 {
                // 0 = off, 1 = on, 2 = dimmed (still counts as on).
                DISPLAY_OFF.store(setting.Data[0] == 0, Ordering::SeqCst);
                publish();
            }
            LRESULT(1)
        }
        _ => unsafe { DefWindowProcW(hwnd, msg, wparam, lparam) },
    }
}
