import { spawn, type ChildProcess } from "node:child_process";
import type { IncomingMessage } from "node:http";
import { join } from "node:path";
import type { Duplex } from "node:stream";
import { WebSocketServer, type WebSocket } from "ws";
import { deviceOf, isLocal } from "./auth.ts";
import { loadConfig, saveConfig, type Device } from "./config.ts";
import { onRevoke } from "./devices.ts";
import { notify as notifyNote } from "./notify.ts";
import { features, FFMPEG, HELPER, IS_MAC, IS_WIN } from "./platform.ts";
import { AGENT_DIR } from "./system.ts";

/**
 * Remote control of this PC from the iPhone.
 *
 * Screen: ffmpeg films one monitor (gdigrab) and encodes it as low-latency H.264
 * (Intel Quick Sync when available, x264 otherwise). The Annex-B stream is cut into
 * access units on AUD NALs and each one is sent as a binary WebSocket message; the
 * phone decodes it with WebCodecs. A viewer that falls behind (Wi-Fi hiccup) skips
 * to the next keyframe instead of piling up delay. Browsers without WebCodecs get
 * the old MJPEG stream (one JPEG at a time, sent when the previous one is drawn).
 *
 * The mouse cursor is not burnt into the video: the phone draws its own cursor,
 * which moves instantly under the finger, and the agent reports the real position
 * and shape 30 times a second.
 *
 * Input: one long-lived process replays mouse and keyboard events and answers "screens" /
 * "pos" queries: tray/input.ps1 (SendInput) on Windows, dualo-helper on macOS and Linux.
 * There, ffmpeg films the screen with avfoundation (macOS) or x11grab (Linux).
 */

type Quality = "low" | "medium" | "high";
/** h264: WebCodecs (any profile, Intel encoder); h264b: baseline for the in-page WebAssembly decoder; mjpeg: images. */
type Codec = "h264" | "h264b" | "mjpeg";
const PRESETS: Record<Quality, { fps: number; width: number; kbps: number; q: number }> = {
  low: { fps: 20, width: 1280, kbps: 1800, q: 10 },
  medium: { fps: 30, width: 1600, kbps: 4000, q: 7 },
  high: { fps: 30, width: 1920, kbps: 8000, q: 5 },
};

type Screen = { x: number; y: number; w: number; h: number; primary: boolean; name: string; adapter?: string; index?: number; scale?: number };
/** Virtual monitors (a TV or the iPhone used as a second screen) are created by a virtual display driver. */
const isVirtual = (s: Screen) => /virtual|idd|parsec|spacedesk|usbmmidd/i.test(s.adapter ?? "");
type Viewer = {
  ws: WebSocket;
  device: Device | null; // null: the PC itself (tests only)
  /** Display only (TV, iPhone used as a screen): sees the screen, never controls it. */
  display: boolean;
  /** Uses the virtual monitor as a second screen (Windows desktop extended onto it). */
  extend: boolean;
  codec: Codec;
  quality: Quality;
  screen: number;
  needKey: boolean; // h264: wait for a keyframe before sending
  ready: boolean; // mjpeg: previous image drawn
  sent: number; // mjpeg: last image id sent
};

const viewers = new Set<Viewer>();
const listeners = new Set<() => void>();
let screens: Screen[] = [];

/** The phone that asked to pilot this PC, until someone answers (or two minutes). */
let asking: { name: string; at: number } | null = null;
export function askRemote(name: string | null): void {
  asking = name ? { name, at: Date.now() } : null;
}

export function remoteStatus() {
  const who = [...viewers].filter((v) => !v.display).map((v) => v.device).filter((d): d is Device => d !== null);
  const shows = [...viewers].filter((v) => v.display).map((v) => v.device).filter((d): d is Device => d !== null);
  return {
    enabled: loadConfig().remoteControl !== false,
    asking: asking && Date.now() - asking.at < 120_000 ? asking.name : null,
    active: viewers.size > 0,
    viewers: viewers.size,
    devices: who.map((d) => d.id),
    names: [...new Set(who.map((d) => d.name))],
    displays: [...new Set(shows.map((d) => d.name))],
  };
}

// A revoked device loses the screen at once.
onRevoke((id) => {
  for (const v of viewers) if (v.device?.id === id) v.ws.close(4001, "appareil déconnecté");
});
export function onRemoteChange(fn: () => void): void {
  listeners.add(fn);
}
const notify = () => listeners.forEach((fn) => fn());

// ---------- input helper process ----------

let input: ChildProcess | null = null;
let inputBuf = "";
const lineWaiters: { prefix: string; resolve: (line: string) => void }[] = [];

function ensureInput(): ChildProcess {
  if (input && input.exitCode === null) return input;
  const [file, args] = IS_WIN
    ? ["powershell.exe", ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-File", join(AGENT_DIR, "tray", "input.ps1")]]
    : [HELPER, ["input"]];
  input = spawn(file, args, { windowsHide: true, stdio: ["pipe", "pipe", "pipe"] });
  input.on("error", (e) => {
    console.error(`[pilotage] ${e.message}`);
    input = null;
  });
  input.stdin?.on("error", () => {}); // it stopped meanwhile: "exit" follows
  inputBuf = "";
  input.stdout?.setEncoding("utf8");
  input.stdout?.on("data", (d: string) => {
    inputBuf += d;
    let i: number;
    while ((i = inputBuf.indexOf("\n")) !== -1) {
      const line = inputBuf.slice(0, i).trim();
      inputBuf = inputBuf.slice(i + 1);
      onInputLine(line);
    }
  });
  input.stderr?.on("data", (d) => console.warn(String(d).trim()));
  input.on("exit", () => (input = null));
  return input;
}

/** The helper weighs 70 MB: it leaves once nobody pilots the PC or copies anything for a while. */
let inputUsed = 0;
setInterval(() => {
  if (input && !viewers.size && Date.now() - inputUsed > 60_000) input.kill();
}, 30_000).unref();

export function sendInput(line: string): void {
  inputUsed = Date.now();
  ensureInput().stdin?.write(line + "\n");
}

export function query(cmd: string, prefix: string, timeoutMs = 3000): Promise<string> {
  return new Promise((resolve) => {
    const w = { prefix, resolve };
    lineWaiters.push(w);
    sendInput(cmd);
    setTimeout(() => {
      const i = lineWaiters.indexOf(w);
      if (i !== -1) {
        lineWaiters.splice(i, 1);
        resolve("");
      }
    }, timeoutMs);
  });
}

function onInputLine(line: string): void {
  if (line.startsWith("pos ")) return onCursor(line);
  const i = lineWaiters.findIndex((w) => line.startsWith(w.prefix));
  if (i !== -1) lineWaiters.splice(i, 1)[0].resolve(line);
}

async function loadScreens(): Promise<Screen[]> {
  const line = await query("screens", "screens ", 8000);
  try {
    const list = JSON.parse(line.slice(8)) as Screen[];
    if (list.length) screens = list.sort((a, b) => Number(b.primary) - Number(a.primary) || a.x - b.x);
  } catch {
    /* keep previous */
  }
  if (!screens.length) screens = [{ x: 0, y: 0, w: 1920, h: 1080, primary: true, name: "Écran" }];
  return screens;
}

// ---------- cursor reporting ----------

let cursorTimer: NodeJS.Timeout | null = null;
let lastCursor = "";

function onCursor(line: string): void {
  if (line === lastCursor) return;
  lastCursor = line;
  const [, xs, ys, kind] = line.split(" ");
  const px = Number(xs);
  const py = Number(ys);
  for (const v of viewers) {
    const s = screens[v.screen] ?? screens[0];
    if (!s) continue;
    const inside = px >= s.x && px < s.x + s.w && py >= s.y && py < s.y + s.h;
    sendJson(v, { t: "cursor", x: (px - s.x) / s.w, y: (py - s.y) / s.h, k: inside ? kind : "none" });
  }
}

function startCursor(): void {
  cursorTimer ??= setInterval(() => sendInput("pos"), 33);
}
function stopCursor(): void {
  if (cursorTimer) clearInterval(cursorTimer);
  cursorTimer = null;
  lastCursor = "";
}

// ---------- capture ----------

/** The graphics chip's encoder: Intel Quick Sync on Windows, VideoToolbox on macOS. */
const HARDWARE = IS_WIN ? "h264_qsv" : IS_MAC ? "h264_videotoolbox" : null;
let encoder: "h264_qsv" | "h264_videotoolbox" | "libx264" | null = null;
export const forgetEncoder = () => void (encoder = null);
async function pickEncoder(): Promise<NonNullable<typeof encoder>> {
  if (encoder) return encoder;
  if (!HARDWARE) return (encoder = "libx264");
  const ok = await new Promise<boolean>((done) => {
    const p = spawn(FFMPEG, [
      "-hide_banner", "-loglevel", "error", "-f", "lavfi", "-i", "color=s=320x240:r=10",
      "-frames:v", "3", "-c:v", HARDWARE, "-f", "null", "-",
    ], { windowsHide: true });
    p.on("error", () => done(false));
    p.on("exit", (code) => done(code === 0));
  });
  encoder = ok && process.env.DUALO_NO_QSV !== "1" ? HARDWARE : "libx264";
  return encoder;
}

type Capture = {
  key: string;
  proc: ChildProcess;
  codec: Codec;
  screen: number;
  width: number;
  height: number;
  codecString: string; // "avc1.4d401f"
  latest: Buffer | null; // mjpeg
  frameId: number;
};
const captures = new Map<string, Capture>();

function captureKey(v: Viewer): string {
  return `${v.codec}|${v.quality}|${v.screen}`;
}

const START = Buffer.from([0, 0, 1]);

function hex2(n: number) {
  return n.toString(16).padStart(2, "0");
}

/** What ffmpeg films: one monitor, without the mouse cursor. */
function grabInput(s: Screen, fps: number): string[] {
  if (IS_MAC) return ["-f", "avfoundation", "-framerate", String(fps), "-capture_cursor", "0", "-i", `Capture screen ${s.index ?? 0}:none`];
  const size = `${s.w}x${s.h}`;
  if (!IS_WIN) return ["-f", "x11grab", "-framerate", String(fps), "-draw_mouse", "0", "-video_size", size, "-i", `${process.env.DISPLAY || ":0"}+${s.x},${s.y}`];
  return ["-f", "gdigrab", "-framerate", String(fps), "-draw_mouse", "0", "-offset_x", String(s.x), "-offset_y", String(s.y), "-video_size", size, "-i", "desktop"];
}

function startCaptureFor(key: string, codec: Codec, quality: Quality, screenIndex: number): void {
  if (captures.has(key)) return;
  const s = screens[screenIndex] ?? screens[0];
  const p = PRESETS[quality];
  // The WebAssembly decoder has no cropping: keep both sides multiples of 16.
  const align = codec === "h264b" ? 16 : 2;
  const outW = Math.floor(Math.min(p.width, Math.round(s.w * (s.scale ?? 1))) / align) * align;
  const outH = Math.max(align, Math.round((s.h * outW) / s.w / align) * align);
  const grab = [
    "-hide_banner", "-loglevel", "error",
    ...grabInput(s, p.fps),
    "-vf", `scale=${outW}:${outH}:flags=fast_bilinear,format=${codec === "mjpeg" ? "yuvj420p" : codec === "h264" && encoder !== "libx264" ? "nv12" : "yuv420p"}`,
  ];
  let args: string[];
  if (codec === "mjpeg") {
    args = [...grab, "-c:v", "mjpeg", "-q:v", String(p.q), "-f", "mjpeg", "pipe:1"];
  } else if (codec === "h264" && encoder === "h264_qsv") {
    args = [
      ...grab, "-c:v", "h264_qsv", "-preset", "veryfast", "-profile:v", "main",
      "-b:v", `${p.kbps}k`, "-maxrate", `${Math.round(p.kbps * 1.5)}k`, "-bufsize", `${Math.round(p.kbps / 2)}k`,
      "-g", String(p.fps), "-bf", "0", "-async_depth", "1", "-low_delay_brc", "1", "-aud", "1",
      "-f", "h264", "pipe:1",
    ];
  } else if (codec === "h264" && encoder === "h264_videotoolbox") {
    args = [
      ...grab, "-c:v", "h264_videotoolbox", "-realtime", "1", "-profile:v", "main",
      "-b:v", `${p.kbps}k`, "-maxrate", `${Math.round(p.kbps * 1.5)}k`, "-bufsize", `${p.kbps}k`,
      "-g", String(p.fps), "-bf", "0",
      // This encoder writes no AUD, and we cut the stream on them.
      "-bsf:v", "h264_mp4toannexb,h264_metadata=aud=insert", "-flush_packets", "1", "-f", "h264", "pipe:1",
    ];
  } else {
    args = [
      ...grab,
      "-c:v", "libx264", "-preset", "ultrafast", "-tune", "zerolatency", "-profile:v", "baseline",
      "-b:v", `${p.kbps}k`, "-maxrate", `${p.kbps}k`, "-bufsize", `${Math.round(p.kbps / 2)}k`,
      "-g", String(p.fps), "-x264-params", "aud=1:repeat-headers=1", "-f", "h264", "pipe:1",
    ];
  }
  const proc = spawn(FFMPEG, args, { windowsHide: true });
  const cap: Capture = { key, proc, codec, screen: screenIndex, width: outW, height: outH, codecString: "avc1.4d401f", latest: null, frameId: 0 };
  captures.set(key, cap);
  proc.on("error", (e) => {
    // Not started (ffmpeg missing): no "exit" will come, a later viewer must be able to try again.
    console.error(`[pilotage] ffmpeg : ${e.message}`);
    if (captures.get(key) === cap) captures.delete(key);
  });
  let errText = "";
  proc.stderr?.on("data", (d) => (errText = (errText + d).slice(-1500)));

  let pending: Buffer = Buffer.alloc(0);
  proc.stdout?.on("data", (chunk: Buffer) => {
    pending = pending.length ? Buffer.concat([pending, chunk]) : chunk;
    if (codec === "mjpeg") {
      let end: number;
      while ((end = pending.indexOf(Buffer.from([0xff, 0xd9]))) !== -1) {
        const frame = pending.subarray(0, end + 2);
        pending = pending.subarray(end + 2);
        const start = frame.indexOf(Buffer.from([0xff, 0xd8]));
        if (start === -1) continue;
        cap.latest = frame.subarray(start);
        cap.frameId++;
        for (const v of viewers) if (captureKey(v) === key && v.ready) pushJpeg(v, cap);
      }
    } else {
      // Annex B: an access unit starts at each AUD (NAL type 9).
      let from = 0;
      for (;;) {
        const sc = pending.indexOf(START, from + 4);
        if (sc === -1) break;
        if ((pending[sc + 3] & 0x1f) === 9 && sc > 0) {
          const end = pending[sc - 1] === 0 ? sc - 1 : sc; // 4-byte start code
          emitAccessUnit(cap, pending.subarray(0, end));
          pending = pending.subarray(end);
          from = 0;
          continue;
        }
        from = sc;
      }
    }
    if (pending.length > 16 * 1024 * 1024) pending = Buffer.alloc(0);
  });
  proc.on("exit", (code) => {
    if (captures.get(key) === cap) captures.delete(key);
    if (code && code !== 255 && errText) console.error(`[pilotage] ffmpeg : ${errText.trim()}`);
    // Encoder trouble (driver update…): fall back to x264 for the next try.
    if (codec === "h264" && encoder !== "libx264" && code && /qsv|mfx|device|videotoolbox/i.test(errText)) encoder = "libx264";
    // Still watched (screen resolution change, encoder crash): start again.
    if ([...viewers].some((v) => captureKey(v) === key)) setTimeout(() => startCaptureFor(key, codec, quality, screenIndex), 800);
  });
}

function emitAccessUnit(cap: Capture, au: Buffer): void {
  let key = false;
  for (let i = au.indexOf(START); i !== -1 && i < au.length - 4; i = au.indexOf(START, i + 3)) {
    const type = au[i + 3] & 0x1f;
    if (type === 5) key = true;
    if (type === 7) cap.codecString = `avc1.${hex2(au[i + 4])}${hex2(au[i + 5])}${hex2(au[i + 6])}`;
  }
  const header = Buffer.from([key ? 1 : 0]);
  for (const v of viewers) {
    if (captureKey(v) !== cap.key || v.ws.readyState !== v.ws.OPEN) continue;
    // Falling behind: drop until the next keyframe rather than adding delay.
    if (v.ws.bufferedAmount > 1_500_000) v.needKey = true;
    if (v.needKey) {
      if (!key) continue;
      v.needKey = false;
      sendJson(v, { t: "config", codec: cap.codecString, width: cap.width, height: cap.height });
    }
    v.ws.send(Buffer.concat([header, au]), { binary: true });
  }
}

function pushJpeg(v: Viewer, cap: Capture): void {
  if (!cap.latest || v.sent === cap.frameId || v.ws.readyState !== v.ws.OPEN) return;
  v.ready = false;
  v.sent = cap.frameId;
  v.ws.send(cap.latest, { binary: true });
}

/** Start what viewers need, stop what nobody watches any more. */
function syncCaptures(): void {
  const wanted = new Map<string, Viewer>();
  for (const v of viewers) wanted.set(captureKey(v), v);
  for (const [key, cap] of captures) {
    if (!wanted.has(key)) {
      captures.delete(key);
      cap.proc.removeAllListeners("exit");
      cap.proc.kill();
    }
  }
  for (const [key, v] of wanted) startCaptureFor(key, v.codec, v.quality, v.screen);
}

// ---------- messages from the phone ----------

const BUTTONS = new Set(["left", "right", "middle"]);
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, Number.isFinite(n) ? n : 0));

type Msg = {
  t: string;
  x?: number;
  y?: number;
  dx?: number;
  dy?: number;
  b?: string;
  vk?: number;
  ext?: boolean;
  mode?: string;
  text?: string;
  q?: Quality;
  codec?: Codec;
  screen?: number;
  w?: number;
  h?: number;
};

function sendJson(v: Viewer, m: object): void {
  if (v.ws.readyState === v.ws.OPEN) v.ws.send(JSON.stringify(m));
}

/** Name shown for a screen: the one chosen on the PC, else "Écran 1", "Second écran"… */
function screenLabel(x: Screen, i: number): string {
  return loadConfig().screenNames?.[x.name]?.trim() || (isVirtual(x) ? "Second écran" : `Écran ${i + 1}`);
}

/** The PC's screens, for the settings page (loads them if needed). */
export async function listScreens() {
  if (!screens.length || screens[0].name === "Écran") screens = await loadScreens();
  return screens.map((x, i) => ({ id: x.name, label: screenLabel(x, i), w: x.w, h: x.h, primary: x.primary, virtual: isVirtual(x) }));
}

/** Rename a screen (empty name = back to the default). Open viewers see it at once. */
export function renameScreen(id: string, label: string): void {
  const cfg = loadConfig();
  const names = { ...(cfg.screenNames ?? {}) };
  const clean = label.replace(/[\x00-\x1f]/g, "").trim().slice(0, 40);
  if (clean) names[id] = clean;
  else delete names[id];
  cfg.screenNames = names;
  saveConfig(cfg);
  for (const v of viewers) sendScreens(v);
}

function sendScreens(v: Viewer): void {
  const s = screens[v.screen] ?? screens[0];
  sendJson(v, {
    t: "screens",
    current: v.screen,
    list: screens.map((x, i) => ({ i, w: x.w, h: x.h, primary: x.primary, virtual: isVirtual(x), name: screenLabel(x, i) })),
    w: s.w,
    h: s.h,
  });
}

const INPUT = new Set(["abs", "rel", "down", "up", "wheel", "hwheel", "key", "text"]);

// ---------- second screen (virtual monitor) ----------

const DISPLAY_SWITCH = "C:\\Windows\\System32\\DisplaySwitch.exe";
let extendedByUs = false;

function displaySwitch(mode: "/extend" | "/internal"): Promise<void> {
  return new Promise((done) => {
    const p = spawn(DISPLAY_SWITCH, [mode], { windowsHide: true });
    p.on("exit", () => done());
    p.on("error", () => done());
  });
}

/** Resolutions the virtual display driver offers (see vdd_settings.xml). */
const VIRTUAL_MODES: [number, number][] = [[1920, 1080], [1280, 720], [1366, 768], [1920, 886], [2532, 1170], [2560, 1440], [800, 600]];
function bestMode(w: number, h: number): [number, number] {
  const ar = w / Math.max(1, h);
  // Same shape as the TV / phone, not bigger than 1080p (encoding stays fast).
  const ok = VIRTUAL_MODES.filter(([mw, mh]) => mh <= 1170 && mw <= 2560);
  return ok.sort((a, b) => Math.abs(a[0] / a[1] - ar) * 4 + Math.abs(a[1] - Math.min(h, 1080)) / 1080 - (Math.abs(b[0] / b[1] - ar) * 4 + Math.abs(b[1] - Math.min(h, 1080)) / 1080))[0];
}

/** Make sure the virtual monitor is part of the desktop, at a size that fits the viewer. */
async function startExtend(v: Viewer, w: number, h: number): Promise<void> {
  if (!features.secondScreen) {
    sendJson(v, { t: "extend", ok: false, reason: "Le second écran n'existe pour l'instant que sur un PC Windows." });
    return;
  }
  v.extend = true;
  console.log(`[second écran] demande ${w}x${h}, écrans: ${screens.map((s) => `${s.w}x${s.h} ${s.adapter ?? ""}`).join(" | ")}`);
  if (!screens.some(isVirtual)) {
    await displaySwitch("/extend");
    extendedByUs = true;
    // Windows takes a few seconds to attach the monitor: poll for it.
    for (let t = 0; t < 16 && !screens.some(isVirtual); t++) {
      await new Promise((r) => setTimeout(r, 500));
      await loadScreens();
    }
  }
  const virt = screens.find(isVirtual);
  console.log(`[second écran] après extension: ${screens.map((s) => `${s.w}x${s.h} ${s.adapter ?? ""}`).join(" | ")}`);
  if (!virt) {
    sendJson(v, { t: "extend", ok: false, reason: "Pas d'écran virtuel : installe-le sur le PC, dans Dualo › Réglages › Composants." });
    return;
  }
  const [mw, mh] = bestMode(w, h);
  if (virt.w !== mw || virt.h !== mh) {
    await query(`setres ${virt.name} ${mw} ${mh}`, "setres ", 8000);
    await new Promise((r) => setTimeout(r, 800));
    await loadScreens();
  }
  const i = screens.findIndex(isVirtual);
  v.screen = i;
  v.needKey = true;
  // Captures of the old geometry are stale: restart them.
  for (const [key, cap] of captures) {
    captures.delete(key);
    cap.proc.removeAllListeners("exit");
    cap.proc.kill();
  }
  for (const x of viewers) sendScreens(x);
  sendJson(v, { t: "extend", ok: true, screen: i });
  syncCaptures();
}

/** Back to "PC screen only" when nobody uses the second screen any more (only if we extended it). */
async function stopExtendIfUnused(): Promise<void> {
  if (!extendedByUs || [...viewers].some((x) => x.extend)) return;
  // Never cut a real second monitor the user had before.
  if (screens.filter((s) => !isVirtual(s)).length > 1) return;
  extendedByUs = false;
  await displaySwitch("/internal");
  for (let t = 0; t < 12 && screens.some(isVirtual); t++) {
    await new Promise((r) => setTimeout(r, 500));
    await loadScreens();
  }
}

/** The driver was just installed: Windows adds its screen to the desktop, keep it off until asked for. */
export async function turnOffVirtualScreen(): Promise<void> {
  for (let t = 0; t < 8 && !screens.some(isVirtual); t++) {
    await new Promise((r) => setTimeout(r, 500));
    await loadScreens();
  }
  if (!screens.some(isVirtual)) return;
  extendedByUs = true;
  await stopExtendIfUnused();
}

function handle(v: Viewer, m: Msg): void {
  if (v.display && INPUT.has(m.t)) return; // a screen never controls the PC
  switch (m.t) {
    case "hello":
      if (m.codec === "h264" || m.codec === "h264b" || m.codec === "mjpeg") v.codec = m.codec;
      if (m.q && m.q in PRESETS) v.quality = m.q;
      v.needKey = true;
      sendScreens(v);
      return syncCaptures();
    case "ack":
      v.ready = true;
      for (const cap of captures.values()) if (cap.key === captureKey(v)) pushJpeg(v, cap);
      return;
    case "quality":
      if (m.q && m.q in PRESETS && m.q !== v.quality) {
        v.quality = m.q;
        v.needKey = true;
        syncCaptures();
      }
      return;
    case "extend":
      void startExtend(v, Math.round(Number(m.w)) || 1920, Math.round(Number(m.h)) || 1080);
      return;
    case "mirror":
      v.extend = false;
      void stopExtendIfUnused();
      return;
    case "screen": {
      const i = Math.round(Number(m.screen));
      if (i >= 0 && i < screens.length && i !== v.screen) {
        v.screen = i;
        v.needKey = true;
        sendScreens(v);
        syncCaptures();
      }
      return;
    }
    case "abs": {
      // Position on the viewer's monitor (0..1) → virtual desktop pixels.
      const s = screens[v.screen] ?? screens[0];
      const x = Math.round(s.x + clamp(Number(m.x), 0, 0.9999) * s.w);
      const y = Math.round(s.y + clamp(Number(m.y), 0, 0.9999) * s.h);
      return sendInput(`absv ${x} ${y}`);
    }
    case "rel":
      return sendInput(`rel ${Math.round(clamp(Number(m.dx), -4000, 4000))} ${Math.round(clamp(Number(m.dy), -4000, 4000))}`);
    case "down":
    case "up":
      if (BUTTONS.has(m.b ?? "")) sendInput(`${m.t} ${m.b}`);
      return;
    case "wheel":
      return sendInput(`wheel ${Math.round(clamp(Number(m.dy), -2400, 2400))}`);
    case "hwheel":
      return sendInput(`hwheel ${Math.round(clamp(Number(m.dx), -2400, 2400))}`);
    case "key": {
      const vk = Math.round(Number(m.vk));
      if (vk > 0 && vk < 256 && ["down", "up", "tap"].includes(m.mode ?? "")) sendInput(`key ${vk} ${m.mode}${m.ext ? " ext" : ""}`);
      return;
    }
    case "text":
      if (typeof m.text === "string" && m.text.length > 0 && m.text.length <= 4000) {
        sendInput(`text ${Buffer.from(m.text, "utf16le").toString("base64")}`);
      }
      return;
  }
}

/**
 * macOS only films the screen and moves the mouse for apps the user allowed. Without that, the
 * phone would show a bare wallpaper: open macOS's request, and say on the Mac what to do.
 */
async function checkMacPermissions(): Promise<void> {
  if (!IS_MAC) return;
  try {
    const p = JSON.parse((await query("perm", "perm ")).slice(5)) as { screen: boolean; input: boolean };
    if (p.screen && p.input) return;
    sendInput("permask");
    const missing = [!p.screen && "Enregistrement de l'écran", !p.input && "Accessibilité"].filter(Boolean).join(" et ");
    notifyNote({ to: "pc", kind: "remote", title: "Autorise Dualo sur ce Mac", body: `Réglages Système › Confidentialité et sécurité › ${missing} : active Dualo, puis relance-le.` });
  } catch {
    /* helper not ready: asked again at the next connection */
  }
}

// ---------- WebSocket ----------

/** A device gone for less than that is still the same visit: the PC was already told. */
const AWAY = 10 * 60_000;
const lastSeen = new Map<string, number>();

const wss = new WebSocketServer({ noServer: true, maxPayload: 64 * 1024, perMessageDeflate: false });

wss.on("connection", async (ws: WebSocket, req: IncomingMessage, device: Device | null) => {
  const display = new URL(req.url ?? "/", "http://dualo.local").searchParams.get("role") === "display";
  const v: Viewer = { ws, device, display, extend: false, codec: "mjpeg", quality: "medium", screen: 0, needKey: true, ready: true, sent: 0 };
  // Messages may arrive before the screens are known: queue them.
  const early: Msg[] = [];
  let started = false;
  ws.on("message", (data, isBinary) => {
    if (isBinary) return;
    let m: Msg;
    try {
      m = JSON.parse(data.toString());
    } catch {
      return;
    }
    if (started) handle(v, m);
    else early.push(m);
  });
  ws.on("close", () => {
    viewers.delete(v);
    if (device) lastSeen.set(`${device.id} ${display}`, Date.now());
    notify();
    syncCaptures();
    void stopExtendIfUnused();
    if (!viewers.size) {
      stopCursor();
      // Release anything left pressed by a dropped connection.
      for (const b of BUTTONS) sendInput(`up ${b}`);
      for (const vk of [16, 17, 18, 91]) sendInput(`key ${vk} up${vk === 91 ? " ext" : ""}`);
    }
  });

  await Promise.all([loadScreens(), pickEncoder()]);
  if (ws.readyState !== ws.OPEN) return;
  void checkMacPermissions();
  // Tell the PC when a phone starts piloting it (once per device, not each time it comes back to the page).
  if (device && Date.now() - (lastSeen.get(`${device.id} ${display}`) ?? 0) > AWAY && ![...viewers].some((x) => x.device?.id === device.id && x.display === display)) {
    notifyNote(
      display
        ? { to: "pc", kind: "remote", device: device.name, title: `${device.name} affiche l'écran du PC`, body: "Affichage seul : cet appareil ne contrôle pas le PC.", link: "#/devices" }
        : { to: "pc", kind: "remote", device: device.name, title: `${device.name} pilote ce PC`, body: "Pour l'arrêter : Dualo › Appareils, ou Réglages › Pilotage.", link: "#/devices" },
    );
  }
  viewers.add(v);
  notify();
  startCursor();
  started = true;
  for (const m of early) handle(v, m);
  if (!early.some((m) => m.t === "hello")) handle(v, { t: "hello" });
});

export function handleRemoteUpgrade(req: IncomingMessage, sock: Duplex, head: Buffer): boolean {
  const url = new URL(req.url ?? "/", "http://dualo.local");
  if (url.pathname !== "/ws/remote") return false;
  // The PC itself has no reason to remote-control itself; only paired devices may.
  const device = isLocal(req) ? null : deviceOf(req, url);
  const allowed = features.remote && device !== null && loadConfig().remoteControl !== false;
  if (!allowed && !(isLocal(req) && process.env.DUALO_ALLOW_LOCAL_REMOTE === "1")) {
    sock.write("HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n");
    sock.destroy();
    return true;
  }
  wss.handleUpgrade(req, sock, head, (ws) => wss.emit("connection", ws, req, device));
  return true;
}

export function stopRemote(): void {
  for (const v of viewers) v.ws.close();
  viewers.clear();
  syncCaptures();
  stopCursor();
  input?.kill();
}

// Warm up (on Windows, PowerShell compiles input.ps1's C# on first start, ~2 s): the first
// remote session then shows the screen almost at once. Called when a phone arrives, not before.
export function warmRemote(): void {
  if (input || loadConfig().remoteControl === false || !features.remote) return;
  void loadScreens();
  void pickEncoder();
}
