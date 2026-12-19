use keyring::Entry;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Mutex;
use tauri::menu::{Menu, MenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Emitter, Manager};
use tauri_plugin_global_shortcut::{GlobalShortcutExt, Shortcut, ShortcutState};

const SERVICE_NAME: &str = "fr.aterre.compagnon";

/// true = le HUD laisse passer les clics vers Star Citizen
static CLICK_THROUGH: AtomicBool = AtomicBool::new(true);

#[derive(Default)]
struct Keys {
    toggle: Option<Shortcut>,
    lock: Option<Shortcut>,
    mv: Option<Shortcut>,
}
struct AppKeys(Mutex<Keys>);

fn overlay(app: &AppHandle) -> Result<tauri::WebviewWindow, String> {
    app.get_webview_window("overlay")
        .ok_or_else(|| "Fenêtre HUD introuvable".to_string())
}

fn show_main(app: &AppHandle) {
    if let Some(w) = app.get_webview_window("main") {
        let _ = w.show();
        let _ = w.unminimize();
        let _ = w.set_focus();
    }
}

fn finish_splash(app: &AppHandle) {
    if let Some(s) = app.get_webview_window("splash") {
        let _ = s.close();
    }
    show_main(app);
}

fn toggle_overlay_inner(app: &AppHandle) -> Result<bool, String> {
    let win = overlay(app)?;
    if win.is_visible().map_err(|e| e.to_string())? {
        win.hide().map_err(|e| e.to_string())?;
        Ok(false)
    } else {
        win.show().map_err(|e| e.to_string())?;
        win.set_always_on_top(true).map_err(|e| e.to_string())?;
        win.set_ignore_cursor_events(CLICK_THROUGH.load(Ordering::Relaxed))
            .map_err(|e| e.to_string())?;
        Ok(true)
    }
}

fn toggle_click_through_inner(app: &AppHandle) -> Result<bool, String> {
    let next = !CLICK_THROUGH.load(Ordering::Relaxed);
    CLICK_THROUGH.store(next, Ordering::Relaxed);
    if let Some(win) = app.get_webview_window("overlay") {
        win.set_ignore_cursor_events(next).map_err(|e| e.to_string())?;
    }
    Ok(next)
}

/// Active/désactive le mode « déplacer » : le HUD devient cliquable avec une barre de glissement.
fn toggle_move_inner(app: &AppHandle) -> Result<(), String> {
    let win = overlay(app)?;
    if !win.is_visible().map_err(|e| e.to_string())? {
        toggle_overlay_inner(app)?;
    }
    app.emit_to("overlay", "hud-move-toggle", ())
        .map_err(|e| e.to_string())
}

fn apply_shortcuts(app: &AppHandle, toggle: &str, lock: &str, mv: &str) -> Result<(), String> {
    let parse = |label: &str, s: &str| -> Result<Shortcut, String> {
        s.trim()
            .parse::<Shortcut>()
            .map_err(|e| format!("Raccourci « {label} » invalide ({s}) : {e}"))
    };
    let t = parse("Afficher / masquer le HUD", toggle)?;
    let l = parse("Clics traversants", lock)?;
    let m = parse("Déplacer le HUD", mv)?;
    if t.id() == l.id() || t.id() == m.id() || l.id() == m.id() {
        return Err("Deux actions ne peuvent pas avoir le même raccourci.".to_string());
    }

    let gs = app.global_shortcut();
    gs.unregister_all().map_err(|e| e.to_string())?;
    let mut failed: Vec<String> = Vec::new();
    for (label, s) in [
        ("Afficher / masquer le HUD", &t),
        ("Clics traversants", &l),
        ("Déplacer le HUD", &m),
    ] {
        if let Err(e) = gs.register(s.clone()) {
            failed.push(format!("{label} ({e})"));
        }
    }
    {
        let state = app.state::<AppKeys>();
        let mut k = state.0.lock().map_err(|e| e.to_string())?;
        k.toggle = Some(t);
        k.lock = Some(l);
        k.mv = Some(m);
    }
    if failed.is_empty() {
        Ok(())
    } else {
        Err(format!(
            "Raccourci déjà utilisé par une autre application : {}",
            failed.join(" ; ")
        ))
    }
}

/* ------------------------------ commandes ------------------------------ */

#[tauri::command]
fn app_ready(app: AppHandle) {
    finish_splash(&app);
}

#[tauri::command]
fn hide_main(app: AppHandle) {
    if let Some(w) = app.get_webview_window("main") {
        let _ = w.hide();
    }
}

#[tauri::command]
fn quit_app(app: AppHandle) {
    app.exit(0);
}

#[tauri::command]
fn toggle_overlay(app: AppHandle) -> Result<bool, String> {
    toggle_overlay_inner(&app)
}

#[tauri::command]
fn toggle_overlay_click_through(app: AppHandle) -> Result<bool, String> {
    toggle_click_through_inner(&app)
}

#[tauri::command]
fn toggle_overlay_move(app: AppHandle) -> Result<(), String> {
    toggle_move_inner(&app)
}

#[tauri::command]
fn set_overlay_click_through(app: AppHandle, enabled: bool) -> Result<(), String> {
    CLICK_THROUGH.store(enabled, Ordering::Relaxed);
    if let Some(win) = app.get_webview_window("overlay") {
        win.set_ignore_cursor_events(enabled).map_err(|e| e.to_string())?;
    }
    Ok(())
}

#[tauri::command]
fn set_overlay_geometry(
    app: AppHandle,
    x: Option<i32>,
    y: Option<i32>,
    width: f64,
    height: f64,
) -> Result<(), String> {
    let win = overlay(&app)?;
    win.set_size(tauri::LogicalSize::new(width, height))
        .map_err(|e| e.to_string())?;
    if let (Some(x), Some(y)) = (x, y) {
        win.set_position(tauri::PhysicalPosition::new(x, y))
            .map_err(|e| e.to_string())?;
    }
    Ok(())
}

/// Place le HUD dans un coin de l'écran : tl, tr, bl, br. Renvoie la position (pixels physiques).
#[tauri::command]
fn place_overlay(app: AppHandle, corner: String) -> Result<(i32, i32), String> {
    let win = overlay(&app)?;
    let mon = match win.current_monitor().map_err(|e| e.to_string())? {
        Some(m) => m,
        None => app
            .primary_monitor()
            .map_err(|e| e.to_string())?
            .ok_or("Aucun écran détecté")?,
    };
    let msize = mon.size();
    let mpos = mon.position();
    let wsize = win.outer_size().map_err(|e| e.to_string())?;
    let margin = 24i32;
    let x = if corner.contains('r') {
        mpos.x + msize.width as i32 - wsize.width as i32 - margin
    } else {
        mpos.x + margin
    };
    let y = if corner.contains('b') {
        mpos.y + msize.height as i32 - wsize.height as i32 - margin
    } else {
        mpos.y + margin
    };
    win.set_position(tauri::PhysicalPosition::new(x, y))
        .map_err(|e| e.to_string())?;
    Ok((x, y))
}

#[tauri::command]
fn set_shortcuts(app: AppHandle, toggle: String, lock: String, mv: String) -> Result<(), String> {
    apply_shortcuts(&app, &toggle, &lock, &mv)
}

#[tauri::command]
fn save_wp_token(username: String, app_password: String) -> Result<(), String> {
    let entry = Entry::new(SERVICE_NAME, &username).map_err(|e| e.to_string())?;
    entry.set_password(&app_password).map_err(|e| e.to_string())
}

#[tauri::command]
fn get_wp_token(username: String) -> Result<String, String> {
    let entry = Entry::new(SERVICE_NAME, &username).map_err(|e| e.to_string())?;
    entry.get_password().map_err(|e| e.to_string())
}

#[tauri::command]
fn delete_wp_token(username: String) -> Result<(), String> {
    let entry = Entry::new(SERVICE_NAME, &username).map_err(|e| e.to_string())?;
    entry.delete_credential().map_err(|e| e.to_string())
}

pub fn run() {
    // En cas de plantage, le message est écrit dans %TEMP%\aterre-compagnon-crash.log
    std::panic::set_hook(Box::new(|info| {
        let _ = std::fs::write(
            std::env::temp_dir().join("aterre-compagnon-crash.log"),
            format!("{info}"),
        );
    }));

    tauri::Builder::default()
        .manage(AppKeys(Mutex::new(Keys::default())))
        .plugin(tauri_plugin_http::init())
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(
            tauri_plugin_global_shortcut::Builder::new()
                .with_handler(|app, shortcut, event| {
                    if event.state() != ShortcutState::Pressed {
                        return;
                    }
                    let action = {
                        let state = app.state::<AppKeys>();
                        let keys = match state.0.lock() {
                            Ok(k) => k,
                            Err(_) => return,
                        };
                        let id = shortcut.id();
                        let act = if keys.toggle.as_ref().map(|s| s.id()) == Some(id) {
                            1
                        } else if keys.lock.as_ref().map(|s| s.id()) == Some(id) {
                            2
                        } else if keys.mv.as_ref().map(|s| s.id()) == Some(id) {
                            3
                        } else {
                            0
                        };
                        act
                    };
                    match action {
                        1 => {
                            let _ = toggle_overlay_inner(app);
                        }
                        2 => {
                            let _ = toggle_click_through_inner(app);
                        }
                        3 => {
                            let _ = toggle_move_inner(app);
                        }
                        _ => {}
                    }
                })
                .build(),
        )
        .on_window_event(|window, event| {
            // Si la fenêtre principale est détruite, on quitte vraiment (le HUD ne garde pas l'app en vie).
            if let tauri::WindowEvent::Destroyed = event {
                if window.label() == "main" {
                    window.app_handle().exit(0);
                }
            }
        })
        .setup(|app| {
            let handle = app.handle().clone();

            // Raccourcis par défaut (l'interface applique ensuite ceux choisis par l'utilisateur)
            if let Err(e) = apply_shortcuts(&handle, "Alt+Shift+A", "Alt+Shift+L", "Alt+Shift+M") {
                eprintln!("{e}");
            }

            // Icône dans la zone de notification (system tray)
            let open = MenuItem::with_id(app, "open", "Ouvrir ATERRE Compagnon", true, None::<&str>)?;
            let hud = MenuItem::with_id(app, "hud", "Afficher / masquer le HUD", true, None::<&str>)?;
            let quit = MenuItem::with_id(app, "quit", "Quitter", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&open, &hud, &quit])?;
            let mut tray = TrayIconBuilder::with_id("main")
                .tooltip("ATERRE Compagnon")
                .menu(&menu)
                .show_menu_on_left_click(false)
                .on_menu_event(|app, event| match event.id.as_ref() {
                    "open" => show_main(app),
                    "hud" => {
                        let _ = toggle_overlay_inner(app);
                    }
                    "quit" => app.exit(0),
                    _ => {}
                })
                .on_tray_icon_event(|tray, event| {
                    if let TrayIconEvent::Click {
                        button: MouseButton::Left,
                        button_state: MouseButtonState::Up,
                        ..
                    } = event
                    {
                        show_main(tray.app_handle());
                    }
                });
            if let Some(icon) = app.default_window_icon() {
                tray = tray.icon(icon.clone());
            }
            tray.build(app)?;

            // Filet de sécurité : si l'interface ne répond pas, on ferme le splash au bout de 15 s
            std::thread::spawn(move || {
                std::thread::sleep(std::time::Duration::from_secs(15));
                if handle.get_webview_window("splash").is_some() {
                    finish_splash(&handle);
                }
            });
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            app_ready,
            hide_main,
            quit_app,
            toggle_overlay,
            toggle_overlay_click_through,
            toggle_overlay_move,
            set_overlay_click_through,
            set_overlay_geometry,
            place_overlay,
            set_shortcuts,
            save_wp_token,
            get_wp_token,
            delete_wp_token
        ])
        .run(tauri::generate_context!())
        .expect("Erreur au démarrage d'ATERRE Compagnon");
}
