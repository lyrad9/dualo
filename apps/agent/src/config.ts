import { randomBytes, randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync, renameSync } from "node:fs";
import { homedir, hostname } from "node:os";
import { join } from "node:path";
import { IS_LINUX, IS_MAC, IS_WIN } from "./platform.ts";
import { linuxFolder } from "./unix.ts";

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
  /** Paired from a browser, not from the app. */
  browser?: boolean;
};
export type Config = {
  port: number;
  /** Old shared secret (before per-device keys): migrated into `devices`, then removed. */
  token?: string;
  devices?: Device[];
  roots: Root[];
  deviceName: string;
  /** Allow paired phones to see and control this PC's screen (off until the user switches it on). */
  remoteControl?: boolean;
  /** The user made that choice themself. Older versions switched it on without asking: off again until they decide. */
  remoteChosen?: boolean;
  /** Names given to this PC's screens, by Windows device name (\\.\DISPLAY1…). */
  screenNames?: Record<string, string>;
  /** Quick commands added by the user (the built-in ones are not stored). */
  actions?: { id: string; label: string; kind: "ring" | "lock" | "sleep" | "shutdown" | "restart" | "logoff" | "open" | "command"; value?: string; confirm?: boolean }[];
  /** Access from outside home through a Cloudflare tunnel (off until switched on in the settings). */
  remoteAccess?: boolean;
  /** Password that links a phone through the tunnel without a click on the PC (scrypt; the password itself is never stored). */
  awayPassword?: { salt: string; hash: string };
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
  /** Folder last chosen for a video of the phone's screen. */
  videoDir?: string;
  /** "Prépare ton PC" was answered, and what Dualo installed then (components.ts). */
  setup?: { components: string[] };
};

const home = homedir();
const appData = process.env.APPDATA ?? join(home, "AppData", "Roaming");
const localAppData = process.env.LOCALAPPDATA ?? join(home, "AppData", "Local");
export const CONFIG_DIR = IS_WIN
  ? join(appData, "Dualo")
  : IS_MAC
    ? join(home, "Library", "Application Support", "Dualo")
    : join(process.env.XDG_CONFIG_HOME || join(home, ".config"), "dualo");
export const CACHE_DIR = IS_WIN
  ? join(localAppData, "Dualo", "cache")
  : IS_MAC
    ? join(home, "Library", "Caches", "Dualo")
    : join(process.env.XDG_CACHE_HOME || join(home, ".cache"), "dualo");

/** The user's own folders, under the names the system gives them. */
const folder = (name: string, kind: Parameters<typeof linuxFolder>[0]) => (IS_LINUX ? linuxFolder(kind, name) : join(home, name));
export const FOLDERS = {
  videos: folder(IS_MAC ? "Movies" : "Videos", "VIDEOS"),
  pictures: folder("Pictures", "PICTURES"),
  documents: folder("Documents", "DOCUMENTS"),
  downloads: folder("Downloads", "DOWNLOAD"),
  desktop: folder("Desktop", "DESKTOP"),
};
const CONFIG_FILE = join(CONFIG_DIR, "config.json");

function defaultRoots(): Root[] {
  const candidates: [string, string][] = [
    ["Vidéos", FOLDERS.videos],
    ["Images", FOLDERS.pictures],
    ["Documents", FOLDERS.documents],
    ["Téléchargements", FOLDERS.downloads],
    ["Bureau", FOLDERS.desktop],
  ];
  return candidates
    .map(([name, path]) => ({ id: randomUUID().slice(0, 8), name, path }))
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
    deviceName: cfg.deviceName || process.env.COMPUTERNAME || hostname().replace(/\.(local|lan|home)$/i, "") || "Mon PC",
    remoteControl: cfg.remoteChosen === true && cfg.remoteControl === true,
    ...(cfg.remoteChosen ? { remoteChosen: true } : {}),
    clipboard: cfg.clipboard ?? true,
    ...(cfg.autostart === false ? { autostart: false } : {}),
    ...(cfg.remoteAccess ? { remoteAccess: true } : {}),
    ...(cfg.awayPassword?.hash ? { awayPassword: cfg.awayPassword } : {}),
    ...(cfg.actions?.length ? { actions: cfg.actions } : {}),
    ...(cfg.remoteUrl ? { remoteUrl: cfg.remoteUrl } : {}),
    ...(cfg.screenNames ? { screenNames: cfg.screenNames } : {}),
    ...(cfg.winNotify ? { winNotify: cfg.winNotify } : {}),
    ...(cfg.iphoneNotify ? { iphoneNotify: cfg.iphoneNotify } : {}),
    ...(cfg.setup ? { setup: { components: cfg.setup.components ?? [] } } : {}),
  };
  filePort = current.port;
  // DUALO_PORT is a per-run override (tests, second instance): never written to config.json.
  if (Number(process.env.DUALO_PORT)) current.port = Number(process.env.DUALO_PORT);
  try {
    saveConfig(current);
  } catch (e) {
    console.error(`[réglages] ${(e as Error).message}`); // disk full: start anyway
  }
  return current;
}

let filePort = 4747;

export function saveConfig(cfg: Config): void {
  current = cfg;
  const tmp = CONFIG_FILE + ".tmp";
  writeFileSync(tmp, JSON.stringify({ ...cfg, port: filePort }, null, 2));
  renameSync(tmp, CONFIG_FILE);
}
