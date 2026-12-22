//! Presentation pointer on X11: a small round window above everything, that clicks go through.
//! Lines on stdin: "move <x> <y>" (0..1 of the screen showing the mouse), "hide", "quit".
use std::io::BufRead;

use x11rb::connection::Connection;
use x11rb::protocol::randr::ConnectionExt as _;
use x11rb::protocol::shape::{self, ConnectionExt as _};
use x11rb::protocol::xproto::*;

const SIZE: i32 = 27;

pub fn run() {
    if let Err(e) = draw() {
        eprintln!("dualo-helper : pointeur laser indisponible ({e})");
        std::process::exit(1);
    }
}

/// A disc made of one rectangle per line.
fn disc(radius: i32) -> Vec<Rectangle> {
    let c = SIZE / 2;
    (-radius..=radius)
        .map(|dy| {
            let half = (((radius * radius - dy * dy) as f64).sqrt()) as i32;
            Rectangle { x: (c - half) as i16, y: (c + dy) as i16, width: (2 * half + 1) as u16, height: 1 }
        })
        .collect()
}

fn draw() -> Result<(), Box<dyn std::error::Error>> {
    let (c, n) = x11rb::connect(None)?;
    let screen = &c.setup().roots[n];
    let root = screen.root;
    let win = c.generate_id()?;
    let aux = CreateWindowAux::new().override_redirect(1).background_pixel(0x960000);
    c.create_window(x11rb::COPY_DEPTH_FROM_PARENT, win, root, 0, 0, SIZE as u16, SIZE as u16, 0, WindowClass::INPUT_OUTPUT, screen.root_visual, &aux)?;
    c.shape_rectangles(shape::SO::SET, shape::SK::BOUNDING, ClipOrdering::UNSORTED, win, 0, 0, &disc(13))?;
    c.shape_rectangles(shape::SO::SET, shape::SK::INPUT, ClipOrdering::UNSORTED, win, 0, 0, &[])?;
    let gc = c.generate_id()?;
    c.create_gc(gc, win, &CreateGCAux::new())?;
    let mut shown = false;
    for line in std::io::stdin().lock().lines() {
        let line = line?;
        let p: Vec<&str> = line.split_whitespace().collect();
        match p.first().copied() {
            Some("move") if p.len() >= 3 => {
                let (fx, fy): (f64, f64) = (p[1].parse().unwrap_or(0.5), p[2].parse().unwrap_or(0.5));
                let at = c.query_pointer(root)?.reply()?;
                let inside = |m: &x11rb::protocol::randr::MonitorInfo| {
                    let (px, py) = (at.root_x as i32, at.root_y as i32);
                    px >= m.x as i32 && px < m.x as i32 + m.width as i32 && py >= m.y as i32 && py < m.y as i32 + m.height as i32
                };
                let list = c.randr_get_monitors(root, true)?.reply()?.monitors;
                let Some(m) = list.iter().find(|m| inside(m)).or(list.first()) else { continue };
                let x = m.x as i32 + (fx * m.width as f64) as i32 - SIZE / 2;
                let y = m.y as i32 + (fy * m.height as f64) as i32 - SIZE / 2;
                c.configure_window(win, &ConfigureWindowAux::new().x(x).y(y).stack_mode(StackMode::ABOVE))?;
                if !shown {
                    c.map_window(win)?;
                    shown = true;
                }
                for (radius, color) in [(10, 0xdc1414), (7, 0xff463c), (3, 0xffe6dc)] {
                    c.change_gc(gc, &ChangeGCAux::new().foreground(color))?;
                    c.poly_fill_rectangle(win, gc, &disc(radius))?;
                }
            }
            Some("hide") => {
                c.unmap_window(win)?;
                shown = false;
            }
            Some("quit") => break,
            _ => {}
        }
        c.flush()?;
    }
    Ok(())
}
