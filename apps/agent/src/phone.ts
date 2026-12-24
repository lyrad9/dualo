import { randomUUID } from "node:crypto";
import { createWriteStream, existsSync, mkdirSync } from "node:fs";
import { rename, rm, stat, writeFile } from "node:fs/promises";
import type { IncomingMessage, ServerResponse } from "node:http";
import { join } from "node:path";
import type { Duplex } from "node:stream";
import { WebSocketServer, type WebSocket } from "ws";
import { AsyncLocalStorage } from "node:async_hooks";
import { deviceOf } from "./auth.ts";
import { CACHE_DIR, type Device } from "./config.ts";
import { listDevices, onDevicesChange, onlineCheck, onRevoke, updateDeviceInfo } from "./devices.ts";
import { notify as noteOut, onNote } from "./notify.ts";
import { HttpError } from "./http.ts";
import { mimeOf } from "./files.ts";

/**
 * Each iPhone app keeps one WebSocket open to the agent while it is on screen.
 * The PC interface asks the agent; the agent asks the phone (JSON requests,
 * binary replies for file bytes) and streams the answer back over HTTP.
 *
 * Binary frame from the phone: [uint32 request id, big endian][payload]
 */

export type Battery = { level: number; charging: boolean; lowPower: boolean; at: number };
export type PhoneInfo = { deviceId: string; name: string; model: string; app: string; connectedAt: number; battery?: Battery };
type Pending = { resolve: (v: unknown) => void; reject: (e: Error) => void; timer: NodeJS.Timeout };
type Conn = { ws: WebSocket; info: PhoneInfo; pending: Map<number, Pending> };

/** Several phones can be open at once: one connection per paired device. */
const conns = new Map<string, Conn>();
let nextId = 1;
const listeners = new Set<() => void>();

/** Which phone the current HTTP request is about (?device=…); defaults to the latest one. */
const target = new AsyncLocalStorage<string | null>();
export function withPhone<T>(deviceId: string | null, fn: () => T): T {
  return target.run(deviceId, fn);
}

const PHONE_CACHE = join(CACHE_DIR, "phone");
const OUTBOX = join(CACHE_DIR, "outbox");
mkdirSync(PHONE_CACHE, { recursive: true });
mkdirSync(OUTBOX, { recursive: true });

function connected(): PhoneInfo[] {
  return [...conns.values()].map((c) => c.info).sort((a, b) => b.connectedAt - a.connectedAt);
}

export function phoneStatus() {
  const list = connected();
  // First fields kept for the older interface: the most recently connected phone.
  return { connected: list.length > 0, ...(list[0] ?? {}), phones: list };
}
/** Send a message to every connected phone (except `skip`). */
export function broadcast(msg: unknown, skip?: string): void {
  const data = JSON.stringify(msg);
  for (const [id, c] of conns) if (id !== skip && c.ws.readyState === c.ws.OPEN) c.ws.send(data);
}
/** Send a message to one phone. False when it is not connected. */
export function sendToPhone(deviceId: string, msg: unknown): boolean {
  const c = conns.get(deviceId);
  if (!c || c.ws.readyState !== c.ws.OPEN) return false;
  c.ws.send(JSON.stringify(msg));
  return true;
}
type PhoneMsg = { type: string; [k: string]: unknown };
const msgListeners: ((msg: PhoneMsg, deviceId: string) => void)[] = [];
/** Messages a phone sends on its own (clipboard, backup settings…). */
export function onPhoneMessage(fn: (msg: PhoneMsg, deviceId: string) => void): void {
  msgListeners.push(fn);
}
/** A phone sent its clipboard. */
export function onPhoneClip(fn: (text: string, deviceId: string) => void): void {
  onPhoneMessage((m, id) => {
    if (m.type === "clip") fn(String(m.text ?? ""), id);
  });
}
const goneListeners: ((deviceId: string) => void)[] = [];
export function onPhoneGone(fn: (deviceId: string) => void): void {
  goneListeners.push(fn);
}

export function isPhoneOnline(deviceId: string): boolean {
  return conns.has(deviceId);
}
onlineCheck(isPhoneOnline);
export function onPhoneChange(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
const notify = () => listeners.forEach((fn) => fn());

function pick(): Conn {
  const wanted = target.getStore();
  if (wanted) {
    const c = conns.get(wanted);
    if (!c) throw new HttpError(503, "Ce téléphone n'est pas connecté : ouvre l'app Dualo dessus");
    return c;
  }
  const latest = connected()[0];
  if (!latest) throw new HttpError(503, "Téléphone non connecté : ouvre l'app Dualo sur ton téléphone");
  return conns.get(latest.deviceId)!;
}
/** Id of the phone a request is talking to (for cache keys). */
/** The phone the current request talks to (id and name), for the history. */
export function currentPhone(): { deviceId: string; name: string } {
  const id = currentId();
  return { deviceId: id, name: conns.get(id)?.info.name ?? listDevices().find((d) => d.id === id)?.name ?? "Téléphone" };
}

function currentId(): string {
  return target.getStore() || connected()[0]?.deviceId || "-";
}

const wss = new WebSocketServer({ noServer: true, maxPayload: 32 * 1024 * 1024 });

wss.on("connection", (ws: WebSocket, _req: IncomingMessage, device: Device) => {
  // The same phone reconnecting replaces its previous connection.
  conns.get(device.id)?.ws.close(4000, "remplacé");
  const conn: Conn = {
    ws,
    info: { deviceId: device.id, name: device.name, model: device.model, app: "", connectedAt: Date.now() },
    pending: new Map(),
  };
  conns.set(device.id, conn);
  notify();

  let alive = true;
  const ping = setInterval(() => {
    if (!alive) return ws.terminate();
    alive = false;
    ws.ping();
  }, 15_000);
  ws.on("pong", () => (alive = true));

  ws.on("message", (data, isBinary) => {
    alive = true;
    if (isBinary) {
      const buf = data as Buffer;
      const id = buf.readUInt32BE(0);
      const p = conn.pending.get(id);
      if (!p) return;
      clearTimeout(p.timer);
      conn.pending.delete(id);
      p.resolve(buf.subarray(4));
      return;
    }
    let msg: { type?: string; id?: number; ok?: boolean; data?: unknown; error?: string; name?: string; model?: string; app?: string };
    try {
      msg = JSON.parse(data.toString());
    } catch {
      return;
    }
    // Battery level: shown on the PC, with one alert when it gets low (until it charges again).
    if (msg.type === "battery") {
      const b = msg as unknown as { level?: number; charging?: boolean; lowPower?: boolean };
      const level = Math.max(0, Math.min(100, Number(b.level) || 0));
      const was = conn.info.battery;
      conn.info = { ...conn.info, battery: { level, charging: Boolean(b.charging), lowPower: Boolean(b.lowPower), at: Date.now() } };
      if (level <= 15 && !b.charging && (!was || was.level > 15 || was.charging)) {
        noteOut({ to: "pc", kind: "device", title: `Batterie faible : ${conn.info.name}`, body: `${level} % restants. Pense à le brancher.` });
      }
      notify();
      return;
    }
    if (msg.type && msg.type !== "hello") {
      for (const fn of msgListeners) fn(msg as PhoneMsg, device.id);
      return;
    }
    if (msg.type === "hello") {
      // The name chosen on the PC wins over the phone's own name.
      conn.info = { ...conn.info, model: msg.model || conn.info.model, app: msg.app || "" };
      updateDeviceInfo(device.id, { model: msg.model, os: (msg as { os?: string }).os });
      notify();
      return;
    }
    if (typeof msg.id === "number") {
      const p = conn.pending.get(msg.id);
      if (!p) return;
      clearTimeout(p.timer);
      conn.pending.delete(msg.id);
      if (msg.ok) p.resolve(msg.data);
      else p.reject(new HttpError(502, msg.error || "Erreur sur le téléphone"));
    }
  });

  ws.on("close", () => {
    clearInterval(ping);
    for (const [id, p] of conn.pending) {
      clearTimeout(p.timer);
      p.reject(new HttpError(503, "Le téléphone s'est déconnecté"));
      conn.pending.delete(id);
    }
    if (conns.get(device.id) === conn) {
      conns.delete(device.id);
      for (const fn of goneListeners) fn(device.id);
      notify();
    }
  });
  ws.on("error", () => ws.terminate());
});

export function handleUpgrade(req: IncomingMessage, sock: Duplex, head: Buffer): void {
  const url = new URL(req.url ?? "/", "http://dualo.local");
  const device = url.pathname === "/ws/phone" ? deviceOf(req, url) : null;
  if (!device) {
    sock.write("HTTP/1.1 401 Unauthorized\r\nConnection: close\r\n\r\n");
    sock.destroy();
    return;
  }
  wss.handleUpgrade(req, sock, head, (ws) => wss.emit("connection", ws, req, device));
}

/** Names follow renames made on the PC; revoked phones are disconnected at once. */
onDevicesChange(() => {
  for (const d of listDevices()) {
    const c = conns.get(d.id);
    if (c && c.info.name !== d.name) c.info = { ...c.info, name: d.name };
  }
  notify();
});
onRevoke((id) => conns.get(id)?.ws.close(4001, "appareil déconnecté"));
// Notes for the phones are pushed live to every open app (banner on the iPhone).
onNote((n) => {
  if (n.to !== "phone") return;
  for (const c of conns.values()) if (c.ws.readyState === c.ws.OPEN) c.ws.send(JSON.stringify({ type: "note", note: n }));
});

/** Ask the phone something. Resolves with JSON data, or a Buffer for binary replies. */
export function ask<T = unknown>(op: string, params: Record<string, unknown> = {}, timeoutMs = 30_000): Promise<T> {
  let conn: Conn;
  try {
    conn = pick();
  } catch (e) {
    return Promise.reject(e);
  }
  const id = nextId++ % 0xffffffff;
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      conn.pending.delete(id);
      reject(new HttpError(504, "Le téléphone ne répond pas (app en arrière-plan ?)"));
    }, timeoutMs);
    conn.pending.set(id, { resolve: resolve as (v: unknown) => void, reject, timer });
    conn.ws.send(JSON.stringify({ id, op, ...params }));
  });
}

// ---------- HTTP helpers used by the routes ----------

export type PhoneStat = { size: number; name: string; mtime: number };

const statCache = new Map<string, PhoneStat>();
export async function phoneStat(src: string): Promise<PhoneStat> {
  const key = `${currentId()}|${src}`;
  const hit = statCache.get(key);
  if (hit) return hit;
  const s = await ask<PhoneStat>("stat", { src });
  statCache.set(key, s);
  if (statCache.size > 2000) statCache.delete(statCache.keys().next().value!);
  return s;
}

/** Drop cached info after the phone renamed or deleted something. */
export function forgetPhoneCache(): void {
  statCache.clear();
}

const CHUNK = 768 * 1024;

/** Proxy a phone file over HTTP with Range support, chunk by chunk. */
export async function servePhoneFile(req: IncomingMessage, res: ServerResponse, src: string, download: boolean): Promise<void> {
  const s = await phoneStat(src);
  let start = 0;
  let end = s.size - 1;
  let status = 200;
  const headers: Record<string, string | number> = {
    "content-type": mimeOf(s.name),
    "accept-ranges": "bytes",
    "cache-control": "private, max-age=3600",
    "x-content-type-options": "nosniff",
  };
  if (download) headers["content-disposition"] = `attachment; filename*=UTF-8''${encodeURIComponent(s.name)}`;
  const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range ?? "");
  if (m && s.size > 0) {
    if (m[1] === "") start = Math.max(0, s.size - Number(m[2]));
    else {
      start = Number(m[1]);
      if (m[2] !== "") end = Math.min(Number(m[2]), s.size - 1);
    }
    if (start > end) {
      res.writeHead(416, { "content-range": `bytes */${s.size}` });
      res.end();
      return;
    }
    status = 206;
    headers["content-range"] = `bytes ${start}-${end}/${s.size}`;
  }
  headers["content-length"] = s.size === 0 ? 0 : end - start + 1;
  res.writeHead(status, headers);
  if (req.method === "HEAD" || s.size === 0) return void res.end();

  let closed = false;
  res.on("close", () => (closed = true));
  // Read one chunk ahead so the Wi-Fi link stays busy.
  let pos = start;
  let next: Promise<Buffer> | null = null;
  const read = (from: number) => ask<Buffer>("read", { src, start: from, length: Math.min(CHUNK, end - from + 1) }, 60_000);
  try {
    next = read(pos);
    while (pos <= end && !closed) {
      const buf = await next!;
      if (!buf.length) break;
      pos += buf.length;
      next = pos <= end ? read(pos) : null;
      if (!res.write(buf)) await new Promise((r) => res.once("drain", r));
    }
    res.end();
  } catch {
    next?.catch(() => {});
    res.destroy();
  }
}

/** Small JPEG preview, cached on disk. */
export async function phoneThumb(src: string, kind: "thumb" | "jpeg"): Promise<string> {
  const s = await phoneStat(src);
  const key = Buffer.from(`${currentId()}|${src}|${s.size}|${s.mtime}|${kind}`).toString("base64url").slice(-80);
  const file = join(PHONE_CACHE, `${kind}-${key}.jpg`);
  if (existsSync(file)) return file;
  const buf = await ask<Buffer>(kind, { src }, 60_000);
  await writeFile(file + ".tmp", buf);
  await rename(file + ".tmp", file);
  return file;
}

/** Copy a whole phone file to the PC cache (needed before converting a video with ffmpeg). */
export async function pullToCache(src: string): Promise<string> {
  const s = await phoneStat(src);
  const key = Buffer.from(`${currentId()}|${src}|${s.size}|${s.mtime}`).toString("base64url").slice(-80);
  const ext = s.name.includes(".") ? s.name.slice(s.name.lastIndexOf(".")) : "";
  const file = join(PHONE_CACHE, `full-${key}${ext}`);
  if (existsSync(file) && (await stat(file)).size === s.size) return file;
  const tmp = `${file}.part`;
  const out = createWriteStream(tmp);
  let broken: Error | null = null;
  out.on("error", (e) => (broken = e)); // disk full
  try {
    for (let pos = 0; pos < s.size; ) {
      if (broken) throw broken;
      const buf = await ask<Buffer>("read", { src, start: pos, length: Math.min(CHUNK, s.size - pos) }, 60_000);
      if (!buf.length) throw new HttpError(502, "Lecture interrompue");
      pos += buf.length;
      if (!out.write(buf)) await new Promise((r) => (out.once("drain", r), out.once("close", r)));
    }
    if (broken) throw broken;
    await new Promise<void>((r, j) => out.end((e?: Error | null) => (e ? j(e) : r())));
    await rename(tmp, file);
    return file;
  } catch (e) {
    out.destroy();
    await rm(tmp, { force: true });
    throw e;
  }
}

// ---------- PC → iPhone: the phone downloads files the PC put in the outbox ----------

export async function outboxPrepare(): Promise<{ id: string; dir: string }> {
  const id = randomUUID();
  const dir = join(OUTBOX, id);
  mkdirSync(dir, { recursive: true });
  return { id, dir };
}

export function outboxPath(id: string, name: string): string {
  if (!/^[0-9a-f-]{36}$/.test(id)) throw new HttpError(400, "Envoi inconnu");
  const p = join(OUTBOX, id, name);
  if (!p.startsWith(join(OUTBOX, id))) throw new HttpError(403, "Chemin interdit");
  return p;
}

export async function outboxClear(id: string): Promise<void> {
  await rm(join(OUTBOX, id), { recursive: true, force: true });
}
