// Dualo for Windows, macOS and Linux: a window around the Dualo interface, the icon near the clock,
// and the Node agent (bundled with the app) started and stopped with it.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod update;

use std::fs::{File, OpenOptions};
use std::io::{Read, Write};
use std::net::{SocketAddr, TcpStream};
use std::path::PathBuf;
use std::process::{Child, Command, Stdio};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Mutex;
use std::thread;
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};

use tauri::menu::{MenuBuilder, MenuItemBuilder, PredefinedMenuItem};
use tauri::path::BaseDirectory;
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Manager, RunEvent, WebviewUrl, WebviewWindowBuilder, WindowEvent};
use tauri_plugin_notification::NotificationExt;

/// Where the agent listens. DUALO_PORT is a per-run override, as in the agent itself.
fn port() -> u16 {
    std::env::var("DUALO_PORT").ok().and_then(|p| p.parse().ok()).unwrap_or(4747)
}

struct Agent(Mutex<Option<Child>>);

/// Set when Dualo is quitting, so the watchdog does not restart the agent.
static QUITTING: AtomicBool = AtomicBool::new(false);

/// The agent's cache folder (CACHE_DIR in apps/agent/src/config.ts).
fn cache_dir() -> Option<PathBuf> {
    let var = |k: &str| std::env::var_os(k).filter(|v| !v.is_empty()).map(PathBuf::from);
    if cfg!(windows) {
        Some(var("LOCALAPPDATA")?.join("Dualo").join("cache"))
    } else if cfg!(target_os = "macos") {
        Some(var("HOME")?.join("Library/Caches/Dualo"))
    } else {
        Some(var("XDG_CACHE_HOME").or_else(|| Some(var("HOME")?.join(".cache")))?.join("dualo"))
    }
}

/// agent.log, in that folder: what the agent prints, and when the app (re)starts it.
fn log_file() -> Option<File> {
    let dir = cache_dir()?;
    std::fs::create_dir_all(&dir).ok()?;
    let path = dir.join("agent.log");
    // Keep it small: start over past 1 MB.
    let big = std::fs::metadata(&path).map(|m| m.len() > 1_000_000).unwrap_or(false);
    OpenOptions::new().create(true).append(!big).write(true).truncate(big).open(path).ok()
}

fn log(msg: &str) {
    if let Some(mut f) = log_file() {
        let t = SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_secs()).unwrap_or(0);
        let _ = writeln!(f, "[dualo {t}] {msg}");
    }
}

/// Tiny HTTP client for the local agent (no extra dependency needed).
fn http(method: &str, path: &str, body: &str) -> Option<String> {
    let addr: SocketAddr = ([127, 0, 0, 1], port()).into();
    let mut s = TcpStream::connect_timeout(&addr, Duration::from_millis(600)).ok()?;
    s.set_read_timeout(Some(Duration::from_secs(3))).ok()?;
    write!(
        s,
        "{method} {path} HTTP/1.1\r\nHost: localhost\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{body}",
        body.len()
    )
    .ok()?;
    let mut out = String::new();
    s.read_to_string(&mut out).ok()?;
    Some(out)
}

fn agent_answers() -> bool {
    http("GET", "/api/status", "").map_or(false, |r| r.contains("\"app\":\"dualo\""))
}

/// Windows "verbatim" paths (\\?\C:\…), as Tauri and canonicalize() return them, make Node
/// crash on start (it cannot lstat "C:"). Give Node plain paths.
fn plain(p: PathBuf) -> PathBuf {
    let s = p.to_string_lossy().to_string();
    match s.strip_prefix(r"\\?\") {
        Some(rest) if !rest.starts_with("UNC") => PathBuf::from(rest),
        _ => p,
    }
}

/// The project's mobile/ folder, so the agent can start the server of the iPhone app (Expo Go).
fn mobile_dir() -> Option<PathBuf> {
    let dir = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("..").join("..").join("mobile");
    dir.join("node_modules").exists().then(|| plain(dir.canonicalize().unwrap_or(dir)))
}

fn start_agent(app: &AppHandle) -> Option<Child> {
    // An agent started the old way (Dualo.vbs, with its PowerShell icon): replace it with ours.
    if agent_answers() {
        http("POST", "/api/quit", "{}");
        for _ in 0..30 {
            if !agent_answers() {
                break;
            }
            thread::sleep(Duration::from_millis(200));
        }
    }
    let node = if cfg!(windows) { "node/node.exe" } else { "node/node" };
    let node = plain(app.path().resolve(node, BaseDirectory::Resource).ok()?);
    let script = plain(app.path().resolve("agent/dist/agent.mjs", BaseDirectory::Resource).ok()?);
    let mut cmd = Command::new(&node);
    cmd.arg(&script).args(["--no-tray", "--no-open"]);
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        cmd.creation_flags(CREATE_NO_WINDOW);
    }
    if let Some(dir) = script.parent() {
        cmd.current_dir(dir);
    }
    // What "start with the session" must run. An AppImage runs from a temporary folder: its real
    // path is in APPIMAGE.
    if let Some(exe) = std::env::var_os("APPIMAGE").map(PathBuf::from).or_else(|| std::env::current_exe().ok()) {
        cmd.env("DUALO_APP_EXE", exe);
    }
    if let Some(dir) = mobile_dir() {
        cmd.env("DUALO_MOBILE_DIR", dir);
    }
    if let Some(f) = log_file() {
        if let Ok(f2) = f.try_clone() {
            cmd.stdout(Stdio::from(f)).stderr(Stdio::from(f2));
        }
    }
    match cmd.spawn() {
        Ok(c) => {
            log(&format!("agent démarré (pid {})", c.id()));
            Some(c)
        }
        Err(e) => {
            log(&format!("impossible de démarrer l'agent : {e}"));
            None
        }
    }
}

/// Since when the window is closed (hidden). It is freed after a while: the web page inside takes
/// about 150 MB, for nothing when nobody looks at it. Opening Dualo again builds it anew.
static HIDDEN_SINCE: Mutex<Option<Instant>> = Mutex::new(None);
const FREE_AFTER: Duration = Duration::from_secs(120);
static BUILDING: AtomicBool = AtomicBool::new(false);

fn show(app: &AppHandle, hash: &str) {
    *HIDDEN_SINCE.lock().unwrap() = None;
    if app.get_webview_window("main").is_none() {
        if BUILDING.swap(true, Ordering::SeqCst) {
            return;
        }
        let (app, hash) = (app.clone(), hash.to_string());
        // Not on this thread: on Windows, building a window from an event handler never returns.
        thread::spawn(move || {
            if let Some(mut config) = app.config().app.windows.first().cloned() {
                config.url = WebviewUrl::App(format!("index.html{hash}").into());
                match WebviewWindowBuilder::from_config(&app, &config).and_then(|b| b.build()) {
                    Ok(w) => {
                        let _ = w.show();
                        let _ = w.set_focus();
                    }
                    Err(e) => log(&format!("fenêtre : {e}")),
                }
            }
            BUILDING.store(false, Ordering::SeqCst);
        });
        return;
    }
    if let Some(w) = app.get_webview_window("main") {
        if !hash.is_empty() {
            let _ = w.eval(&format!(
                "if (location.port === '{}') location.hash = '{hash}'; else location.replace('index.html{hash}');",
                port()
            ));
        }
        let _ = w.unminimize();
        let _ = w.show();
        let _ = w.set_focus();
    }
}

/// Frees the closed window, unless a file sent from it is still on its way.
fn free_closed_window(app: &AppHandle) {
    let long = HIDDEN_SINCE.lock().unwrap().map(|t| t.elapsed() > FREE_AFTER).unwrap_or(false);
    if !long || !http("GET", "/api/busy", "").map_or(false, |r| r.contains("\"busy\":false")) {
        return;
    }
    // Opened again in the meantime?
    if HIDDEN_SINCE.lock().unwrap().take().is_some() {
        if let Some(w) = app.get_webview_window("main") {
            let _ = w.destroy();
        }
    }
}

/// Warn on the PC whenever an iPhone takes control of it.
fn watch_remote(app: AppHandle) {
    thread::spawn(move || {
        let mut last_piloted = SystemTime::UNIX_EPOCH;
        let mut synced_autostart = false;
        let mut last_restart = SystemTime::UNIX_EPOCH;
        loop {
            thread::sleep(Duration::from_secs(2));
            free_closed_window(&app);
            // Watchdog: the agent stopped (crash, started too early after boot…) → start it again.
            if !QUITTING.load(Ordering::SeqCst) {
                let state = app.state::<Agent>();
                let mut guard = state.0.lock().unwrap();
                let dead = match guard.as_mut() {
                    Some(c) => matches!(c.try_wait(), Ok(Some(_))),
                    None => true,
                };
                let recent = last_restart.elapsed().map(|d| d < Duration::from_secs(10)).unwrap_or(false);
                if dead && !recent && !agent_answers() {
                    if let Some(c) = guard.as_mut() {
                        if let Ok(Some(st)) = c.try_wait() {
                            log(&format!("l'agent s'est arrêté ({st}) : redémarrage"));
                        }
                    } else {
                        log("pas d'agent : nouvel essai");
                    }
                    *guard = start_agent(&app);
                    last_restart = SystemTime::now();
                }
            }
            let Some(r) = http("GET", "/api/remote/status", "") else { continue };
            if !synced_autostart {
                // Point "start with the session" at this app instead of the bare agent.
                if let Some(s) = http("GET", "/api/settings", "") {
                    if s.contains("\"autostart\":true") {
                        http("POST", "/api/settings/autostart", "{\"enabled\":true}");
                    }
                }
                synced_autostart = true;
            }
            let active = r.contains("\"active\":true");
            // The phone's home page pilots the PC: leaving it for a few minutes is still the same visit.
            let same_visit = last_piloted.elapsed().map(|d| d < Duration::from_secs(600)).unwrap_or(false);
            if active && !same_visit {
                let _ = app
                    .notification()
                    .builder()
                    .title("Un appareil pilote cet ordinateur")
                    .body("Pour l'arrêter : Dualo › Réglages › Pilotage.")
                    .show();
            }
            if let Some(tray) = app.tray_by_id("dualo") {
                let _ = tray.set_tooltip(Some(if active { "Dualo - piloté à distance" } else { "Dualo - en marche" }));
            }
            if active {
                last_piloted = SystemTime::now();
            }
        }
    });
}

/// Stops the agent (and the watchdog that would start it again) before the app is replaced.
fn stop_agent_before_exit(app: &AppHandle) -> impl Fn() + Send + Sync + 'static {
    let app = app.clone();
    move || {
        QUITTING.store(true, Ordering::SeqCst);
        http("POST", "/api/quit", "{}");
        if let Some(mut child) = app.state::<Agent>().0.lock().unwrap().take() {
            thread::sleep(Duration::from_millis(400));
            let _ = child.kill();
        }
    }
}

fn main() {
    // Test builds only: another port and other folders, so that they never touch the real Dualo.
    for pair in option_env!("DUALO_TEST_ENV").unwrap_or("").split(';') {
        if let Some((k, v)) = pair.split_once('=') {
            std::env::set_var(k, v);
        }
    }
    let hidden = std::env::args().any(|a| a == "--hidden");

    let app = tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| show(app, "")))
        .plugin(tauri_plugin_notification::init())
        .plugin(
            tauri::plugin::Builder::<tauri::Wry>::new("dualo-port")
                .js_init_script(format!("window.DUALO_PORT = {};", port()))
                .build(),
        )
        .plugin(tauri_plugin_updater::Builder::new().build())
        .invoke_handler(tauri::generate_handler![update::update_state, update::update_check, update::update_install])
        .manage(update::Updates::default())
        .manage(Agent(Mutex::new(None)))
        .setup(move |app| {
            let handle = app.handle().clone();
            log(&format!("démarrage de l'app{}", if hidden { " (avec la session)" } else { "" }));
            let child = start_agent(&handle);
            *app.state::<Agent>().0.lock().unwrap() = child;

            let open = MenuItemBuilder::with_id("open", "Ouvrir Dualo").build(app)?;
            let pair = MenuItemBuilder::with_id("pair", "Connecter un appareil").build(app)?;
            let settings = MenuItemBuilder::with_id("settings", "Réglages").build(app)?;
            let quit = MenuItemBuilder::with_id("quit", "Quitter Dualo").build(app)?;
            let sep = PredefinedMenuItem::separator(app)?;
            let menu = MenuBuilder::new(app).items(&[&open, &pair, &settings, &sep, &quit]).build()?;

            TrayIconBuilder::with_id("dualo")
                .icon(app.default_window_icon().unwrap().clone())
                .tooltip("Dualo - en marche")
                .menu(&menu)
                .show_menu_on_left_click(false)
                .on_menu_event(|app, e| match e.id().as_ref() {
                    "open" => show(app, ""),
                    "pair" => show(app, "#/pair"),
                    "settings" => show(app, "#/settings"),
                    "quit" => {
                        QUITTING.store(true, Ordering::SeqCst);
                        app.exit(0)
                    }
                    _ => {}
                })
                .on_tray_icon_event(|tray, e| {
                    if let TrayIconEvent::Click { button: MouseButton::Left, button_state: MouseButtonState::Up, .. } = e {
                        show(tray.app_handle(), "");
                    }
                })
                .build(app)?;

            if update::just_updated(&handle) || !hidden {
                show(&handle, "");
            }
            update::watch(handle.clone());
            watch_remote(handle);
            Ok(())
        })
        .on_window_event(|window, event| {
            // Closing the window keeps Dualo running near the clock.
            if let WindowEvent::CloseRequested { api, .. } = event {
                api.prevent_close();
                let _ = window.hide();
                *HIDDEN_SINCE.lock().unwrap() = Some(Instant::now());
            }
        })
        .build(tauri::generate_context!())
        .expect("impossible de démarrer Dualo");

    app.run(|app, event| match event {
        RunEvent::Exit => {
            QUITTING.store(true, Ordering::SeqCst);
            http("POST", "/api/quit", "{}");
            if let Some(mut child) = app.state::<Agent>().0.lock().unwrap().take() {
                thread::sleep(Duration::from_millis(400));
                let _ = child.kill();
            }
        }
        // Freeing the closed window must not end Dualo.
        RunEvent::ExitRequested { api, code: None, .. } if !QUITTING.load(Ordering::SeqCst) => api.prevent_exit(),
        // Clicking the Dock icon brings the closed window back.
        #[cfg(target_os = "macos")]
        RunEvent::Reopen { .. } => show(app, ""),
        _ => {}
    });
}
