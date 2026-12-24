import { spawn, type ChildProcess } from "node:child_process";
import { randomInt } from "node:crypto";
import { existsSync } from "node:fs";
import { connect, type Socket } from "node:net";
import { join } from "node:path";
import { endOther, feedOther, startOther } from "./airplay.ts";
import { AGENT_DIR, COMPONENTS_DIR, IS_WIN, onPath } from "./platform.ts";

/**
 * An Android phone's screen on the PC. Android has no AirPlay: the picture comes from scrcpy's
 * server (Apache-2.0), a small program that adb copies to the phone and runs there for as long as
 * the screen is shown. It films the screen in H.264 and sends it through adb, by USB or by Wi-Fi.
 * The phone must have "debugging" switched on and accept this PC, once.
 * The pictures then follow the same road as the iPhone's (airplay.ts: viewers, capture, recording).
 */

/** The server refuses to start for another version: keep in step with scripts/prepare.mjs. */
const VERSION = "5.2";
const ON_PHONE = "/data/local/tmp/dualo-screen.jar";

type Tools = { adb: string; server: string; own: boolean };
let tools: Tools | null = null;
function findTools(): Tools | null {
  const dirs = [process.env.DUALO_SCRCPY, join(COMPONENTS_DIR, "scrcpy"), join(AGENT_DIR, "..", "scrcpy"), join(AGENT_DIR, "..", "desktop", "src-tauri", "scrcpy")].filter((x): x is string => !!x);
  const dir = dirs.find((d) => existsSync(join(d, "scrcpy-server")));
  if (!dir) return null;
  // Two different versions of adb keep stopping each other: a developer's own one comes first.
  const theirs = process.env.DUALO_SCRCPY ? null : onPath("adb");
  const adb = process.env.DUALO_ADB ?? theirs ?? join(dir, IS_WIN ? "adb.exe" : "adb");
  return existsSync(adb) ? { adb, server: join(dir, "scrcpy-server"), own: !theirs } : null;
}
tools = findTools();
/** Look again, after the component was installed or removed. */
export function refreshAndroid(): void {
  tools = findTools();
}
export const adbProgram = () => (tools?.own ? tools.adb : null);

function launch(args: string[]): ChildProcess {
  const { adb } = tools!;
  // A .mjs stands for adb in the tests.
  return adb.endsWith(".mjs") ? spawn(process.execPath, [adb, ...args], { windowsHide: true }) : spawn(adb, args, { windowsHide: true });
}

function adb(args: string[], timeout = 15_000): Promise<{ ok: boolean; out: string }> {
  return new Promise((done) => {
    const p = launch(args);
    let out = "";
    const end = (ok: boolean) => (clearTimeout(timer), done({ ok, out: out.trim() }));
    const timer = setTimeout(() => (p.kill(), end(false)), timeout);
    p.stdout?.on("data", (d) => (out += d));
    p.stderr?.on("data", (d) => (out += d));
    p.on("error", () => end(false));
    // "exit", not "close": the adb service started by the first command keeps the pipes open.
    p.on("exit", (code) => setTimeout(() => end(code === 0), 50));
  });
}

// ---------- phones that adb sees ----------

export type AndroidPhone = { serial: string; name: string; state: "ready" | "unauthorized" | "offline"; wifi: boolean };
let phones: AndroidPhone[] = [];
let looking: Promise<void> | null = null;
let lookedAt = 0;

export function parseDevices(out: string): AndroidPhone[] {
  const found: AndroidPhone[] = [];
  for (const line of out.split(/\r?\n/)) {
    const m = /^(\S+)\s+(device|unauthorized|offline|authorizing|connecting|no permissions)\b(.*)$/.exec(line);
    if (!m || m[1].startsWith("emulator-")) continue;
    const name = /\bmodel:(\S+)/.exec(m[3])?.[1].replace(/_/g, " ") ?? "Téléphone Android";
    found.push({ serial: m[1], name, state: m[2] === "device" ? "ready" : m[2] === "unauthorized" ? "unauthorized" : "offline", wifi: /:\d+$|_adb-tls-connect/.test(m[1]) });
  }
  return found;
}

/** Only while the page asks: adb is not kept busy for nothing. */
function look(): Promise<void> {
  if (looking) return looking;
  if (!tools || Date.now() - lookedAt < 1500) return Promise.resolve();
  looking = adb(["devices", "-l"], 20_000)
    .then((r) => {
      if (r.ok) phones = parseDevices(r.out);
    })
    .finally(() => {
      lookedAt = Date.now();
      looking = null;
    });
  return looking;
}

// ---------- Wi-Fi, without a cable (Android 11 and later) ----------

type Pairing = { state: "idle" | "waiting" | "pairing" | "done" | "error"; qr: string; error: string };
let pairing: Pairing = { state: "idle", qr: "", error: "" };
let pairRun = 0;

const letters = (n: number) => Array.from({ length: n }, () => "abcdefghijkmnpqrstuvwxyz23456789"[randomInt(32)]).join("");

/** The line of "adb mdns services" about one service: its address. */
export function findService(out: string, type: string, name?: string): string | null {
  for (const line of out.split(/\r?\n/)) {
    const [n, t, address] = line.trim().split(/\s+/);
    if (t?.startsWith(type) && (!name || n === name) && address) return address;
  }
  return null;
}

/**
 * The phone scans a code (Wireless debugging › Pair device with QR code), then announces itself
 * on the Wi-Fi under the name written in the code: adb can pair with it, using the password.
 */
export function startPairing(): string {
  if (!tools) return "";
  const run = ++pairRun;
  const name = `dualo-${letters(8)}`;
  const password = letters(12);
  pairing = { state: "waiting", qr: `WIFI:T:ADB;S:${name};P:${password};;`, error: "" };
  void (async () => {
    const until = Date.now() + 180_000;
    while (run === pairRun && Date.now() < until) {
      const address = findService((await adb(["mdns", "services"])).out, "_adb-tls-pairing", name);
      if (run !== pairRun) return;
      if (address) {
        pairing = { ...pairing, state: "pairing" };
        const r = await adb(["pair", address, password], 30_000);
        if (run !== pairRun) return;
        if (!/Successfully paired/i.test(r.out)) {
          pairing = { state: "error", qr: "", error: "Le téléphone n'a pas accepté. Réessaie avec un nouveau code." };
          return;
        }
        pairing = { state: "done", qr: "", error: "" };
        await joinWifi(address.replace(/:\d+$/, ""));
        return;
      }
      await new Promise((r) => setTimeout(r, 1000));
    }
    if (run === pairRun) pairing = { state: "error", qr: "", error: "Le téléphone n'a pas répondu. Vérifie qu'il est sur le même Wi-Fi que ce PC." };
  })();
  return pairing.qr;
}

export function stopPairing(): void {
  pairRun++;
  pairing = { state: "idle", qr: "", error: "" };
}

/** adb usually joins a paired phone by itself; help it when it does not. */
async function joinWifi(ip: string): Promise<void> {
  for (let i = 0; i < 8; i++) {
    lookedAt = 0;
    await look();
    if (phones.some((p) => p.wifi && p.state === "ready")) return;
    const services = (await adb(["mdns", "services"])).out.split(/\r?\n/).filter((l) => l.includes(`${ip}:`)).join("\n");
    const address = findService(services, "_adb-tls-connect");
    if (address) await adb(["connect", address]);
    await new Promise((r) => setTimeout(r, 1000));
  }
}

// ---------- the stream ----------

type Packet = { config: boolean; key: boolean; pts: number; data: Buffer };

/**
 * What the server sends on its video socket: one byte, the phone's name (64 bytes), the codec
 * (4 bytes), then packets with a 12-byte header. The first bit of the header marks the packets
 * that only announce a new picture size (rotation).
 */
export class ScreenParser {
  #buf: Buffer = Buffer.alloc(0);
  #hello = false;
  #onHello: (name: string) => void;
  #onPacket: (p: Packet) => void;

  constructor(onHello: (name: string) => void, onPacket: (p: Packet) => void) {
    this.#onHello = onHello;
    this.#onPacket = onPacket;
  }

  push(chunk: Buffer): void {
    this.#buf = this.#buf.length ? Buffer.concat([this.#buf, chunk]) : chunk;
    let at = 0;
    const b = this.#buf;
    if (!this.#hello) {
      if (b.length < 69) return;
      const codec = b.toString("latin1", 65, 69);
      if (codec !== "h264") throw new Error(`format vidéo inattendu (${JSON.stringify(codec)})`);
      this.#hello = true;
      const name = b.subarray(1, 65);
      const end = name.indexOf(0);
      this.#onHello(name.toString("utf8", 0, end === -1 ? 64 : end));
      at = 69;
    }
    while (b.length - at >= 12) {
      if (b[at] & 0x80) {
        at += 12;
        continue;
      }
      const size = b.readUInt32BE(at + 8);
      if (size > 32 * 1024 * 1024) throw new Error("paquet vidéo illisible");
      if (b.length - at - 12 < size) break;
      const high = b.readUInt32BE(at) & 0x1fffffff;
      this.#onPacket({ config: !!(b[at] & 0x40), key: !!(b[at] & 0x20), pts: high * 2 ** 32 + b.readUInt32BE(at + 4), data: b.subarray(at + 12, at + 12 + size) });
      at += 12 + size;
    }
    this.#buf = b.subarray(at);
  }
}

type Session = { serial: string; name: string; server: ChildProcess | null; socket: Socket | null; port: string; live: boolean; stopped: boolean };
let session: Session | null = null;
let problem = "";

export function androidStatus() {
  if (tools) void look();
  return {
    installed: !!tools,
    phones,
    showing: session ? { serial: session.serial, name: session.name, live: session.live } : null,
    error: problem,
    pairing: { state: pairing.state, error: pairing.error },
  };
}

export async function startAndroid(serial?: string): Promise<void> {
  if (!tools) throw new Error("La recopie Android n'est pas installée : ajoute-la dans Réglages › Composants.");
  lookedAt = 0;
  await look();
  const ready = phones.filter((p) => p.state === "ready");
  // The cable is steadier than Wi-Fi when the phone has both.
  const phone = serial ? ready.find((p) => p.serial === serial) : (ready.find((p) => !p.wifi) ?? ready[0]);
  if (!phone) throw new Error(phones.some((p) => p.state === "unauthorized") ? "Regarde ton téléphone : il te demande d'autoriser ce PC." : "Aucun téléphone Android n'est relié.");
  if (session?.serial === phone.serial) return;
  stopAndroid();
  problem = "";
  const s: Session = (session = { serial: phone.serial, name: phone.name, server: null, socket: null, port: "", live: false, stopped: false });
  open(s).catch((e: Error) => close(s, e.message));
}

export function stopAndroid(): void {
  problem = "";
  if (session) close(session, "");
}

function close(s: Session, why: string): void {
  if (s.stopped) return;
  s.stopped = true;
  if (why) {
    problem = why;
    console.warn(`[android] ${why}`);
  }
  s.socket?.destroy();
  s.server?.kill();
  if (s.port && tools) void adb(["-s", s.serial, "forward", "--remove", `tcp:${s.port}`]);
  if (session === s) {
    session = null;
    endOther();
  }
}

async function open(s: Session): Promise<void> {
  const on = (args: string[], timeout?: number) => adb(["-s", s.serial, ...args], timeout);
  const lost = "Le téléphone ne répond plus. Vérifie le câble ou le Wi-Fi, puis réessaie.";
  if (!(await on(["push", tools!.server, ON_PHONE], 60_000)).ok) throw new Error(lost);
  if (s.stopped) return;
  const id = randomInt(1, 0x7fffffff).toString(16).padStart(8, "0");
  const f = await on(["forward", "tcp:0", `localabstract:scrcpy_${id}`]);
  s.port = /^\d+$/m.exec(f.out)?.[0] ?? "";
  if (!s.port) throw new Error(lost);
  if (s.stopped) return void on(["forward", "--remove", `tcp:${s.port}`]);

  let said = "";
  s.server = launch([
    "-s", s.serial, "shell", `CLASSPATH=${ON_PHONE}`, "app_process", "/", "com.genymobile.scrcpy.Server", VERSION,
    `scid=${id}`, "log_level=info", "tunnel_forward=true", "audio=false", "control=false",
    // Enough for a full screen, and light on the Wi-Fi. A complete picture every 2 s: someone who
    // opens the page, or a lost picture, recovers quickly.
    "max_size=1920", "max_fps=60", "video_bit_rate=8000000", "video_codec_options=i-frame-interval=2",
  ]);
  const hear = (d: Buffer) => (said = (said + d).slice(-2000));
  s.server.stdout?.on("data", hear);
  s.server.stderr?.on("data", hear);
  s.server.on("error", () => close(s, lost));
  s.server.on("exit", () => {
    if (s.stopped) return;
    if (said) console.warn(`[android] ${said.trim()}`);
    close(s, s.live ? "La recopie s'est arrêtée : le téléphone n'est plus relié." : "Ce téléphone n'a pas pu envoyer son écran.");
  });

  // adb accepts the connection before the server listens on the phone: only the first byte proves it.
  for (let i = 0; i < 100 && !s.stopped; i++) {
    const socket = await firstByte(Number(s.port));
    if (socket) return void read(s, socket);
    await new Promise((r) => setTimeout(r, 100));
  }
  if (!s.stopped) throw new Error("Ce téléphone n'a pas pu envoyer son écran.");
}

function firstByte(port: number): Promise<Socket | null> {
  return new Promise((done) => {
    const c = connect(port, "127.0.0.1");
    const no = () => (c.destroy(), done(null));
    c.setNoDelay(true);
    c.setTimeout(5000, no);
    c.once("error", no);
    c.once("close", no);
    c.once("readable", () => {
      if (!c.readableLength) return;
      c.setTimeout(0);
      c.removeAllListeners();
      done(c);
    });
  });
}

function read(s: Session, socket: Socket): void {
  if (s.stopped) return void socket.destroy();
  s.socket = socket;
  let config: Buffer | null = null;
  const parser = new ScreenParser(
    (name) => {
      s.name = name || s.name;
      s.live = true;
      startOther({ name: s.name, model: "android" });
    },
    (p) => {
      // SPS and PPS come alone: they go in front of the next complete picture.
      if (p.config) {
        config = Buffer.from(p.data);
        return;
      }
      feedOther(p.key && config ? Buffer.concat([config, p.data]) : Buffer.from(p.data), p.pts / 1000);
    },
  );
  socket.on("data", (d: Buffer) => {
    try {
      parser.push(d);
    } catch (e) {
      close(s, (e as Error).message);
    }
  });
  socket.on("error", () => {});
  socket.on("close", () => close(s, "La recopie s'est arrêtée : le téléphone n'est plus relié."));
}

// adb stays in memory once used: send it away when nobody has looked at an Android phone for a while.
setInterval(() => {
  if (!tools?.own || !lookedAt || session || looking || pairing.state === "waiting" || pairing.state === "pairing" || Date.now() - lookedAt < 3 * 60_000) return;
  lookedAt = 0;
  phones = [];
  void adb(["kill-server"], 5000);
}, 30_000).unref();

/** Before its files are replaced or removed, and when Dualo stops. The developer's own adb stays. */
export async function shutAndroid(): Promise<void> {
  stopPairing();
  stopAndroid();
  if (tools?.own && lookedAt) await adb(["kill-server"], 5000);
}
