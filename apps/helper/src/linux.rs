//! X11: XTEST for the mouse and keyboard, RandR for the monitors, XFIXES for the cursor shape
//! and clipboard changes. (On Wayland the agent keeps remote control switched off.)
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::Arc;
use std::thread::sleep;
use std::time::Duration;

use arboard::Clipboard;
use serde_json::{json, Value};
use x11rb::connection::Connection;
use x11rb::protocol::randr::ConnectionExt as _;
use x11rb::protocol::xfixes::{self, ConnectionExt as _};
use x11rb::protocol::xproto::{ConnectionExt as _, Window, BUTTON_PRESS_EVENT, BUTTON_RELEASE_EVENT, KEY_PRESS_EVENT, KEY_RELEASE_EVENT, MOTION_NOTIFY_EVENT};
use x11rb::protocol::xtest::ConnectionExt as _;
use x11rb::protocol::Event;
use x11rb::rust_connection::RustConnection;
use x11rb::wrapper::ConnectionExt as _;

type Res<T = ()> = Result<T, Box<dyn std::error::Error>>;

const SHIFT_L: u32 = 0xffe1;

pub struct Os {
    c: RustConnection,
    root: Window,
    first: u8,
    per: usize,
    map: Vec<u32>,
    /// Keycodes no key uses, borrowed to type characters the keyboard layout lacks.
    spare: Vec<u8>,
    next_spare: usize,
    /// Wheel movement not yet worth a full notch (120), vertical and horizontal.
    rest: [i32; 2],
}

/// Windows virtual-key code → X keysym.
fn keysym_of(vk: u16) -> Option<u32> {
    Some(match vk {
        8 => 0xff08,
        9 => 0xff09,
        13 => 0xff0d,
        16 => SHIFT_L,
        17 => 0xffe3,
        18 => 0xffe9,
        20 => 0xffe5,
        27 => 0xff1b,
        32 => 0x20,
        33 => 0xff55,
        34 => 0xff56,
        35 => 0xff57,
        36 => 0xff50,
        37..=40 => 0xff51 + (vk as u32 - 37),
        44 => 0xff61,
        45 => 0xff63,
        46 => 0xffff,
        48..=57 => vk as u32,
        65..=90 => vk as u32 + 32,
        91 => 0xffeb,
        93 => 0xff67,
        112..=123 => 0xffbe + (vk as u32 - 112),
        _ => return None,
    })
}

/// Unicode character → X keysym.
fn keysym_of_char(c: char) -> u32 {
    let u = c as u32;
    match u {
        0x09 => 0xff09,
        0x20..=0x7e | 0xa0..=0xff => u,
        _ => 0x0100_0000 | u,
    }
}

impl Os {
    pub fn new() -> Res<Self> {
        let (c, screen) = x11rb::connect(None)?;
        let root = c.setup().roots[screen].root;
        c.xtest_get_version(2, 2)?.reply()?;
        c.xfixes_query_version(5, 0)?.reply()?;
        let mut os = Self { c, root, first: 8, per: 1, map: vec![], spare: vec![], next_spare: 0, rest: [0, 0] };
        os.load_keyboard()?;
        os.spare = os.map.chunks(os.per).enumerate().filter(|(_, k)| k.iter().all(|&s| s == 0)).map(|(i, _)| os.first + i as u8).take(8).collect();
        Ok(os)
    }

    fn load_keyboard(&mut self) -> Res {
        let (min, max) = (self.c.setup().min_keycode, self.c.setup().max_keycode);
        let r = self.c.get_keyboard_mapping(min, max - min + 1)?.reply()?;
        self.first = min;
        self.per = r.keysyms_per_keycode.max(1) as usize;
        self.map = r.keysyms;
        Ok(())
    }

    /// The layout may change while Dualo runs (keyboard switcher): reload it when X says so.
    fn follow_layout(&mut self) -> Res {
        let mut changed = false;
        while let Some(e) = self.c.poll_for_event()? {
            changed |= matches!(e, Event::MappingNotify(_));
        }
        if changed {
            self.load_keyboard()?;
        }
        Ok(())
    }

    /// The key that gives this keysym, alone (false) or with Shift (true).
    fn find(&self, sym: u32) -> Option<(u8, bool)> {
        for level in 0..2.min(self.per) {
            if let Some(i) = self.map.chunks(self.per).position(|k| k[level] == sym) {
                return Some((self.first + i as u8, level == 1));
            }
        }
        None
    }

    fn fake(&self, kind: u8, detail: u8, x: i16, y: i16) -> Res {
        self.c.xtest_fake_input(kind, detail, 0, self.root, x, y, 0)?;
        self.c.flush()?;
        Ok(())
    }

    fn code(&self, code: u8, down: bool) -> Res {
        self.fake(if down { KEY_PRESS_EVENT } else { KEY_RELEASE_EVENT }, code, 0, 0)
    }

    pub fn move_to(&mut self, x: i32, y: i32) -> Res {
        self.fake(MOTION_NOTIFY_EVENT, 0, x as i16, y as i16)
    }

    pub fn move_by(&mut self, dx: i32, dy: i32) -> Res {
        self.fake(MOTION_NOTIFY_EVENT, 1, dx as i16, dy as i16)
    }

    pub fn button(&mut self, name: &str, down: bool) -> Res {
        let b = match name {
            "right" => 3,
            "middle" => 2,
            _ => 1,
        };
        self.fake(if down { BUTTON_PRESS_EVENT } else { BUTTON_RELEASE_EVENT }, b, 0, 0)
    }

    pub fn wheel(&mut self, delta: i32, horizontal: bool) -> Res {
        let rest = &mut self.rest[horizontal as usize];
        *rest += delta;
        let steps = *rest / 120;
        *rest -= steps * 120;
        let button = match (horizontal, steps > 0) {
            (false, true) => 4,
            (false, false) => 5,
            (true, true) => 7,
            (true, false) => 6,
        };
        for _ in 0..steps.abs() {
            self.fake(BUTTON_PRESS_EVENT, button, 0, 0)?;
            self.fake(BUTTON_RELEASE_EVENT, button, 0, 0)?;
        }
        Ok(())
    }

    pub fn key(&mut self, vk: u16, down: bool) -> Res {
        self.follow_layout()?;
        if let Some((code, _)) = keysym_of(vk).and_then(|s| self.find(s)) {
            self.code(code, down)?;
        }
        Ok(())
    }

    pub fn text(&mut self, s: &str) -> Res {
        self.follow_layout()?;
        let shift = self.find(SHIFT_L).map(|(c, _)| c);
        for ch in s.chars().filter(|c| *c != '\r') {
            let sym = if ch == '\n' { 0xff0d } else { keysym_of_char(ch) };
            let (code, shifted) = match self.find(sym) {
                Some(k) => k,
                None => match self.borrow_key(sym)? {
                    Some(code) => (code, false),
                    None => continue,
                },
            };
            let hold = shift.filter(|_| shifted);
            if let Some(k) = hold {
                self.code(k, true)?;
            }
            self.code(code, true)?;
            self.code(code, false)?;
            if let Some(k) = hold {
                self.code(k, false)?;
            }
        }
        Ok(())
    }

    /// Give an unused key this character (é, €, emoji…).
    fn borrow_key(&mut self, sym: u32) -> Res<Option<u8>> {
        if self.spare.is_empty() {
            return Ok(None);
        }
        // Apps read the layout a little after the key press: before giving a key another
        // character, leave them the time to see the previous one.
        if self.next_spare > 0 && self.next_spare % self.spare.len() == 0 {
            sleep(Duration::from_millis(80));
        }
        let code = self.spare[self.next_spare % self.spare.len()];
        self.next_spare += 1;
        self.c.change_keyboard_mapping(1, code, 2, &[sym, sym])?;
        self.c.sync()?;
        sleep(Duration::from_millis(12));
        let i = (code - self.first) as usize * self.per;
        self.map[i] = sym;
        if self.per > 1 {
            self.map[i + 1] = sym;
        }
        Ok(Some(code))
    }

    pub fn pos(&mut self) -> Res<(i32, i32, &'static str)> {
        let p = self.c.query_pointer(self.root)?.reply()?;
        let name = self.c.xfixes_get_cursor_image_and_name()?.reply().map(|r| String::from_utf8_lossy(&r.name).to_lowercase()).unwrap_or_default();
        let kind = match name.as_str() {
            "text" | "xterm" | "ibeam" => "ibeam",
            "pointer" | "hand" | "hand1" | "hand2" | "pointing_hand" => "hand",
            "wait" | "watch" | "progress" | "left_ptr_watch" => "wait",
            "ns-resize" | "n-resize" | "s-resize" | "row-resize" | "sb_v_double_arrow" | "top_side" | "bottom_side" => "ns",
            "ew-resize" | "e-resize" | "w-resize" | "col-resize" | "sb_h_double_arrow" | "left_side" | "right_side" => "ew",
            "nwse-resize" | "nw-resize" | "se-resize" | "top_left_corner" | "bottom_right_corner" => "nwse",
            "nesw-resize" | "ne-resize" | "sw-resize" | "top_right_corner" | "bottom_left_corner" => "nesw",
            "move" | "fleur" | "all-scroll" | "grabbing" => "move",
            _ => "arrow",
        };
        Ok((p.root_x as i32, p.root_y as i32, kind))
    }

    pub fn screens(&mut self) -> Res<Value> {
        let list = self.c.randr_get_monitors(self.root, true)?.reply()?.monitors;
        let mut out = vec![];
        for m in list {
            let name = self.c.get_atom_name(m.name)?.reply().map(|r| String::from_utf8_lossy(&r.name).into_owned()).unwrap_or_default();
            out.push(json!({ "x": m.x, "y": m.y, "w": m.width, "h": m.height, "primary": m.primary, "name": name }));
        }
        Ok(Value::Array(out))
    }

    pub fn permissions(&mut self, _ask: bool) -> Value {
        json!({ "screen": true, "input": true })
    }

    pub fn media_key(&mut self, _name: &str) -> Res {
        Ok(())
    }

    /// Give back the borrowed keys.
    pub fn close(&mut self) {
        for code in self.spare.iter().take(self.next_spare) {
            let _ = self.c.change_keyboard_mapping(1, *code, 2, &[0, 0]);
        }
        let _ = self.c.sync();
    }
}

/// Counts clipboard changes: X tells us each time an app copies something.
pub struct ClipWatch {
    count: Option<Arc<AtomicU64>>,
    last: Option<u64>,
}

impl ClipWatch {
    pub fn new() -> Self {
        // On Wayland, X only hears about some of the changes: compare the text instead.
        let wayland = std::env::var_os("WAYLAND_DISPLAY").is_some();
        Self { count: if wayland { None } else { watch_selection().ok() }, last: None }
    }

    pub fn seq(&mut self, board: Option<&mut Clipboard>) -> u64 {
        if let Some(n) = &self.count {
            return n.load(Ordering::Relaxed);
        }
        use std::hash::{Hash, Hasher};
        let mut h = std::collections::hash_map::DefaultHasher::new();
        if let Some(t) = board.and_then(|b| b.get_text().ok()) {
            t.hash(&mut h);
            // The agent reads it as a JavaScript number: stay within 53 bits.
            self.last = Some(h.finish() >> 11);
        }
        self.last.unwrap_or(1)
    }
}

fn watch_selection() -> Res<Arc<AtomicU64>> {
    let (c, screen) = x11rb::connect(None)?;
    let root = c.setup().roots[screen].root;
    c.xfixes_query_version(5, 0)?.reply()?;
    let clipboard = c.intern_atom(false, b"CLIPBOARD")?.reply()?.atom;
    c.xfixes_select_selection_input(root, clipboard, xfixes::SelectionEventMask::SET_SELECTION_OWNER)?;
    c.flush()?;
    let count = Arc::new(AtomicU64::new(1));
    let n = count.clone();
    std::thread::spawn(move || {
        while let Ok(e) = c.wait_for_event() {
            if matches!(e, Event::XfixesSelectionNotify(_)) {
                n.fetch_add(1, Ordering::Relaxed);
            }
        }
    });
    Ok(count)
}
