import { randomBytes, randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync, renameSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

export type Root = { id: string; name: string; path: string };
export type Device = {
  id: string;
  name: string;
  model: string;
  kind: "iphone" | "ipad" | "android" | "computer" | "tv" | "browser";
  /** SHA-256 of the device's secret: the secret itself is never stored. */
  tokenHash: string;
  createdAt: number;
  lastSeen: number;
  lastIp: string;
  /** Random id kept by the app/browser: pairing again from the same one replaces the old entry. */
  client?: string;
  /** "iOS 18.1", "Windows"… */
  os?: string;
};
export type Config = {
  port: number;
  /** Old shared secret (before per-device keys): migrated into `devices`, then removed. */
  token?: string;
  devices?: Device[];
  roots: Root[];
  deviceName: string;
  /** Allow paired iPhones to see and control this PC's screen. */
  remoteControl?: boolean;
  /** Names given to this PC's screens, by Windows device name (\\.\DISPLAY1…). */
  screenNames?: Record<string, string>;
  /** Quick commands added by the user (the built-in ones are not stored). */
  actions?: { id: string; label: string; kind: "ring" | "lock" | "sleep" | "shutdown" | "restart" | "logoff" | "open" | "command"; value?: string; confirm?: boolean }[];
  /** Access from outside home through a Cloudflare tunnel (off until switched on in the settings). */
  remoteAccess?: boolean;
  /** Last tunnel address (it changes each time the tunnel starts). */
  remoteUrl?: string;
  /** Start with Windows (the installed app re-registers itself at each launch unless this is false). */
  autostart?: boolean;
  /** Share the clipboard text between the PC and the paired phones. */
  clipboard?: boolean;
  /** Windows apps whose notifications are forwarded to the phones (off unless switched on). */
  winNotify?: { apps: Record<string, boolean> };
  /** iPhone notifications over Bluetooth (ANCS): on/off, and the apps seen with their choice. */
  iphoneNotify?: { enabled: boolean; apps: Record<string, { name: string; on: boolean; count: number; last: number }> };
};

const appData = process.env.APPDATA ?? join(homedir(), "AppData", "Roaming");
const localAppData = process.env.LOCALAPPDATA ?? join(homedir(), "AppData", "Local");
export const CONFIG_DIR = join(appData, "Dualo");
export const CACHE_DIR = join(localAppData, "Dualo", "cache");
const CONFIG_FILE = join(CONFIG_DIR, "config.json");

function defaultRoots(): Root[] {
  const home = homedir();
  const candidates: [string, string][] = [
    ["Vidéos", "Videos"],
    ["Images", "Pictures"],
    ["Documents", "Documents"],
    ["Téléchargements", "Downloads"],
    ["Bureau", "Desktop"],
  ];
  return candidates
    .map(([name, dir]) => ({ id: randomUUID().slice(0, 8), name, path: join(home, dir) }))
    .filter((r) => existsSync(r.path));
}

export function newToken(): string {
  return randomBytes(24).toString("base64url");
}

let current: Config | null = null;

export function loadConfig(): Config {
  if (current) return current;
  mkdirSync(CONFIG_DIR, { recursive: true });
  mkdirSync(CACHE_DIR, { recursive: true });
  let cfg: Partial<Config> = {};
  if (existsSync(CONFIG_FILE)) {
    try {
      cfg = JSON.parse(readFileSync(CONFIG_FILE, "utf8"));
    } catch {
      renameSync(CONFIG_FILE, CONFIG_FILE + ".broken");
    }
  }
  current = {
    port: cfg.port || 4747,
    ...(cfg.token ? { token: cfg.token } : {}),
    ...(cfg.devices ? { devices: cfg.devices } : {}),
    roots: cfg.roots ?? defaultRoots(),
    deviceName: cfg.deviceName || process.env.COMPUTERNAME || "Mon PC",
    remoteControl: cfg.remoteControl ?? true,
    clipboard: cfg.clipboard ?? true,
    ...(cfg.autostart === false ? { autostart: false } : {}),
    ...(cfg.remoteAccess ? { remoteAccess: true } : {}),
    ...(cfg.actions?.length ? { actions: cfg.actions } : {}),
    ...(cfg.remoteUrl ? { remoteUrl: cfg.remoteUrl } : {}),
    ...(cfg.screenNames ? { screenNames: cfg.screenNames } : {}),
    ...(cfg.winNotify ? { winNotify: cfg.winNotify } : {}),
    ...(cfg.iphoneNotify ? { iphoneNotify: cfg.iphoneNotify } : {}),
  };
  filePort = current.port;
  // DUALO_PORT is a per-run override (tests, second instance): never written to config.json.
  if (Number(process.env.DUALO_PORT)) current.port = Number(process.env.DUALO_PORT);
  saveConfig(current);
  return current;
}

let filePort = 4747;

export function saveConfig(cfg: Config): void {
  current = cfg;
  const tmp = CONFIG_FILE + ".tmp";
  writeFileSync(tmp, JSON.stringify({ ...cfg, port: filePort }, null, 2));
  renameSync(tmp, CONFIG_FILE);
}
