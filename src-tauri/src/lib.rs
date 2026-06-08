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

use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Mutex;

use tauri::{
  menu::{MenuBuilder, MenuItemBuilder, PredefinedMenuItem},
  tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
  AppHandle, Emitter, Manager, State,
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

// ── "Open with 寻星笺" / file association plumbing ──────────────
//
// A `.md` can reach us three ways, and we funnel all of them through
// `deliver()` → a single `file-opened` event the renderer listens for:
//
//   • Cold start (Windows/Linux): the path is in std::env::args().
//     Read in setup(), queued (the webview isn't ready yet).
//   • Already running (Windows/Linux): the OS launches a second
//     instance whose argv carries the path; the single-instance
//     plugin hands it to us. Emitted live.
//   • macOS (cold or warm): the open arrives as an Apple Event
//     surfaced via RunEvent::Opened — never argv. Queued if early,
//     emitted if the renderer is ready.
//
// Rust reads the file content itself (full fs access) and ships
// {path, content} to the renderer, so the source file can live
// anywhere — outside the webview's fs:scope, on another volume, in
// C:\, wherever. The renderer only needs write access to 归藏之处.

#[derive(Clone, serde::Serialize)]
struct FileOpened {
  path: String,
  content: String,
}

/// Buffers opens that arrive before the renderer has attached its
/// `file-opened` listener (cold start). Once the renderer calls
/// `frontend_ready`, the queue is flushed and `ready` flips true so
/// subsequent opens emit immediately.
#[derive(Default)]
struct OpenQueue {
  ready: AtomicBool,
  pending: Mutex<Vec<FileOpened>>,
}

/// Filter an argv-like iterator down to existing `.md` files.
fn collect_md_paths<I: IntoIterator<Item = String>>(args: I) -> Vec<String> {
  args
    .into_iter()
    .filter(|a| a.to_lowercase().ends_with(".md"))
    .filter(|a| std::path::Path::new(a).is_file())
    .collect()
}

/// Read each path and either emit it (renderer ready) or queue it,
/// then surface the main window so the freshly-opened note is visible.
fn deliver(app: &AppHandle, paths: Vec<String>) {
  let state = app.state::<OpenQueue>();
  for p in paths {
    let content = match std::fs::read_to_string(&p) {
      Ok(c) => c,
      Err(err) => {
        log::warn!("[open] failed to read {p}: {err}");
        continue;
      }
    };
    let payload = FileOpened { path: p, content };
    if state.ready.load(Ordering::SeqCst) {
      let _ = app.emit("file-opened", payload);
    } else {
      if let Ok(mut q) = state.pending.lock() {
        q.push(payload);
      }
    }
  }
  if let Some(win) = app.get_webview_window("main") {
    let _ = win.show();
    let _ = win.unminimize();
    let _ = win.set_focus();
  }
}

/// Called by the renderer once its `file-opened` listener is attached.
/// Flushes anything that was queued during cold start.
#[tauri::command]
fn frontend_ready(app: AppHandle, state: State<OpenQueue>) {
  state.ready.store(true, Ordering::SeqCst);
  if let Ok(mut q) = state.pending.lock() {
    for payload in q.drain(..) {
      let _ = app.emit("file-opened", payload);
    }
  }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
  tauri::Builder::default()
    // Single-instance must be the FIRST plugin so it short-circuits the
    // launch before any other plugin allocates state. A second .exe
    // invocation surfaces the existing main window instead of spawning a
    // duplicate process + tray icon.
    .plugin(tauri_plugin_single_instance::init(|app, argv, _cwd| {
      // A second launch (e.g. "Open with 寻星笺" while we're already
      // running on Windows/Linux) carries the file path in argv.
      // deliver() reads it, emits file-opened, and surfaces the window —
      // the same window-focus behavior the old handler had, plus the
      // open. argv[0] is the exe; collect_md_paths skips non-.md args.
      let paths = collect_md_paths(argv.into_iter().skip(1));
      deliver(app, paths);
    }))
    .plugin(tauri_plugin_fs::init())
    .plugin(tauri_plugin_dialog::init())
    .plugin(tauri_plugin_store::Builder::new().build())
    .plugin(tauri_plugin_notification::init())
    // Plugin is registered (so the JS API works), but no handler is set
    // here — the renderer registers + handles shortcuts dynamically via
    // useHotkeys so the user can rebind from the 枢机阁.
    .plugin(tauri_plugin_global_shortcut::Builder::new().build())
    // Open-on-boot. The autostart entry launches us with `--autostart`
    // in argv (registry Run command on Windows, LaunchAgent on macOS),
    // which setup() detects to start hidden-to-tray instead of popping
    // the window. The toggle lives in 枢机阁 and drives this plugin's
    // enable()/disable() JS API.
    .plugin(tauri_plugin_autostart::init(
      tauri_plugin_autostart::MacosLauncher::LaunchAgent,
      Some(vec!["--autostart"]),
    ))
    .manage(OpenQueue::default())
    .invoke_handler(tauri::generate_handler![install_dir, frontend_ready])
    .setup(|app| {
      if cfg!(debug_assertions) {
        app.handle().plugin(
          tauri_plugin_log::Builder::default()
            .level(log::LevelFilter::Info)
            .build(),
        )?;
      }

      // The main window ships hidden (visible:false in tauri.conf.json)
      // to avoid a boot-time window flash. Show it now for a NORMAL
      // launch; if we were launched at boot via autostart (--autostart
      // in argv), leave it hidden — the app lives in the tray until the
      // user clicks the icon or fires 召唤诀.
      let via_autostart = std::env::args().any(|a| a == "--autostart");
      if !via_autostart {
        if let Some(win) = app.get_webview_window("main") {
          let _ = win.show();
          let _ = win.set_focus();
        }
      }

      // Cold start: if we were launched with a .md path (Windows/Linux
      // "Open with" when no instance was running), queue it now. The
      // renderer drains the queue once it calls frontend_ready. deliver()
      // shows the window even under autostart — the user explicitly
      // opened a file, so they want to see it.
      let cold_paths = collect_md_paths(std::env::args().skip(1));
      if !cold_paths.is_empty() {
        deliver(app.handle(), cold_paths);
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
      // Both arms below are macOS-only (RunEvent::Reopen and ::Opened
      // are cfg-gated in tauri's source), so the whole block compiles
      // out on Windows / Linux. Underscore prefixes suppress unused
      // warnings there.
      #[cfg(target_os = "macos")]
      {
        match &_event {
          // Dock click while no windows are visible — 召回 main.
          tauri::RunEvent::Reopen { has_visible_windows, .. } => {
            if !has_visible_windows {
              if let Some(win) = _app.get_webview_window("main") {
                let _ = win.show();
                let _ = win.set_focus();
                let _ = win.unminimize();
              }
            }
          }
          // "Open with 寻星笺" on macOS arrives as an Apple Event here,
          // not via argv. Convert the file:// URLs to paths and deliver.
          tauri::RunEvent::Opened { urls } => {
            let paths: Vec<String> = urls
              .iter()
              .filter_map(|u| u.to_file_path().ok())
              .map(|p| p.to_string_lossy().to_string())
              .collect();
            let paths = collect_md_paths(paths);
            if !paths.is_empty() {
              deliver(_app, paths);
            }
          }
          _ => {}
        }
      }
    });
}
