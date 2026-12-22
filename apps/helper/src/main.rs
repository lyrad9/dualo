//! Dualo's native helper on macOS and Linux: the counterpart of tray/input.ps1 on Windows.
//!
//! `dualo-helper input` reads one command per line on stdin and speaks the same protocol as
//! input.ps1, so the agent drives the three systems the same way:
//!   absv <x> <y> | rel <dx> <dy> | down|up <left|right|middle> | wheel|hwheel <delta>
//!   key <vk> <down|up|tap> [ext]     Windows virtual-key codes, translated here
//!   text <base64 utf-16le>
//!   screens -> "screens <json>"      pos -> "pos <x> <y> <shape>"
//!   clipseq, clipread <dir>, clipset, clipsetimg, clipsetfiles
//!   perm / permask -> "perm <json>"  macOS privacy permissions (always granted on Linux)
//!   mediakey <playpause|next|prev>   macOS only (Linux goes through playerctl)
//! `dualo-helper laser` draws the presentation pointer (Linux).
//! `dualo-helper trash` moves the paths given on stdin (one per line) to the Trash (macOS).

#[cfg(any(target_os = "linux", target_os = "macos"))]
mod clip;
#[cfg(any(target_os = "linux", target_os = "macos"))]
mod input;
#[cfg(target_os = "linux")]
mod laser;
#[cfg(target_os = "linux")]
#[path = "linux.rs"]
mod os;
#[cfg(target_os = "macos")]
#[path = "macos.rs"]
mod os;

fn main() {
    let mode = std::env::args().nth(1).unwrap_or_default();
    #[cfg(any(target_os = "linux", target_os = "macos"))]
    match mode.as_str() {
        "input" => return input::run(),
        #[cfg(target_os = "linux")]
        "laser" => return laser::run(),
        #[cfg(target_os = "macos")]
        "trash" => return os::trash(),
        _ => {}
    }
    eprintln!("dualo-helper : mode inconnu ou système non pris en charge ({mode})");
    std::process::exit(2);
}
