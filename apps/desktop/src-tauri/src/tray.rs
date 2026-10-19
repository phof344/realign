//! System tray: the logo's two dots coloured by posture state, and the quick-actions menu.
//! The UI decides the state (it owns the classifier) and pushes it here with `set_tray_state`.

use std::sync::Mutex;

use serde::Deserialize;
use tauri::image::Image;
use tauri::menu::{Menu, MenuItem, PredefinedMenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIcon, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Emitter, Manager, Runtime, State};

use crate::window;

/// Colours from docs/design/brand.md §1 (tray icon states).
#[derive(Clone, Copy, Debug, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum TrayState {
    Good,
    Drifting,
    Poor,
    Paused,
}

impl TrayState {
    fn rgb(self) -> [u8; 3] {
        match self {
            TrayState::Good => [0x00, 0x81, 0x76],
            TrayState::Drifting => [0xf5, 0xa9, 0x39],
            TrayState::Poor => [0xe6, 0x71, 0x5b],
            TrayState::Paused => [0x97, 0xa9, 0xa9],
        }
    }
}

const SIZE: u32 = 32;

/// Two vertically stacked dots (the colon in "Re:Align"), anti-aliased, plus a slash when paused.
fn dots_icon(state: TrayState) -> Image<'static> {
    let [r, g, b] = state.rgb();
    let mut rgba = vec![0u8; (SIZE * SIZE * 4) as usize];
    let radius = 5.6_f32;
    let centres = [(16.0_f32, 9.0_f32), (16.0, 23.0)];
    for y in 0..SIZE {
        for x in 0..SIZE {
            let (px, py) = (x as f32 + 0.5, y as f32 + 0.5);
            let mut cover = centres
                .iter()
                .map(|(cx, cy)| {
                    (radius + 0.5 - ((px - cx).powi(2) + (py - cy).powi(2)).sqrt()).clamp(0.0, 1.0)
                })
                .fold(0.0_f32, f32::max);
            if state == TrayState::Paused {
                // Line from bottom-left to top-right, 2.2 px wide.
                let d = ((px + py) - 32.0).abs() / std::f32::consts::SQRT_2;
                cover = cover.max((1.6 - d).clamp(0.0, 1.0));
            }
            let i = ((y * SIZE + x) * 4) as usize;
            rgba[i..i + 4].copy_from_slice(&[r, g, b, (cover * 255.0) as u8]);
        }
    }
    Image::new_owned(rgba, SIZE, SIZE)
}

/// Menu items whose text or enabled state changes at runtime.
pub struct TrayHandles<R: Runtime> {
    tray: TrayIcon<R>,
    status: MenuItem<R>,
    resume: MenuItem<R>,
    pauses: [MenuItem<R>; 3],
    current: Mutex<Option<TrayState>>,
}

pub fn setup<R: Runtime>(app: &AppHandle<R>) -> tauri::Result<()> {
    let item = |id: &str, text: &str| MenuItem::with_id(app, id, text, true, None::<&str>);
    let status = MenuItem::with_id(app, "status", "Starting…", false, None::<&str>)?;
    let open = item("open", "Open Re:Align")?;
    let brk = item("break", "Start break")?;
    let water = item("water", "Log water	Ctrl+Alt+W")?;
    let p15 = item("pause-15", "Pause 15 min")?;
    let p60 = item("pause-60", "Pause 1 hour")?;
    let ptm = item("pause-tomorrow", "Pause until tomorrow")?;
    let resume = MenuItem::with_id(app, "resume", "Resume", false, None::<&str>)?;
    let quit = item("quit", "Quit")?;
    let sep = || PredefinedMenuItem::separator(app);
    let menu = Menu::with_items(
        app,
        &[
            &status,
            &sep()?,
            &open,
            &brk,
            &water,
            &sep()?,
            &p15,
            &p60,
            &ptm,
            &resume,
            &sep()?,
            &quit,
        ],
    )?;

    let tray = TrayIconBuilder::with_id("main")
        .icon(dots_icon(TrayState::Paused))
        .tooltip("Re:Align")
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_menu_event(|app, e| match e.id.as_ref() {
            "open" => window::show_main(app),
            "quit" => window::request_quit(app),
            other => {
                // The UI owns breaks, water and pausing; "Start break" also brings the window up.
                if other == "break" {
                    window::show_main(app);
                }
                let _ = app.emit("tray-action", other.to_string());
            }
        })
        .on_tray_icon_event(|tray, e| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = e
            {
                window::show_main(tray.app_handle());
            }
        })
        .build(app)?;

    app.manage(TrayHandles {
        tray,
        status,
        resume,
        pauses: [p15, p60, ptm],
        current: Mutex::new(None),
    });
    Ok(())
}

/// Update the tray from the UI: icon colour, tooltip/status line, and pause/resume items.
#[tauri::command]
pub fn set_tray_state(
    handles: State<'_, TrayHandles<tauri::Wry>>,
    state: TrayState,
    label: String,
    manually_paused: bool,
) -> Result<(), String> {
    let e = |err: tauri::Error| err.to_string();
    let mut current = handles.current.lock().map_err(|err| err.to_string())?;
    if *current != Some(state) {
        handles.tray.set_icon(Some(dots_icon(state))).map_err(e)?;
        *current = Some(state);
    }
    handles
        .tray
        .set_tooltip(Some(format!("Re:Align · {label}")))
        .map_err(e)?;
    handles.status.set_text(&label).map_err(e)?;
    handles.resume.set_enabled(manually_paused).map_err(e)?;
    for p in &handles.pauses {
        p.set_enabled(!manually_paused).map_err(e)?;
    }
    Ok(())
}
