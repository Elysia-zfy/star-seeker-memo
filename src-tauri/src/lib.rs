// 寻星笺 — Tauri entrypoint.
//
// Sets up plugins (fs / dialog / store / notification / global-shortcut
// / log) and a system tray + a global summoning hotkey.
//
// We don't perform navigation from Rust. Instead the tray menu items
// and the global hotkey emit Tauri events that the renderer subscribes
// to. This keeps routing logic in one place (vue-router) and lets
// future trigger sources (tray click, hotkey, deep link...) share the
// same handler.

use tauri::{
  menu::{MenuBuilder, MenuItemBuilder, PredefinedMenuItem},
  tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
  Emitter, Manager,
};

/// Path to the directory containing the running executable. Used by the
/// renderer to make the app's settings file portable — it sits next to
/// the .exe instead of in %APPDATA% so an install dir copy carries the
/// config along.
#[tauri::command]
fn install_dir() -> Result<String, String> {
  let exe = std::env::current_exe().map_err(|e| e.to_string())?;
  let dir = exe.parent().ok_or_else(|| "exe has no parent".to_string())?;
  Ok(dir.to_string_lossy().to_string())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
  tauri::Builder::default()
    // Single-instance must be the FIRST plugin so it short-circuits the
    // launch before any other plugin allocates state. A second .exe
    // invocation surfaces the existing main window instead of spawning a
    // duplicate process + tray icon.
    .plugin(tauri_plugin_single_instance::init(|app, _argv, _cwd| {
      if let Some(win) = app.get_webview_window("main") {
        let _ = win.show();
        let _ = win.unminimize();
        let _ = win.set_focus();
      }
    }))
    .plugin(tauri_plugin_fs::init())
    .plugin(tauri_plugin_dialog::init())
    .plugin(tauri_plugin_store::Builder::new().build())
    .plugin(tauri_plugin_notification::init())
    // Plugin is registered (so the JS API works), but no handler is set
    // here — the renderer registers + handles shortcuts dynamically via
    // useHotkeys so the user can rebind from the 枢机阁.
    .plugin(tauri_plugin_global_shortcut::Builder::new().build())
    .invoke_handler(tauri::generate_handler![install_dir])
    .setup(|app| {
      if cfg!(debug_assertions) {
        app.handle().plugin(
          tauri_plugin_log::Builder::default()
            .level(log::LevelFilter::Info)
            .build(),
        )?;
      }

      // ── System tray ────────────────────────────────────────
      let handle = app.handle();

      let new_note  = MenuItemBuilder::with_id("new-note",  "新落一笺").build(handle)?;
      let dashboard = MenuItemBuilder::with_id("dashboard", "星笺集").build(handle)?;
      let settings  = MenuItemBuilder::with_id("settings",  "枢机阁 · 设置").build(handle)?;
      let separator = PredefinedMenuItem::separator(handle)?;
      let about     = MenuItemBuilder::with_id("about",     "关于寻星笺").build(handle)?;
      let quit      = MenuItemBuilder::with_id("quit",      "悄然退场").build(handle)?;

      let menu = MenuBuilder::new(handle)
        .item(&new_note)
        .item(&dashboard)
        .item(&settings)
        .item(&separator)
        .item(&about)
        .item(&quit)
        .build()?;

      TrayIconBuilder::with_id("main")
        .icon(app.default_window_icon().unwrap().clone())
        .menu(&menu)
        .show_menu_on_left_click(false)
        .tooltip("寻星笺 · 静栖于此 · 候你来召")
        .on_menu_event(move |app, event| {
          let id = event.id().as_ref();
          if id == "quit" {
            app.exit(0);
            return;
          }
          // Everything else (including "about") delegates to the renderer
          // so the modal matches the app's visual language. Showing the
          // main window first guarantees the modal is visible — events
          // fire on every webview but the modal only mounts in main.
          let _ = app.emit("tray-menu", id.to_string());
          if let Some(win) = app.get_webview_window("main") {
            let _ = win.show();
            let _ = win.set_focus();
          }
        })
        .on_tray_icon_event(|tray, event| {
          if let TrayIconEvent::Click {
            button: MouseButton::Left,
            button_state: MouseButtonState::Up,
            ..
          } = event
          {
            let app = tray.app_handle();
            if let Some(win) = app.get_webview_window("main") {
              let _ = win.show();
              let _ = win.set_focus();
            }
          }
        })
        .build(app)?;

      Ok(())
    })
    .build(tauri::generate_context!())
    .expect("error while building tauri application")
    .run(|_app, _event| {
      // macOS Dock click while no windows are visible — 召回 main.
      // RunEvent::Reopen is mac-only (gated by cfg in tauri source), so
      // the entire branch is compiled out on Windows / Linux. Underscore
      // prefixes suppress unused warnings on those platforms.
      #[cfg(target_os = "macos")]
      {
        if let tauri::RunEvent::Reopen { has_visible_windows, .. } = _event {
          if !has_visible_windows {
            if let Some(win) = _app.get_webview_window("main") {
              let _ = win.show();
              let _ = win.set_focus();
              let _ = win.unminimize();
            }
          }
        }
      }
    });
}
