//! The command loop: parses the agent's lines and hands them to the system's backend.
use std::io::{BufRead, Write};

use base64::{engine::general_purpose::STANDARD, Engine};

use crate::{clip::Clip, os::Os};

pub fn unb64(s: &str) -> Vec<u8> {
    STANDARD.decode(s).unwrap_or_default()
}

fn utf16(s: &str) -> String {
    let units: Vec<u16> = unb64(s).chunks_exact(2).map(|c| u16::from_le_bytes([c[0], c[1]])).collect();
    String::from_utf16_lossy(&units)
}

fn say(line: &str) {
    let mut out = std::io::stdout().lock();
    let _ = writeln!(out, "{line}");
    let _ = out.flush();
}

pub fn run() {
    let mut os = match Os::new() {
        Ok(o) => Some(o),
        Err(e) => {
            // The clipboard may still work (Wayland without XWayland).
            eprintln!("dualo-helper : souris et clavier indisponibles ({e})");
            None
        }
    };
    let mut clip = Clip::new();
    say("ready");
    for line in std::io::stdin().lock().lines() {
        let Ok(line) = line else { break };
        let p: Vec<&str> = line.split_whitespace().collect();
        if p.is_empty() {
            continue;
        }
        if clip.handle(&p, say) {
            continue;
        }
        let Some(os) = os.as_mut() else {
            match p[0] {
                "screens" => say("screens []"),
                "pos" => say("pos 0 0 arrow"),
                _ => {}
            }
            continue;
        };
        let arg = |i: usize| p.get(i).copied().unwrap_or("");
        let num = |i: usize| arg(i).parse::<i32>().unwrap_or(0);
        let done = match p[0] {
            "absv" => os.move_to(num(1), num(2)),
            "rel" => os.move_by(num(1), num(2)),
            "down" | "up" => os.button(arg(1), p[0] == "down"),
            "wheel" => os.wheel(num(1), false),
            "hwheel" => os.wheel(num(1), true),
            "key" => {
                let vk = num(1) as u16;
                let mut r = Ok(());
                if arg(2) != "up" {
                    r = os.key(vk, true);
                }
                if arg(2) != "down" {
                    r = r.and(os.key(vk, false));
                }
                r
            }
            "text" => os.text(&utf16(arg(1))),
            "pos" => os.pos().map(|(x, y, k)| say(&format!("pos {x} {y} {k}"))),
            "screens" => os.screens().map(|s| say(&format!("screens {s}"))),
            "setres" => {
                say("setres error unsupported");
                Ok(())
            }
            "perm" | "permask" => {
                say(&format!("perm {}", os.permissions(p[0] == "permask")));
                Ok(())
            }
            "mediakey" => os.media_key(arg(1)),
            _ => Ok(()),
        };
        if let Err(e) = done {
            eprintln!("dualo-helper : {e} <- {}", p[0]);
        }
    }
    if let Some(mut os) = os {
        os.close();
    }
}
