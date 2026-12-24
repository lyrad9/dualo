import { spawn, type ChildProcess } from "node:child_process";
import { createSocket, type Socket } from "node:dgram";
import { createWriteStream, existsSync, mkdirSync, renameSync, type WriteStream } from "node:fs";
import { rm } from "node:fs/promises";
import type { IncomingMessage } from "node:http";
import { delimiter, dirname, join } from "node:path";
import { createInterface } from "node:readline";
import type { Duplex } from "node:stream";
import { WebSocketServer, type WebSocket } from "ws";
import { isAuthorized } from "./auth.ts";
import { CACHE_DIR, FOLDERS } from "./config.ts";
import { bundled, COMPONENTS_DIR, FFMPEG, features, IS_WIN, onPath } from "./platform.ts";
import { AGENT_DIR } from "./system.ts";
import { FlvWriter, nalUnits } from "./flv.ts";
import { notify } from "./notify.ts";

/**
 * The iPhone's screen on the PC, through AirPlay.
 * The receiver (UxPlay, GPL, a separate program) is told to forward the decrypted
 * H.264 video as RTP to 127.0.0.1:5600 (-vrtp). We re-assemble the RTP packets into H.264
 * access units and send them to viewers (/ws/airplay), exactly like the PC's own screen.
 */

const RTP_PORT = Number(process.env.DUALO_RTP_PORT) || 5600;
/**
 * The receiver: the official UxPlay (GPL, github.com/FDH2/UxPlay), built with MSYS2 and run as a
 * separate program. DUALO_UXPLAY points elsewhere if needed. Its folder (with GStreamer) goes on PATH.
 */
/**
 * Where UxPlay is: installed by the user's choice (components.ts), shipped with the installed app (<app>\\uxplay), next to the sources while
 * developing (desktop\\src-tauri\\uxplay), or an MSYS2 build. DUALO_UXPLAY overrides.
 */
const UXPLAY_PLACES = (IS_WIN ? [
  process.env.DUALO_UXPLAY,
  join(COMPONENTS_DIR, "uxplay", "bin", "uxplay.exe"),
  join(AGENT_DIR, "..", "uxplay", "bin", "uxplay.exe"),
  join(AGENT_DIR, "..", "desktop", "src-tauri", "uxplay", "bin", "uxplay.exe"),
  "D:\\msys64\\ucrt64\\bin\\uxplay.exe",
  "C:\\msys64\\ucrt64\\bin\\uxplay.exe",
] : [process.env.DUALO_UXPLAY, bundled(join("uxplay", "bin"), "uxplay")]).filter((x): x is string => !!x);
const findReceiver = () => UXPLAY_PLACES.find((p) => existsSync(p)) ?? onPath("uxplay") ?? UXPLAY_PLACES[0] ?? "uxplay";
export let RECEIVER = findReceiver();
/** Look again, after UxPlay was installed or removed; it may start at once. */
export function refreshReceiver(): void {
  RECEIVER = findReceiver();
  stopping = false;
  lastStart = 0;
}

/** GStreamer settings so a shipped UxPlay only uses its own plugins (none needed on the PC). */
function receiverEnv(): NodeJS.ProcessEnv {
  const bin = dirname(RECEIVER);
  const root = dirname(bin);
  const env: NodeJS.ProcessEnv = { ...process.env, PATH: `${bin}${delimiter}${process.env.PATH ?? ""}` };
  const plugins = join(root, "lib", "gstreamer-1.0");
  if (existsSync(plugins) && !/msys64/i.test(root)) {
    env.GST_PLUGIN_SYSTEM_PATH_1_0 = plugins;
    env.GST_PLUGIN_PATH_1_0 = plugins;
    env.GST_PLUGIN_SCANNER_1_0 = join(root, "libexec", "gstreamer-1.0", IS_WIN ? "gst-plugin-scanner.exe" : "gst-plugin-scanner");
    env.GST_REGISTRY_1_0 = join(CACHE_DIR, "gstreamer-registry.bin");
  }
  return env;
}
const RECEIVER_ARGS = [
  "-n", "Dualo", "-nh",
  // Less delay: don't hold the picture back to sync it with the sound, and tell the iPhone so.
  "-vsync", "no", "-al", "0.1",
  // Louder: allow the iPhone's volume to go up to +12 dB on the PC (default stops at 0 dB).
  "-db", "-24:12",
  // Don't cut the session after 15 s without news from the iPhone; a new iPhone replaces the old one.
  "-reset", "0", "-nohold",
  "-vrtp", `config-interval=1 ! udpsink host=127.0.0.1 port=${RTP_PORT}`,
];

/** The iPhone currently (or last) mirroring: name and model id (iPhone11,8 = iPhone XR). */
let client: { name: string; model: string } | null = null;

type Viewer = { ws: WebSocket; needKey: boolean };
const viewers = new Set<Viewer>();
let codecString = "avc1.640028";
let lastPacket = 0;
let lastKey: Buffer | null = null; // newest keyframe AU (with SPS/PPS): new viewers start from it
let width = 0;
let height = 0;

/**
 * An iPhone sends one complete picture when it starts (or is turned), then only what changes, and nothing at
 * all while its screen is still. So silence is not the end: UxPlay says when the mirroring starts and stops.
 */
let mirroring = false;
/** The iPhone stopped answering UxPlay (gone from the Wi-Fi, locked…). */
let lost = false;
let announced = false;
let lastAnnounce = 0;

/** Another phone's screen takes the same road (android.ts). While it is shown, AirPlay waits. */
let other: { name: string; model: string } | null = null;
/** Everything since the newest complete picture: who opens the page later then gets a clean picture. */
let sinceKey: { frame: Buffer; ms: number }[] = [];
let sinceKeySize = 0;
const KEEP = 16 * 1024 * 1024; // about 2 minutes of a moving iPhone screen

function forget(): void {
  lastKey = null;
  sinceKey = [];
  sinceKeySize = 0;
  au = [];
  auTs = -1;
  fu = null;
  for (const v of viewers) v.needKey = true;
}

export function startOther(device: { name: string; model: string }): void {
  other = device;
  forget();
}
/** One complete H.264 picture (Annex B) and its time in milliseconds. */
export function feedOther(data: Buffer, ms: number): void {
  if (!other) return;
  // Encoders separate the parts of a picture with 3 or 4 bytes; the rest of this file expects 4.
  au = nalUnits(data).flatMap((u) => [START, u]);
  emit(ms);
}
export function endOther(): void {
  other = null;
  forget();
}

/** The iPhone's screen is being received. */
function iphoneLive(): boolean {
  const silence = Date.now() - lastPacket;
  return lastKey !== null && (mirroring ? !(lost && silence > 4000) : silence < 3000);
}

/** The iPhone stopped mirroring: forget its picture, the pages go back to the instructions. */
function endMirroring(): void {
  if (!mirroring && !lastKey) return;
  mirroring = false;
  lost = false;
  announced = false;
  if (other) return;
  forget();
  for (const v of viewers) if (v.ws.readyState === v.ws.OPEN) v.ws.send(JSON.stringify({ t: "end" }));
}

function onReceiverLine(line: string): void {
  // "connection request from iPhone de Léa (iPhone11,8)": who is mirroring, for the phone frame.
  const m = /connection request from (.+?) \(((?:iPhone|iPad)[\d,]+)\)/.exec(line);
  if (m) client = { name: m[1], model: m[2] };
  else if (/raop_rtp_mirror starting mirroring/.test(line)) {
    mirroring = true;
    lost = false;
  } else if (/raop_rtp_mirror->running is no longer true/.test(line)) endMirroring();
  else if (/client may be offline/.test(line)) lost = true;
  else if (/Required gstreamer plugin|cannot open shared object file/i.test(line)) missing = true;
}

export function airplayStatus() {
  return {
    installed: features.airplay && existsSync(RECEIVER),
    running: receiverRunning,
    /** Linux: the system lacks a part of GStreamer. */
    missing,
    streaming: other ? lastKey !== null : iphoneLive(),
    width,
    height,
    recording: recording !== null,
    device: other ?? client,
    viewers: viewers.size,
  };
}

// ---------- receiver process ----------

let receiver: ChildProcess | null = null;
let receiverRunning = false;
let missing = false;
let stopping = false;
let lastStart = 0;

/** Start UxPlay (hidden) if it is installed and not running; restart it if it stops. */
export function ensureReceiver(): void {
  if (receiver || stopping || !features.airplay || !existsSync(RECEIVER)) return;
  // Don't hammer it if it keeps exiting (firewall, port taken…): at most once every 20 s.
  if (Date.now() - lastStart < 20_000) return;
  lastStart = Date.now();
  missing = false;
  const bin = dirname(RECEIVER);
  const logFile = join(CACHE_DIR, "uxplay.log");
  try {
    renameSync(logFile, join(CACHE_DIR, "uxplay-avant.log")); // the previous run stays readable after a crash
  } catch {
    /* first run */
  }
  const log = createWriteStream(logFile, { flags: "w" });
  log.on("error", () => {}); // disk full: no log, but Dualo goes on
  // A script stands in for UxPlay in the tests.
  const script = /\.mjs$/.test(RECEIVER);
  const child = spawn(script ? process.execPath : RECEIVER, script ? [RECEIVER, ...RECEIVER_ARGS] : RECEIVER_ARGS, {
    cwd: bin,
    windowsHide: true,
    stdio: ["ignore", "pipe", "pipe"],
    env: receiverEnv(),
  });
  child.stdout?.pipe(log);
  child.stderr?.pipe(log);
  if (child.stdout) createInterface({ input: child.stdout }).on("line", onReceiverLine);
  if (child.stderr) createInterface({ input: child.stderr }).on("line", onReceiverLine);
  receiver = child;
  receiverRunning = true;
  child.on("exit", (code) => {
    receiver = null;
    receiverRunning = false;
    endMirroring();
    console.warn(`[airplay] ${new Date().toLocaleString("fr-FR")} UxPlay s'est arrêté (code ${code})`);
    if (stopping) return;
    // It was working: back at once, the iPhone only has to choose Dualo again. Otherwise wait a little.
    const worked = Date.now() - lastStart > 30_000;
    if (worked) lastStart = 0;
    setTimeout(ensureReceiver, worked ? 1500 : 20_000).unref();
  });
  child.on("error", (e) => console.warn(`[airplay] ${e.message}`));
}

export function stopReceiver(): void {
  stopping = true;
  receiver?.kill();
}

/** Stop it and wait until its files are free (refreshReceiver allows it to start again). */
export async function pauseReceiver(): Promise<void> {
  const p = receiver;
  stopReceiver();
  if (p) await Promise.race([new Promise((r) => p.once("exit", r)), new Promise((r) => setTimeout(r, 3000))]);
}

// ---------- RTP (RFC 6184) → H.264 access units ----------

const START = Buffer.from([0, 0, 0, 1]);
let au: Buffer[] = [];
let auTs = -1;
let fu: Buffer[] | null = null;

function hex2(n: number) {
  return n.toString(16).padStart(2, "0");
}

/** Width/height from an SPS (enough of the H.264 spec for the usual iPhone profiles). */
function spsSize(sps: Buffer): [number, number] | null {
  try {
    // remove emulation prevention bytes
    const b: number[] = [];
    for (let i = 1; i < sps.length; i++) {
      if (i >= 3 && sps[i] === 3 && sps[i - 1] === 0 && sps[i - 2] === 0) continue;
      b.push(sps[i]);
    }
    let pos = 0;
    const bit = () => (b[pos >> 3] >> (7 - (pos++ & 7))) & 1;
    const bits = (n: number) => { let v = 0; for (let i = 0; i < n; i++) v = (v << 1) | bit(); return v; };
    const ue = () => { let z = 0; while (bit() === 0 && z < 32) z++; return (1 << z) - 1 + bits(z); };
    const se = () => { const k = ue(); return k & 1 ? (k + 1) / 2 : -k / 2; };
    const profile = bits(8);
    bits(16);
    ue();
    if ([100, 110, 122, 244, 44, 83, 86, 118, 128, 138, 139, 134, 135].includes(profile)) {
      const chroma = ue();
      if (chroma === 3) bit();
      ue(); ue(); bit();
      if (bit()) for (let i = 0; i < (chroma !== 3 ? 8 : 12); i++) if (bit()) { let last = 8, next = 8; for (let j = 0; j < (i < 6 ? 16 : 64); j++) { if (next) next = (last + se() + 256) % 256; last = next || last; } }
    }
    ue();
    const poc = ue();
    if (poc === 0) ue();
    else if (poc === 1) { bit(); se(); se(); const n = ue(); for (let i = 0; i < n; i++) se(); }
    ue(); bit();
    const wMbs = ue() + 1;
    const hMapUnits = ue() + 1;
    const frameMbsOnly = bit();
    if (!frameMbsOnly) bit();
    bit();
    let [cl, cr, ct, cb] = [0, 0, 0, 0];
    if (bit()) { cl = ue(); cr = ue(); ct = ue(); cb = ue(); }
    const w = wMbs * 16 - (cl + cr) * 2;
    const h = (2 - frameMbsOnly) * hMapUnits * 16 - (ct + cb) * 2 * (2 - frameMbsOnly);
    return [w, h];
  } catch {
    return null;
  }
}

function emit(ms = performance.now()) {
  if (!au.length) return;
  const data = Buffer.concat(au);
  au = [];
  let key = false;
  for (let i = data.indexOf(START); i !== -1 && i < data.length - 5; i = data.indexOf(START, i + 4)) {
    const type = data[i + 4] & 0x1f;
    if (type === 5) key = true;
    if (type === 7) {
      codecString = `avc1.${hex2(data[i + 5])}${hex2(data[i + 6])}${hex2(data[i + 7])}`;
      const end = data.indexOf(START, i + 4);
      const size = spsSize(data.subarray(i + 4, end === -1 ? data.length : end));
      if (size && (size[0] !== width || size[1] !== height)) {
        [width, height] = size;
        // Rotation of the iPhone: everybody restarts from this keyframe with the new size.
        for (const v of viewers) v.needKey = true;
      }
    }
  }
  if (key) lastKey = data;
  recTimed?.write(data, key, ms);
  const frame = Buffer.concat([Buffer.from([key ? 1 : 0]), data]);
  if (key) [sinceKey, sinceKeySize] = [[], 0];
  if (key || sinceKey.length) {
    sinceKey.push({ frame, ms });
    sinceKeySize += frame.length;
    if (sinceKeySize > KEEP) [sinceKey, sinceKeySize] = [[], 0]; // too long: only the complete picture is left
  }
  if (key && !other && !announced) {
    announced = true;
    if (Date.now() - lastAnnounce > 60_000) notify({ to: "pc", kind: "device", title: "Recopie de l'iPhone en cours", body: "L'écran de l'iPhone s'affiche dans Dualo › Écran de l'iPhone.", link: "#/iphone" });
    lastAnnounce = Date.now();
  }
  for (const v of viewers) {
    if (v.ws.readyState !== v.ws.OPEN) continue;
    if (other) {
      if (v.ws.bufferedAmount > 2_000_000 + KEEP) v.needKey = true;
    } else if (v.ws.bufferedAmount > 2 * KEEP) {
      // An iPhone will not send another complete picture: this page starts again from what we kept.
      v.ws.close(1013, "trop lent");
      continue;
    }
    if (v.needKey) {
      if (!key) continue;
      v.needKey = false;
      v.ws.send(JSON.stringify({ t: "config", codec: codecString, width, height, device: other ?? client }));
    }
    v.ws.send(frame, { binary: true });
  }
}

function onPacket(pkt: Buffer): void {
  if (other || pkt.length < 13 || pkt[0] >> 6 !== 2) return;
  lastPacket = Date.now();
  lost = false;
  const cc = pkt[0] & 0x0f;
  const ext = (pkt[0] >> 4) & 1;
  const marker = pkt[1] >> 7;
  const ts = pkt.readUInt32BE(4);
  let off = 12 + cc * 4;
  if (ext) off += 4 + pkt.readUInt16BE(off + 2) * 4;
  if (off >= pkt.length) return;
  if (auTs !== -1 && ts !== auTs) emit();
  auTs = ts;
  const p = pkt.subarray(off);
  const type = p[0] & 0x1f;
  if (type >= 1 && type <= 23) {
    au.push(START, p);
  } else if (type === 24) {
    // STAP-A: several NAL units, each prefixed by its size
    for (let i = 1; i + 2 <= p.length; ) {
      const n = p.readUInt16BE(i);
      i += 2;
      au.push(START, p.subarray(i, i + n));
      i += n;
    }
  } else if (type === 28 && p.length > 2) {
    // FU-A: one NAL unit split over several packets
    const start = p[1] >> 7;
    const end = (p[1] >> 6) & 1;
    if (start) fu = [Buffer.from([(p[0] & 0xe0) | (p[1] & 0x1f)])];
    if (fu) fu.push(p.subarray(2));
    if (end && fu) {
      au.push(START, Buffer.concat(fu));
      fu = null;
    }
  }
  if (marker) {
    emit();
    auTs = -1;
  }
}

/** The previous Dualo may still hold the port for a moment (update, restart): try until it is free. */
function openPort(): void {
  const udp: Socket = createSocket("udp4");
  udp.on("message", onPacket);
  udp.on("error", (e) => {
    console.warn(`[airplay] port ${RTP_PORT} : ${e.message}`);
    udp.close();
    setTimeout(openPort, 2000).unref();
  });
  udp.bind(RTP_PORT, "127.0.0.1", () => {
    try {
      udp.setRecvBufferSize(4 * 1024 * 1024); // a complete picture comes in one burst: lose nothing of it
    } catch {
      /* the system's own size */
    }
  });
}
openPort();

// ---------- recording ----------

let recording: WriteStream | null = null;
let recordingFile = "";
let recName = "iPhone";
/** Phones only send a picture when something moves: recordings keep the time of each one. */
let recTimed: FlvWriter | null = null;
/** iPhone: time of the first picture written (it can be long before the button was pressed), and of the button. */
let recFrom: { first: number; at: number } | null = null;

export function startRecording(): string {
  if (recording) return recordingFile;
  const dir = join(CACHE_DIR, "airplay");
  mkdirSync(dir, { recursive: true });
  recordingFile = join(dir, `rec-${Date.now()}.flv`);
  recording = createWriteStream(recordingFile);
  recording.on("error", (e) => console.warn(`[airplay] enregistrement : ${e.message}`)); // disk full
  recTimed = new FlvWriter(recording, spsSize);
  recName = other ? other.name : "iPhone";
  // From the last complete picture, or the first seconds would be missing.
  const now = performance.now();
  if (!sinceKey.length && lastKey) recTimed.write(lastKey, true, now);
  for (const { frame, ms } of sinceKey) recTimed.write(frame.subarray(1), frame[0] === 1, ms);
  recFrom = other ? null : { first: sinceKey[0]?.ms ?? now, at: now };
  return recordingFile;
}

/** The phone was turned while filming: a video has one size, so every picture is fitted into the first one. */
const fitted = ([w, h]: [number, number]) => `scale=${w}:${h}:force_original_aspect_ratio=decrease,pad=${w}:${h}:-1:-1,setsar=1`;
const encoded = (filter: string) => [
  "-vf", filter,
  "-fps_mode", "vfr", "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-pix_fmt", "yuv420p",
];

/** Stop and turn the recording into an MP4 in Videos\Dualo. */
export async function stopRecording(): Promise<string | null> {
  if (!recording) return null;
  const raw = recordingFile;
  const timed = recTimed;
  recTimed = null;
  const file = recording;
  const stoppedAt = performance.now();
  await new Promise<void>((r) => (file.destroyed ? r() : file.end(() => r())));
  recording = null;
  let how = timed?.turned ? encoded(fitted(timed.turned)) : ["-c", "copy"];
  if (recFrom) {
    // Only what was on screen between the two presses of the button, still moments included.
    const s = (ms: number) => (Math.max(0, ms) / 1000).toFixed(3);
    const cut = `tpad=stop_mode=clone:stop=-1,trim=start=${s(recFrom.at - recFrom.first)}:end=${s(stoppedAt - recFrom.first)},setpts=PTS-STARTPTS`;
    how = encoded([timed?.turned ? fitted(timed.turned) : "", "fps=30", cut].filter(Boolean).join(","));
  }
  const outDir = join(FOLDERS.videos, "Dualo");
  mkdirSync(outDir, { recursive: true });
  const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-");
  const out = join(outDir, `${recName.replace(/[<>:"/\\|?*\u0000-\u001f]/g, "").trim() || "Android"} ${stamp}.mp4`);
  await new Promise<void>((done) => {
    const p = spawn(FFMPEG, ["-hide_banner", "-loglevel", "error", "-y", "-i", raw, ...how, out], { windowsHide: true });
    p.on("exit", () => done());
    p.on("error", () => done());
  });
  await rm(raw, { force: true });
  return existsSync(out) ? out : null;
}

// ---------- viewers ----------

const wss = new WebSocketServer({ noServer: true, maxPayload: 64 * 1024, perMessageDeflate: false });
wss.on("connection", (ws: WebSocket) => {
  const v: Viewer = { ws, needKey: true };
  viewers.add(v);
  ensureReceiver();
  // Start right away from the last complete picture and all that changed since, even if the screen is still.
  if (lastKey && (other || iphoneLive())) {
    v.needKey = false;
    ws.send(JSON.stringify({ t: "config", codec: codecString, width, height, device: other ?? client }));
    if (sinceKey.length) for (const { frame } of sinceKey) ws.send(frame, { binary: true });
    else ws.send(Buffer.concat([Buffer.from([1]), lastKey]), { binary: true });
  }
  ws.on("close", () => viewers.delete(v));
});

export function handleAirplayUpgrade(req: IncomingMessage, sock: Duplex, head: Buffer): boolean {
  const url = new URL(req.url ?? "/", "http://dualo.local");
  if (url.pathname !== "/ws/airplay") return false;
  if (!isAuthorized(req, url)) {
    sock.write("HTTP/1.1 401 Unauthorized\r\nConnection: close\r\n\r\n");
    sock.destroy();
    return true;
  }
  wss.handleUpgrade(req, sock, head, (ws) => wss.emit("connection", ws, req));
  return true;
}

// Always on while Dualo runs, so the iPhone sees "Dualo" in Screen Mirroring.
setTimeout(ensureReceiver, 3000).unref();
