//! macOS: Quartz events for the mouse and keyboard, NSPasteboard for clipboard changes.
//! macOS asks the user twice: "Accessibility" (to click and type) and "Screen Recording".
use std::ffi::c_void;
use std::io::BufRead;
use std::time::{Duration, Instant};

use arboard::Clipboard;
use core_graphics::display::CGDisplay;
use core_graphics::event::{CGEvent, CGEventFlags, CGEventTapLocation, CGEventType, CGMouseButton, EventField, ScrollEventUnit};
use core_graphics::event_source::{CGEventSource, CGEventSourceStateID};
use core_graphics::geometry::CGPoint;
use objc2_app_kit::{NSEvent, NSEventModifierFlags, NSEventType, NSPasteboard};
use objc2_foundation::{NSFileManager, NSPoint, NSString, NSURL};
use serde_json::{json, Value};

type Res<T = ()> = Result<T, Box<dyn std::error::Error>>;

#[link(name = "CoreGraphics", kind = "framework")]
extern "C" {
    fn CGPreflightScreenCaptureAccess() -> bool;
    fn CGRequestScreenCaptureAccess() -> bool;
    fn CGPreflightPostEventAccess() -> bool;
    fn CGRequestPostEventAccess() -> bool;
}

#[link(name = "Carbon", kind = "framework")]
extern "C" {
    static kTISPropertyUnicodeKeyLayoutData: *const c_void;
    fn TISCopyCurrentKeyboardLayoutInputSource() -> *const c_void;
    fn TISGetInputSourceProperty(source: *const c_void, key: *const c_void) -> *const c_void;
    fn LMGetKbdType() -> u8;
    fn UCKeyTranslate(layout: *const c_void, code: u16, action: u16, modifiers: u32, kbd: u32, options: u32, dead: *mut u32, max: usize, len: *mut usize, out: *mut u16) -> i32;
}

#[link(name = "CoreFoundation", kind = "framework")]
extern "C" {
    fn CFDataGetBytePtr(data: *const c_void) -> *const c_void;
    fn CFRelease(v: *const c_void);
}

pub struct Os {
    source: CGEventSource,
    flags: CGEventFlags,
    held: Option<CGMouseButton>,
    clicks: i64,
    last_click: Option<(Instant, CGPoint, &'static str)>,
}

/// Where a letter or digit sits on the current layout: on AZERTY, "A" is the key marked Q on a
/// US keyboard, and a shortcut must use the right one (⌘A must never become ⌘Q).
fn key_of_char(want: char) -> Option<u16> {
    unsafe {
        let source = TISCopyCurrentKeyboardLayoutInputSource();
        if source.is_null() {
            return None;
        }
        let data = TISGetInputSourceProperty(source, kTISPropertyUnicodeKeyLayoutData);
        let mut found = None;
        if !data.is_null() {
            let layout = CFDataGetBytePtr(data);
            for code in 0..=50u16 {
                let (mut dead, mut len, mut out) = (0u32, 0usize, [0u16; 4]);
                let r = UCKeyTranslate(layout, code, 3, 0, LMGetKbdType() as u32, 1, &mut dead, 4, &mut len, out.as_mut_ptr());
                if r == 0 && len == 1 && out[0] as u32 == want as u32 {
                    found = Some(code);
                    break;
                }
            }
        }
        CFRelease(source);
        found
    }
}

/// Windows virtual-key code → macOS key code.
fn key_of(vk: u16) -> Option<u16> {
    // The US positions, when the layout has no such character without Shift (digits on AZERTY).
    const LETTERS: [u16; 26] = [0, 11, 8, 2, 14, 3, 5, 4, 34, 38, 40, 37, 46, 45, 31, 35, 12, 15, 1, 17, 32, 9, 13, 7, 16, 6];
    const DIGITS: [u16; 10] = [29, 18, 19, 20, 21, 23, 22, 26, 28, 25];
    const F: [u16; 12] = [122, 120, 99, 118, 96, 97, 98, 100, 101, 109, 103, 111];
    Some(match vk {
        8 => 51,
        9 => 48,
        13 => 36,
        16 => 56,
        17 => 59,
        18 => 58,
        20 => 57,
        27 => 53,
        32 => 49,
        33 => 116,
        34 => 121,
        35 => 119,
        36 => 115,
        37 => 123,
        38 => 126,
        39 => 124,
        40 => 125,
        46 => 117,
        48..=57 => key_of_char((vk as u8) as char).unwrap_or(DIGITS[vk as usize - 48]),
        65..=90 => key_of_char((vk as u8 + 32) as char).unwrap_or(LETTERS[vk as usize - 65]),
        91 => 55,
        112..=123 => F[vk as usize - 112],
        _ => return None,
    })
}

fn failed<T>(_: T) -> Box<dyn std::error::Error> {
    "macOS a refusé l'événement".into()
}

impl Os {
    pub fn new() -> Res<Self> {
        let source = CGEventSource::new(CGEventSourceStateID::HIDSystemState).map_err(failed)?;
        Ok(Self { source, flags: CGEventFlags::CGEventFlagNull, held: None, clicks: 1, last_click: None })
    }

    fn at(&self) -> Res<CGPoint> {
        Ok(CGEvent::new(self.source.clone()).map_err(failed)?.location())
    }

    fn go(&self, p: CGPoint) -> Res {
        // With a button held, macOS expects "dragged" events.
        let (kind, button) = match self.held {
            Some(CGMouseButton::Right) => (CGEventType::RightMouseDragged, CGMouseButton::Right),
            Some(CGMouseButton::Center) => (CGEventType::OtherMouseDragged, CGMouseButton::Center),
            Some(b) => (CGEventType::LeftMouseDragged, b),
            None => (CGEventType::MouseMoved, CGMouseButton::Left),
        };
        let e = CGEvent::new_mouse_event(self.source.clone(), kind, p, button).map_err(failed)?;
        e.set_flags(self.flags);
        e.post(CGEventTapLocation::HID);
        Ok(())
    }

    pub fn move_to(&mut self, x: i32, y: i32) -> Res {
        self.go(CGPoint::new(x as f64, y as f64))
    }

    pub fn move_by(&mut self, dx: i32, dy: i32) -> Res {
        let from = self.at()?;
        let to = CGPoint::new(from.x + dx as f64, from.y + dy as f64);
        // Stay on a screen: slide along its edge instead of leaving it.
        let screens: Vec<_> = CGDisplay::active_displays().map_err(failed)?.into_iter().map(|d| CGDisplay::new(d).bounds()).collect();
        let on = |p: &CGPoint| screens.iter().find(|r| p.x >= r.origin.x && p.x < r.origin.x + r.size.width && p.y >= r.origin.y && p.y < r.origin.y + r.size.height);
        if on(&to).is_some() {
            return self.go(to);
        }
        let Some(r) = on(&from).or(screens.first()) else { return Ok(()) };
        self.go(CGPoint::new(
            to.x.clamp(r.origin.x, r.origin.x + r.size.width - 1.0),
            to.y.clamp(r.origin.y, r.origin.y + r.size.height - 1.0),
        ))
    }

    pub fn button(&mut self, name: &str, down: bool) -> Res {
        let p = self.at()?;
        let (name, button, kind) = match (name, down) {
            ("right", true) => ("right", CGMouseButton::Right, CGEventType::RightMouseDown),
            ("right", false) => ("right", CGMouseButton::Right, CGEventType::RightMouseUp),
            ("middle", true) => ("middle", CGMouseButton::Center, CGEventType::OtherMouseDown),
            ("middle", false) => ("middle", CGMouseButton::Center, CGEventType::OtherMouseUp),
            (_, true) => ("left", CGMouseButton::Left, CGEventType::LeftMouseDown),
            (_, false) => ("left", CGMouseButton::Left, CGEventType::LeftMouseUp),
        };
        if down {
            // macOS does not count clicks by itself: a double-click must say it is the second one.
            let again = self.last_click.as_ref().is_some_and(|(t, q, n)| {
                *n == name && t.elapsed() < Duration::from_millis(500) && (q.x - p.x).abs() < 5.0 && (q.y - p.y).abs() < 5.0
            });
            self.clicks = if again { self.clicks + 1 } else { 1 };
            self.last_click = Some((Instant::now(), p, name));
        }
        let e = CGEvent::new_mouse_event(self.source.clone(), kind, p, button).map_err(failed)?;
        e.set_integer_value_field(EventField::MOUSE_EVENT_CLICK_STATE, self.clicks);
        e.set_flags(self.flags);
        e.post(CGEventTapLocation::HID);
        self.held = if down { Some(button) } else { None };
        Ok(())
    }

    pub fn wheel(&mut self, delta: i32, horizontal: bool) -> Res {
        let px = delta / 2;
        let (v, h) = if horizontal { (0, -px) } else { (px, 0) };
        let e = CGEvent::new_scroll_event(self.source.clone(), ScrollEventUnit::PIXEL, 2, v, h, 0).map_err(failed)?;
        e.post(CGEventTapLocation::HID);
        Ok(())
    }

    pub fn key(&mut self, vk: u16, down: bool) -> Res {
        let Some(code) = key_of(vk) else { return Ok(()) };
        let modifier = match vk {
            16 => CGEventFlags::CGEventFlagShift,
            17 => CGEventFlags::CGEventFlagControl,
            18 => CGEventFlags::CGEventFlagAlternate,
            91 => CGEventFlags::CGEventFlagCommand,
            _ => CGEventFlags::CGEventFlagNull,
        };
        self.flags.set(modifier, down);
        let e = CGEvent::new_keyboard_event(self.source.clone(), code, down).map_err(failed)?;
        e.set_flags(self.flags);
        e.post(CGEventTapLocation::HID);
        Ok(())
    }

    pub fn text(&mut self, s: &str) -> Res {
        for ch in s.chars().filter(|c| *c != '\r') {
            if ch == '\n' {
                self.key(13, true)?;
                self.key(13, false)?;
                continue;
            }
            for down in [true, false] {
                let e = CGEvent::new_keyboard_event(self.source.clone(), 0, down).map_err(failed)?;
                e.set_flags(CGEventFlags::CGEventFlagNull);
                e.set_string(&ch.to_string());
                e.post(CGEventTapLocation::HID);
            }
            // Some apps drop characters that arrive too fast.
            std::thread::sleep(Duration::from_millis(2));
        }
        Ok(())
    }

    pub fn pos(&mut self) -> Res<(i32, i32, &'static str)> {
        let p = self.at()?;
        Ok((p.x as i32, p.y as i32, "arrow"))
    }

    /// Positions are in points; "scale" gives the real pixels (Retina), "index" is the number
    /// ffmpeg uses ("Capture screen N").
    pub fn screens(&mut self) -> Res<Value> {
        let main = CGDisplay::main().id;
        let list = CGDisplay::active_displays().map_err(failed)?;
        Ok(Value::Array(
            list.iter()
                .enumerate()
                .map(|(i, &id)| {
                    let d = CGDisplay::new(id);
                    let b = d.bounds();
                    let scale = d.display_mode().map(|m| m.pixel_width() as f64 / b.size.width.max(1.0)).unwrap_or(1.0);
                    json!({
                        "x": b.origin.x as i32, "y": b.origin.y as i32, "w": b.size.width as i32, "h": b.size.height as i32,
                        "primary": id == main, "name": format!("display-{id}"), "index": i, "scale": scale,
                    })
                })
                .collect(),
        ))
    }

    pub fn permissions(&mut self, ask: bool) -> Value {
        unsafe {
            if ask {
                CGRequestScreenCaptureAccess();
                CGRequestPostEventAccess();
            }
            json!({ "screen": CGPreflightScreenCaptureAccess(), "input": CGPreflightPostEventAccess() })
        }
    }

    /// The keyboard's media keys, for players we do not know (browsers, VLC…).
    pub fn media_key(&mut self, name: &str) -> Res {
        let key: isize = match name {
            "playpause" => 16,
            "next" => 17,
            "prev" => 18,
            _ => return Ok(()),
        };
        for state in [0xa, 0xb] {
            let e = NSEvent::otherEventWithType_location_modifierFlags_timestamp_windowNumber_context_subtype_data1_data2(
                NSEventType::SystemDefined,
                NSPoint::new(0.0, 0.0),
                NSEventModifierFlags(state << 8),
                0.0,
                0,
                None,
                8,
                (key << 16) | ((state as isize) << 8),
                -1,
            );
            if let Some(cg) = e.and_then(|e| e.CGEvent()) {
                objc2_core_graphics::CGEvent::post(objc2_core_graphics::CGEventTapLocation::HIDEventTap, Some(&cg));
            }
        }
        Ok(())
    }

    pub fn close(&mut self) {}
}

pub struct ClipWatch;

impl ClipWatch {
    pub fn new() -> Self {
        Self
    }
    pub fn seq(&mut self, _board: Option<&mut Clipboard>) -> u64 {
        NSPasteboard::generalPasteboard().changeCount() as u64
    }
}

/// Moves the paths on stdin to the Trash; prints the ones macOS refused.
pub fn trash() {
    let files = NSFileManager::defaultManager();
    for path in std::io::stdin().lock().lines().map_while(Result::ok).filter(|l| !l.is_empty()) {
        let url = NSURL::fileURLWithPath(&NSString::from_str(&path));
        if files.trashItemAtURL_resultingItemURL_error(&url, None).is_err() {
            println!("{path}");
        }
    }
}
