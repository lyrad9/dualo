import { spawn, type ChildProcess } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { loadConfig, saveConfig } from "./config.ts";
import { notify } from "./notify.ts";
import { AGENT_DIR } from "./system.ts";

/**
 * The iPhone's notifications (WhatsApp, Messages, Mail, calls…) on the PC, over Bluetooth:
 * tray/ancs.exe talks to the iPhone's Apple Notification Center Service and prints one JSON
 * line per event. The iPhone must be paired with the PC in Windows' Bluetooth settings.
 * Every app is shown by default; each one can be switched off in the settings.
 */

const HELPER = join(AGENT_DIR, "tray", "ancs.exe");

export type AncsState = "off" | "missing" | "searching" | "connecting" | "connected" | "no-ancs" | "denied" | "error";
let status: { state: AncsState; device: string; detail: string } = { state: "off", device: "", detail: "" };
let proc: ChildProcess | null = null;
let restartTimer: NodeJS.Timeout | null = null;

type AppPref = { name: string; on: boolean; count: number; last: number };

function prefs() {
  const cfg = loadConfig();
  return cfg.iphoneNotify ?? { enabled: true, apps: {} as Record<string, AppPref> };
}

function savePrefs(p: { enabled: boolean; apps: Record<string, AppPref> }) {
  const cfg = loadConfig();
  cfg.iphoneNotify = p;
  saveConfig(cfg);
}

export function ancsStatus() {
  return { ...status, enabled: prefs().enabled, available: process.platform === "win32" && existsSync(HELPER) };
}

/** Apps whose notifications were seen, most recent first. */
export function ancsApps() {
  return Object.entries(prefs().apps)
    .map(([id, a]) => ({ id, ...a }))
    .sort((a, b) => b.last - a.last);
}

export function setAncsApp(id: string, on: boolean): void {
  const p = prefs();
  if (!p.apps[id]) return;
  p.apps[id].on = on;
  savePrefs(p);
}

export function setAncsEnabled(on: boolean): void {
  const p = prefs();
  p.enabled = on;
  savePrefs(p);
  if (on) startAncs();
  else stopAncs();
}

/** A readable name when iOS gives none (com.apple.MobileSMS → Messages…). */
const KNOWN: Record<string, string> = {
  "com.apple.MobileSMS": "Messages",
  "com.apple.mobilephone": "Téléphone",
  "com.apple.mobilemail": "Mail",
  "com.apple.mobilecal": "Calendrier",
  "com.apple.reminders": "Rappels",
  "com.apple.facetime": "FaceTime",
  "net.whatsapp.WhatsApp": "WhatsApp",
  "com.facebook.Messenger": "Messenger",
  "ph.telegra.Telegraph": "Telegram",
  "com.burbn.instagram": "Instagram",
  "com.google.Gmail": "Gmail",
  "com.linkedin.LinkedIn": "LinkedIn",
};
const display = (id: string, given: string) => given || KNOWN[id] || id.split(".").pop() || id;

type Line =
  | { t: "status"; state: AncsState; device: string; detail: string }
  | { t: "app"; app: string; appName: string }
  | { t: "note"; event: string; uid: number; category?: number; app?: string; appName?: string; title?: string; subtitle?: string; message?: string };

function onLine(raw: string) {
  let m: Line;
  try {
    m = JSON.parse(raw) as Line;
  } catch {
    return;
  }
  if (m.t === "status") {
    status = { state: m.state, device: m.device, detail: m.detail };
    return;
  }
  const p = prefs();
  if (m.t === "app") {
    if (p.apps[m.app] && m.appName) {
      p.apps[m.app].name = m.appName;
      savePrefs(p);
    }
    return;
  }
  if (m.event !== "added" || !m.app) return;
  const app = (p.apps[m.app] ??= { name: display(m.app, m.appName ?? ""), on: true, count: 0, last: 0 });
  if (m.appName) app.name = m.appName;
  app.count++;
  app.last = Date.now();
  savePrefs(p);
  if (!app.on) return;
  // Category 1 = incoming call (Apple's ANCS categories).
  const title = m.category === 1 ? `Appel : ${m.title || "inconnu"}` : [m.title, m.subtitle].filter(Boolean).join(" · ") || app.name;
  notify({ to: "pc", kind: "iphone", app: app.name, title, body: m.message ?? "" });
}

export function startAncs(): void {
  if (proc || process.platform !== "win32") return;
  if (!prefs().enabled) {
    status = { state: "off", device: "", detail: "" };
    return;
  }
  if (!existsSync(HELPER)) {
    status = { state: "missing", device: "", detail: "Le programme Bluetooth de Dualo est absent." };
    return;
  }
  const child = spawn(HELPER, [], { windowsHide: true, stdio: ["ignore", "pipe", "ignore"] });
  proc = child;
  let buf = "";
  child.stdout?.setEncoding("utf8");
  child.stdout?.on("data", (d: string) => {
    buf += d;
    let i: number;
    while ((i = buf.indexOf("\n")) !== -1) {
      const line = buf.slice(0, i).trim();
      buf = buf.slice(i + 1);
      if (line) onLine(line);
    }
  });
  child.on("exit", () => {
    proc = null;
    if (!prefs().enabled) return;
    status = { ...status, state: "error", detail: "Le programme Bluetooth s'est arrêté, nouvel essai…" };
    restartTimer = setTimeout(startAncs, 15_000);
    restartTimer.unref();
  });
  child.on("error", (e) => {
    status = { state: "error", device: "", detail: e.message };
  });
}

export function stopAncs(): void {
  if (restartTimer) clearTimeout(restartTimer);
  restartTimer = null;
  proc?.kill();
  proc = null;
  status = { state: "off", device: "", detail: "" };
}
