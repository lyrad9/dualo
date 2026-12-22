//! The clipboard, the same on both systems (arboard), except for how a change is noticed.
use std::borrow::Cow;
use std::path::PathBuf;

use arboard::{Clipboard, ImageData};
use base64::{engine::general_purpose::STANDARD, Engine};
use serde_json::json;

use crate::{input::unb64, os::ClipWatch};

pub struct Clip {
    /// Kept for the whole life of the helper: on Linux the owner serves what it copied.
    board: Option<Clipboard>,
    watch: ClipWatch,
}

fn path_arg(s: &str) -> PathBuf {
    PathBuf::from(String::from_utf8_lossy(&unb64(s)).into_owned())
}

impl Clip {
    pub fn new() -> Self {
        let board = Clipboard::new().map_err(|e| eprintln!("dualo-helper : presse-papiers indisponible ({e})")).ok();
        Self { board, watch: ClipWatch::new() }
    }

    /// Handles a clip* command; false when the line is something else.
    pub fn handle(&mut self, p: &[&str], say: fn(&str)) -> bool {
        let arg = p.get(1).copied().unwrap_or("");
        match p[0] {
            "clipseq" => {
                let n = self.watch.seq(self.board.as_mut());
                say(&format!("clipseq {n}"));
            }
            "clipread" => {
                let v = self.read(&path_arg(arg));
                say(&format!("clipdata {v}"));
            }
            "clipset" => {
                let text = String::from_utf8_lossy(&unb64(arg)).into_owned();
                self.write(say, |b| b.set_text(text).map_err(|e| e.to_string()));
            }
            "clipsetimg" => {
                let file = path_arg(arg);
                self.write(say, |b| {
                    let img = image::open(file).map_err(|e| e.to_string())?.into_rgba8();
                    let (width, height) = (img.width() as usize, img.height() as usize);
                    b.set_image(ImageData { width, height, bytes: Cow::Owned(img.into_raw()) }).map_err(|e| e.to_string())
                });
            }
            "clipsetfiles" => {
                let files: Vec<PathBuf> = arg.split(',').map(path_arg).collect();
                self.write(say, |b| b.set().file_list(&files).map_err(|e| e.to_string()));
            }
            _ => return false,
        }
        true
    }

    fn write(&mut self, say: fn(&str), f: impl FnOnce(&mut Clipboard) -> Result<(), String>) {
        let r = match self.board.as_mut() {
            Some(b) => f(b),
            None => Err("indisponible".into()),
        };
        // Let the system report our own change now, so the agent can tell it from the user's.
        std::thread::sleep(std::time::Duration::from_millis(60));
        if let Err(e) = &r {
            eprintln!("dualo-helper : presse-papiers : {e}");
        }
        say(if r.is_ok() { "clipset ok" } else { "clipset fail" });
    }

    /// Same order as on Windows: files, then an image, then text.
    fn read(&mut self, dir: &std::path::Path) -> serde_json::Value {
        let seq = self.watch.seq(self.board.as_mut());
        let Some(b) = self.board.as_mut() else { return json!({ "kind": "none", "seq": seq }) };
        if let Ok(files) = b.get().file_list() {
            if !files.is_empty() {
                let files: Vec<String> = files.iter().map(|f| f.to_string_lossy().into_owned()).collect();
                return json!({ "kind": "files", "seq": seq, "files": files });
            }
        }
        if let Ok(img) = b.get_image() {
            let file = dir.join(format!("clip-{seq}.png"));
            let (w, h) = (img.width as u32, img.height as u32);
            if let Some(buf) = image::RgbaImage::from_raw(w, h, img.bytes.into_owned()) {
                if buf.save(&file).is_ok() {
                    return json!({ "kind": "image", "seq": seq, "file": file.to_string_lossy() });
                }
            }
        }
        match b.get_text() {
            Ok(t) if !t.is_empty() => json!({ "kind": "text", "seq": seq, "text": STANDARD.encode(t) }),
            _ => json!({ "kind": "none", "seq": seq }),
        }
    }
}
