import { createHash, randomBytes, randomInt, randomUUID, timingSafeEqual } from "node:crypto";
import { loadConfig, saveConfig, type Device } from "./config.ts";
import { HttpError } from "./http.ts";

/**
 * Paired devices. Each device has its own secret (only its SHA-256 is stored), so one
 * device can be renamed or revoked without touching the others.
 *
 * Pairing: the PC shows a 6-digit code (also inside the QR codes), valid 10 minutes.
 * A device that presents it creates a *request*; nothing is granted until someone
 * clicks "Autoriser" on the PC. The device then receives its secret once.
 */

export type DeviceKind = Device["kind"];
export type PairRequest = {
  id: string;
  name: string;
  model: string;
  kind: DeviceKind;
  client: string;
  os: string;
  ip: string;
  createdAt: number;
  status: "pending" | "approved" | "refused";
  token?: string;
  deviceId?: string;
};

const CODE_TTL = 10 * 60_000;
const REQUEST_TTL = 3 * 60_000;

const hash = (t: string) => createHash("sha256").update(t).digest("hex");

function devices(): Device[] {
  const cfg = loadConfig();
  if (!cfg.devices) {
    cfg.devices = [];
    // Before per-device keys there was one shared secret: keep the phone that has it.
    if (cfg.token) {
      cfg.devices.push({
        id: randomUUID().slice(0, 8),
        name: "iPhone",
        model: "",
        kind: "iphone",
        tokenHash: hash(cfg.token),
        createdAt: Date.now(),
        lastSeen: 0,
        lastIp: "",
      });
    }
    delete cfg.token;
    saveConfig(cfg);
  }
  return cfg.devices;
}

export function listDevices(): Device[] {
  return devices();
}

export function deviceByToken(token: string): Device | null {
  if (!token) return null;
  const h = Buffer.from(hash(token), "hex");
  for (const d of devices()) {
    const x = Buffer.from(d.tokenHash, "hex");
    if (x.length === h.length && timingSafeEqual(x, h)) return d;
  }
  return null;
}

let saveTimer: NodeJS.Timeout | null = null;
/** Remember when and from where a device was last seen (saved at most once a minute). */
export function touchDevice(d: Device, ip: string): void {
  const now = Date.now();
  if (now - d.lastSeen < 15_000 && d.lastIp === ip) return;
  d.lastSeen = now;
  d.lastIp = ip;
  saveTimer ??= setTimeout(() => {
    saveTimer = null;
    saveConfig(loadConfig());
  }, 60_000);
}

export function renameDevice(id: string, name: string): Device {
  const d = devices().find((x) => x.id === id);
  if (!d) throw new HttpError(404, "Appareil inconnu");
  const clean = name.replace(/[\x00-\x1f]/g, "").trim().slice(0, 40);
  if (!clean) throw new HttpError(400, "Nom vide");
  d.name = clean;
  saveConfig(loadConfig());
  notify();
  return d;
}

const revokeHooks = new Set<(id: string) => void>();
/** Called when a device is revoked, so its open connections are closed. */
export function onRevoke(fn: (id: string) => void): void {
  revokeHooks.add(fn);
}

export function revokeDevice(id: string): void {
  const cfg = loadConfig();
  const before = devices().length;
  cfg.devices = devices().filter((d) => d.id !== id);
  if (cfg.devices.length === before) throw new HttpError(404, "Appareil inconnu");
  saveConfig(cfg);
  revokeHooks.forEach((fn) => fn(id));
  notify();
}

export function revokeAll(): void {
  const ids = devices().map((d) => d.id);
  const cfg = loadConfig();
  cfg.devices = [];
  saveConfig(cfg);
  ids.forEach((id) => revokeHooks.forEach((fn) => fn(id)));
  renewCode();
  notify();
}

// ---------- pairing code ----------

let code = { value: "", expires: 0 };

export function pairingCode(): { code: string; expires: number } {
  if (Date.now() > code.expires - 30_000) renewCode();
  return { code: code.value, expires: code.expires };
}

export function renewCode(): void {
  code = { value: String(randomInt(0, 1_000_000)).padStart(6, "0"), expires: Date.now() + CODE_TTL };
}

// ---------- requests ----------

const requests = new Map<string, PairRequest>();
const waiters = new Map<string, Set<() => void>>();
const failures = new Map<string, { n: number; until: number }>();
const listeners = new Set<() => void>();

export function onDevicesChange(fn: () => void): void {
  listeners.add(fn);
}
function notify() {
  listeners.forEach((fn) => fn());
}

function cleanup() {
  const now = Date.now();
  for (const [id, r] of requests) if (now - r.createdAt > REQUEST_TTL) requests.delete(id);
}

const KINDS: DeviceKind[] = ["iphone", "ipad", "android", "computer", "tv", "browser"];

export function claim(input: { code?: string; name?: string; model?: string; kind?: string; client?: string; os?: string }, ip: string): PairRequest {
  cleanup();
  const f = failures.get(ip);
  if (f && f.n >= 8 && Date.now() < f.until) throw new HttpError(429, "Trop d'essais : attends quelques minutes.");
  const current = pairingCode();
  if (String(input.code ?? "").replace(/\D/g, "") !== current.code) {
    const n = (f && Date.now() < f.until ? f.n : 0) + 1;
    failures.set(ip, { n, until: Date.now() + 10 * 60_000 });
    throw new HttpError(403, "Code incorrect ou expiré. Regarde le code affiché sur le PC.");
  }
  failures.delete(ip);
  if ([...requests.values()].filter((r) => r.status === "pending").length >= 5) {
    throw new HttpError(429, "Trop de demandes en attente sur le PC.");
  }
  const req: PairRequest = {
    id: randomUUID(),
    name: String(input.name ?? "").replace(/[\x00-\x1f]/g, "").trim().slice(0, 40) || "Appareil",
    model: String(input.model ?? "").slice(0, 60),
    kind: KINDS.includes(input.kind as DeviceKind) ? (input.kind as DeviceKind) : "browser",
    client: String(input.client ?? "").replace(/[^\w-]/g, "").slice(0, 64),
    os: String(input.os ?? "").slice(0, 40),
    ip,
    createdAt: Date.now(),
    status: "pending",
  };
  requests.set(req.id, req);
  notify();
  return req;
}

export function pendingRequests(): PairRequest[] {
  cleanup();
  return [...requests.values()]
    .filter((r) => r.status === "pending")
    .map(({ token: _t, ...r }) => r as PairRequest);
}

function wake(id: string) {
  waiters.get(id)?.forEach((fn) => fn());
  waiters.delete(id);
}

export function answer(id: string, approve: boolean): Device | null {
  const r = requests.get(id);
  if (!r || r.status !== "pending") throw new HttpError(404, "Demande expirée");
  if (!approve) {
    r.status = "refused";
    wake(id);
    notify();
    return null;
  }
  const token = randomBytes(32).toString("base64url");
  const d: Device = {
    id: randomUUID().slice(0, 8),
    name: r.name,
    model: r.model,
    kind: r.kind,
    tokenHash: hash(token),
    createdAt: Date.now(),
    lastSeen: Date.now(),
    lastIp: r.ip,
    ...(r.client ? { client: r.client } : {}),
    ...(r.os ? { os: r.os } : {}),
  };
  // The same app/browser pairing again (lost cookie, reinstalled app…): replace, don't pile up.
  const same = devices().filter((o) =>
    r.client ? o.client === r.client : !o.client && o.kind === r.kind && o.name === r.name && o.lastIp === r.ip,
  );
  const cfg = loadConfig();
  cfg.devices = [...devices().filter((o) => !same.includes(o)), d];
  saveConfig(cfg);
  for (const o of same) revokeHooks.forEach((fn) => fn(o.id));
  r.status = "approved";
  r.token = token;
  r.deviceId = d.id;
  wake(id);
  notify();
  return d;
}

/** Long-poll used by the device while the PC decides. The secret is handed out once. */
export async function waitForAnswer(id: string, timeoutMs = 25_000): Promise<{ status: string; token?: string; deviceId?: string }> {
  const r = requests.get(id);
  if (!r) return { status: "expired" };
  if (r.status === "pending") {
    await new Promise<void>((resolve) => {
      const set = waiters.get(id) ?? new Set();
      set.add(resolve);
      waiters.set(id, set);
      setTimeout(resolve, timeoutMs);
    });
  }
  const now = requests.get(id);
  if (!now) return { status: "expired" };
  if (now.status === "pending") return { status: "pending" };
  requests.delete(id);
  return { status: now.status, token: now.token, deviceId: now.deviceId };
}

/** What a device says about itself once connected (model, system): kept for the Devices page. */
export function updateDeviceInfo(id: string, info: { model?: string; os?: string }): void {
  const d = devices().find((x) => x.id === id);
  if (!d) return;
  const model = String(info.model ?? "").slice(0, 60);
  const os = String(info.os ?? "").slice(0, 40);
  if ((!model || model === d.model) && (!os || os === d.os)) return;
  if (model) d.model = model;
  if (os) d.os = os;
  const cfg = loadConfig();
  cfg.devices = devices().map((x) => (x.id === id ? d : x));
  saveConfig(cfg);
  notify();
}
