//! Updates: looks for a newer Dualo, tells the user, and installs it when they ask.
//!
//! The list of versions (latest.json) and the installers are on the GitHub releases, signed with
//! Dualo's own key: a file that is not signed with it is refused.
//! On Windows a light installer replaces the app only (about 10 MB), when the heavy files next to
//! it (Node, the compressed components, the screen driver) are the same: BASE says which they are.
use std::sync::Mutex;
use std::thread;
use std::time::Duration;

use serde::Serialize;
use tauri::{AppHandle, Manager, State};
use tauri_plugin_notification::NotificationExt;
use tauri_plugin_updater::{Error, Update, UpdaterExt};

const BASE: &str = env!("DUALO_BASE");
const EVERY: Duration = Duration::from_secs(6 * 3600);

#[derive(Clone, Copy, Default, PartialEq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Phase {
    #[default]
    Idle,
    Checking,
    Current,
    Available,
    Downloading,
    Installing,
}

#[derive(Clone, Default, Serialize)]
pub struct Info {
    phase: Phase,
    current: String,
    version: Option<String>,
    notes: Option<String>,
    size: u64,
    done: u64,
    error: Option<String>,
}

#[derive(Default)]
pub struct Updates {
    info: Mutex<Info>,
    found: Mutex<Option<Update>>,
}

/// The file written just before an update, so the app opens its window again after it.
fn marker() -> Option<std::path::PathBuf> {
    Some(crate::cache_dir()?.join("updated-from"))
}

/// True once, on the first start after an update.
pub fn just_updated(app: &AppHandle) -> bool {
    let Some(file) = marker() else { return false };
    let Ok(from) = std::fs::read_to_string(&file) else { return false };
    let _ = std::fs::remove_file(file);
    let now = app.package_info().version.to_string();
    let done = from.trim() != now;
    crate::log(&format!("mise à jour : {} -> {now}", from.trim()));
    let (title, body) = if done {
        ("Dualo est à jour", format!("Version {now} installée."))
    } else {
        ("La mise à jour n'a pas abouti", "Dualo marche toujours. Réessaie dans Réglages.".to_string())
    };
    let _ = app.notification().builder().title(title).body(body).show();
    true
}

async fn look(app: &AppHandle) -> Result<Option<Update>, Error> {
    let get = |target: Option<String>| {
        let mut b = app.updater_builder().timeout(Duration::from_secs(20)).on_before_exit(crate::stop_agent_before_exit(app));
        if let Some(t) = target {
            b = b.target(t);
        }
        b.build()
    };
    if cfg!(windows) && !BASE.is_empty() {
        match get(Some(format!("windows-{}-{BASE}", std::env::consts::ARCH)))?.check().await {
            Err(Error::TargetNotFound(_) | Error::TargetsNotFound(_)) => {}
            other => return other,
        }
    }
    match get(None)?.check().await {
        // Released for other systems only.
        Err(Error::TargetNotFound(_) | Error::TargetsNotFound(_)) => Ok(None),
        other => other,
    }
}

fn size_of(u: &Update) -> u64 {
    let url = u.download_url.as_str();
    let platforms = u.raw_json.get("platforms").and_then(|p| p.as_object());
    let mine = platforms.and_then(|p| p.values().find(|v| v.get("url").and_then(|x| x.as_str()) == Some(url)));
    mine.and_then(|v| v.get("size")).and_then(|s| s.as_u64()).unwrap_or(0)
}

/// `quiet`: the regular check, which says nothing when there is no network.
async fn check(app: &AppHandle, quiet: bool) {
    let st = app.state::<Updates>();
    {
        let mut i = st.info.lock().unwrap();
        if matches!(i.phase, Phase::Checking | Phase::Downloading | Phase::Installing) {
            return;
        }
        i.phase = Phase::Checking;
        i.error = None;
    }
    let result = look(app).await;
    let mut announce = None;
    {
        let mut i = st.info.lock().unwrap();
        match result {
            Ok(Some(u)) => {
                if i.version.as_deref() != Some(&u.version) {
                    announce = Some(u.version.clone());
                }
                i.phase = Phase::Available;
                i.version = Some(u.version.clone());
                i.notes = u.body.clone();
                i.size = size_of(&u);
                *st.found.lock().unwrap() = Some(u);
            }
            Ok(None) => {
                *i = Info { phase: Phase::Current, ..Info::default() };
                *st.found.lock().unwrap() = None;
            }
            Err(e) => {
                crate::log(&format!("mise à jour : {e}"));
                i.phase = if i.version.is_some() { Phase::Available } else { Phase::Idle };
                if !quiet {
                    i.error = Some("Impossible de vérifier. Regarde ta connexion Internet et réessaie.".into());
                }
            }
        }
    }
    if let Some(v) = announce {
        crate::log(&format!("mise à jour : version {v} disponible"));
        if quiet {
            let _ = app.notification().builder().title("Nouvelle mise à jour disponible").body(format!("Dualo {v} est prêt à être installé.")).show();
        }
    }
}

async fn install(app: &AppHandle) {
    let st = app.state::<Updates>();
    let Some(mut update) = st.found.lock().unwrap().clone() else { return };
    {
        let mut i = st.info.lock().unwrap();
        if i.phase != Phase::Available {
            return;
        }
        i.phase = Phase::Downloading;
        i.done = 0;
        i.error = None;
    }
    // The 20 s are for the check: a slow connection may need minutes for the file.
    update.timeout = Some(Duration::from_secs(3600));
    let got = update
        .download(
            |n, total| {
                let mut i = st.info.lock().unwrap();
                i.done += n as u64;
                if let Some(t) = total {
                    i.size = t;
                }
            },
            || {},
        )
        .await;
    let result = match got {
        Ok(bytes) => {
            st.info.lock().unwrap().phase = Phase::Installing;
            if let Some(f) = marker() {
                let _ = std::fs::write(f, app.package_info().version.to_string());
            }
            // Leaves the page the time to say so.
            thread::sleep(Duration::from_millis(1200));
            // On Windows this ends the app: the installer starts the new one.
            update.install(bytes)
        }
        Err(e) => Err(e),
    };
    if result.is_ok() {
        app.restart();
    }
    if let Err(e) = result {
        crate::log(&format!("mise à jour : {e}"));
        if let Some(f) = marker() {
            let _ = std::fs::remove_file(f);
        }
        let mut i = st.info.lock().unwrap();
        i.phase = Phase::Available;
        i.error = Some(
            match e {
                Error::Io(_) | Error::TempDirNotFound => "Pas assez de place sur le disque, ou fichier bloqué. Libère un peu de place et réessaie.",
                Error::Minisign(_) | Error::Base64(_) | Error::SignatureUtf8(_) => "Le fichier reçu n'est pas authentique : rien n'a été installé.",
                _ => "Le téléchargement s'est arrêté. Réessaie.",
            }
            .into(),
        );
    }
}

/// Looks shortly after the start, then every few hours.
pub fn watch(app: AppHandle) {
    thread::spawn(move || {
        thread::sleep(Duration::from_secs(8));
        loop {
            tauri::async_runtime::block_on(check(&app, true));
            thread::sleep(EVERY);
        }
    });
}

#[tauri::command]
pub fn update_state(app: AppHandle, st: State<'_, Updates>) -> Info {
    let mut i = st.info.lock().unwrap().clone();
    i.current = app.package_info().version.to_string();
    i
}

#[tauri::command]
pub async fn update_check(app: AppHandle) {
    check(&app, false).await
}

#[tauri::command]
pub fn update_install(app: AppHandle) {
    tauri::async_runtime::spawn(async move { install(&app).await });
}
