import { spawn, type ChildProcess } from "node:child_process";
import { createSocket } from "node:dgram";
import { createWriteStream, existsSync, mkdirSync, type WriteStream } from "node:fs";
import { rm } from "node:fs/promises";
import type { IncomingMessage } from "node:http";
import { dirname, join } from "node:path";
import type { Duplex } from "node:stream";
import { WebSocketServer, type WebSocket } from "ws";
import { isAuthorized } from "./auth.ts";
import { CACHE_DIR, FOLDERS } from "./config.ts";
import { COMPONENTS_DIR, FFMPEG, features, onPath } from "./platform.ts";
import { AGENT_DIR } from "./system.ts";
import { FlvWriter, nalUnits } from "./flv.ts";
import { notify } from "./notify.ts";

/**
 * The iPhone's screen on the PC, through AirPlay.
 * The receiver (UxPlay, GPL, a separate program) is told to forward the decrypted
 * H.264 video as RTP to 127.0.0.1:5600 (-vrtp). We re-assemble the RTP packets into H.264
 * access units and send them to viewers (/ws/airplay), exactly like the PC's own screen.
 */

const RTP_PORT = 5600;
/**
 * The receiver: the official UxPlay (GPL, github.com/FDH2/UxPlay), built with MSYS2 and run as a
 * separate program. DUALO_UXPLAY points elsewhere if needed. Its folder (with GStreamer) goes on PATH.
 */
/**
 * Where UxPlay is: installed by the user's choice (components.ts), shipped with the installed app (<app>\\uxplay), next to the sources while
 * developing (desktop\\src-tauri\\uxplay), or an MSYS2 build. DUALO_UXPLAY overrides.
 */
const UXPLAY_PLACES = [
  process.env.DUALO_UXPLAY,
  join(COMPONENTS_DIR, "uxplay", "bin", "uxplay.exe"),
  join(AGENT_DIR, "..", "uxplay", "bin", "uxplay.exe"),
  join(AGENT_DIR, "..", "desktop", "src-tauri", "uxplay", "bin", "uxplay.exe"),
  "D:\\msys64\\ucrt64\\bin\\uxplay.exe",
  "C:\\msys64\\ucrt64\\bin\\uxplay.exe",
].filter((x): x is string => !!x);
const findReceiver = () => UXPLAY_PLACES.find((p) => existsSync(p)) ?? onPath("uxplay") ?? UXPLAY_PLACES[0];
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
  const env: NodeJS.ProcessEnv = { ...process.env, PATH: `${bin};${process.env.PATH ?? ""}` };
  const plugins = join(root, "lib", "gstreamer-1.0");
  if (existsSync(plugins) && !/msys64/i.test(root)) {
    env.GST_PLUGIN_SYSTEM_PATH_1_0 = plugins;
    env.GST_PLUGIN_PATH_1_0 = plugins;
    env.GST_PLUGIN_SCANNER_1_0 = join(root, "libexec", "gstreamer-1.0", "gst-plugin-scanner.exe");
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

/** Another phone's screen takes the same road (android.ts). While it is shown, AirPlay waits. */
let other: { name: string; model: string } | null = null;
/** Everything since the newest keyframe: who opens the page then gets a clean picture at once. */
let sinceKey: { frame: Buffer; ms: number }[] = [];
let sinceKeySize = 0;

export function startOther(device: { name: string; model: string }): void {
  other = device;
  lastKey = null;
  sinceKey = [];
  au = [];
  for (const v of viewers) v.needKey = true;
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
  lastKey = null;
  sinceKey = [];
  for (const v of viewers) v.needKey = true;
}

export function airplayStatus() {
  return {
    installed: features.airplay && existsSync(RECEIVER),
    running: receiverRunning,
    streaming: other ? lastKey !== null : Date.now() - lastPacket < 3000,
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
let stopping = false;
let lastStart = 0;

/** Start UxPlay (hidden) if it is installed and not running; restart it if it stops. */
export function ensureReceiver(): void {
  if (receiver || stopping || !features.airplay || !existsSync(RECEIVER)) return;
  // Don't hammer it if it keeps exiting (firewall, port taken…): at most once every 20 s.
  if (Date.now() - lastStart < 20_000) return;
  lastStart = Date.now();
  const bin = dirname(RECEIVER);
  const log = createWriteStream(join(CACHE_DIR, "uxplay.log"), { flags: "w" });
  const child = spawn(RECEIVER, RECEIVER_ARGS, {
    cwd: bin,
    windowsHide: true,
    stdio: ["ignore", "pipe", "pipe"],
    env: receiverEnv(),
  });
  child.stdout?.pipe(log);
  child.stderr?.pipe(log);
  // "connection request from iPhone de Léa (iPhone11,8)": who is mirroring, for the phone frame.
  child.stdout?.on("data", (d: Buffer) => {
    const m = /connection request from (.+?) \(((?:iPhone|iPad)[\d,]+)\)/.exec(d.toString());
    if (m) client = { name: m[1], model: m[2] };
  });
  receiver = child;
  receiverRunning = true;
  child.on("exit", (code) => {
    receiver = null;
    receiverRunning = false;
    console.warn(`[airplay] UxPlay s'est arrêté (code ${code})`);
    if (!stopping) setTimeout(ensureReceiver, 20_000).unref();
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
let wasStreaming = false;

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
  if (recording) {
    if (recTimed) recTimed.write(data, key, ms);
    else recording.write(data);
    recFrames++;
  }
  const frame = Buffer.concat([Buffer.from([key ? 1 : 0]), data]);
  if (other) {
    if (key) [sinceKey, sinceKeySize] = [[], 0];
    sinceKey.push({ frame, ms });
    sinceKeySize += frame.length;
  }
  for (const v of viewers) {
    if (v.ws.readyState !== v.ws.OPEN) continue;
    if (v.ws.bufferedAmount > 2_000_000) v.needKey = true;
    if (v.needKey) {
      if (!key) continue;
      v.needKey = false;
      v.ws.send(JSON.stringify({ t: "config", codec: codecString, width, height, device: other ?? client }));
    }
    v.ws.send(frame, { binary: true });
  }
}

const udp = createSocket("udp4");
udp.on("message", (pkt) => {
  if (other || pkt.length < 13 || pkt[0] >> 6 !== 2) return;
  if (!wasStreaming || Date.now() - lastPacket > 5000) {
    wasStreaming = true;
    notify({ to: "pc", kind: "device", title: "Recopie de l'iPhone en cours", body: "L'écran de l'iPhone s'affiche dans Dualo › Écran de l'iPhone.", link: "#/iphone" });
  }
  lastPacket = Date.now();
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
});
udp.on("error", (e) => console.warn(`[airplay] port ${RTP_PORT} : ${e.message}`));
udp.bind(RTP_PORT, "127.0.0.1");

// ---------- recording ----------

let recording: WriteStream | null = null;
let recordingFile = "";
let recName = "iPhone";
let recFrames = 0;
let recStart = 0;
/** Android only sends a picture when something moves: its recordings keep the time of each one. */
let recTimed: FlvWriter | null = null;

export function startRecording(): string {
  if (recording) return recordingFile;
  const dir = join(CACHE_DIR, "airplay");
  mkdirSync(dir, { recursive: true });
  recordingFile = join(dir, `rec-${Date.now()}.${other ? "flv" : "h264"}`);
  recording = createWriteStream(recordingFile);
  recTimed = other ? new FlvWriter(recording, spsSize) : null;
  recName = other ? other.name : "iPhone";
  recFrames = 0;
  recStart = Date.now();
  // From the last complete picture, or the first seconds would be missing.
  if (recTimed) for (const { frame, ms } of sinceKey) recTimed.write(frame.subarray(1), frame[0] === 1, ms);
  else if (lastKey) {
    recording.write(lastKey); // start on a keyframe
    recFrames++;
  }
  return recordingFile;
}

/** The phone was turned while filming: a video has one size, so every picture is fitted into the first one. */
const upright = ([w, h]: [number, number]) => [
  "-vf", `scale=${w}:${h}:force_original_aspect_ratio=decrease,pad=${w}:${h}:-1:-1,setsar=1`,
  "-fps_mode", "vfr", "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-pix_fmt", "yuv420p",
];

/** Stop and turn the raw H.264 into an MP4 in Videos\Dualo. */
export async function stopRecording(): Promise<string | null> {
  if (!recording) return null;
  const raw = recordingFile;
  // Raw H.264 has no timestamps: use the frame rate actually received (iPhones send 30 to 60 i/s).
  const rate = Math.min(60, Math.max(1, recFrames / Math.max(0.5, (Date.now() - recStart) / 1000)));
  await new Promise<void>((r) => recording!.end(() => r()));
  recording = null;
  const timed = recTimed;
  recTimed = null;
  const outDir = join(FOLDERS.videos, "Dualo");
  mkdirSync(outDir, { recursive: true });
  const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-");
  const out = join(outDir, `${recName.replace(/[<>:"/\\|?*\u0000-\u001f]/g, "").trim() || "Android"} ${stamp}.mp4`);
  await new Promise<void>((done) => {
    const p = spawn(FFMPEG, ["-hide_banner", "-loglevel", "error", "-y", ...(timed ? [] : ["-r", rate.toFixed(3)]), "-i", raw, ...(timed?.turned ? upright(timed.turned) : ["-c", "copy"]), out], { windowsHide: true });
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
  // Start right away from the last keyframe if we have one.
  if (other && sinceKey.length && sinceKeySize < 1_500_000) {
    v.needKey = false;
    ws.send(JSON.stringify({ t: "config", codec: codecString, width, height, device: other ?? client }));
    for (const { frame } of sinceKey) ws.send(frame, { binary: true });
  } else if (!other && lastKey && Date.now() - lastPacket < 3000) {
    v.needKey = false;
    ws.send(JSON.stringify({ t: "config", codec: codecString, width, height, device: other ?? client }));
    ws.send(Buffer.concat([Buffer.from([1]), lastKey]), { binary: true });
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
