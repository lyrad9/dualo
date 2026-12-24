import { spawn, type ChildProcess } from "node:child_process";
import { createInterface } from "node:readline";
import { loadConfig, saveConfig } from "./config.ts";
import { notify } from "./notify.ts";
import type { WinApp } from "./winnotify.ts";

/**
 * Linux notifications → phone. Apps send them on the session's D-Bus (org.freedesktop.Notifications):
 * systemd's busctl listens to a copy of these messages, without touching them. As on Windows,
 * nothing is forwarded until an app is switched on; of the others, only the name and a count are kept.
 */

const counts = new Map<string, number>();
let proc: ChildProcess | null = null;
let stopped = false;

/** Text of a notification, without the few HTML tags the standard allows. */
const plain = (s: string) =>
  s
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/?[a-z][^>]*>/gi, "")
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&(apos|#39);/g, "'").replace(/&amp;/g, "&")
    .trim();

/** One line of busctl: who sends, title, body. Null for anything else. */
export function parseNotify(line: string): { app: string; title: string; body: string } | null {
  try {
    const m = JSON.parse(line) as { type?: string; member?: string; payload?: { data?: unknown[] } };
    const d = m.payload?.data;
    if (m.type !== "method_call" || m.member !== "Notify" || !Array.isArray(d) || typeof d[3] !== "string") return null;
    return { app: plain(String(d[0] ?? "")) || "Linux", title: plain(d[3]), body: plain(String(d[4] ?? "")) };
  } catch {
    return null;
  }
}

/** Apps that have sent notifications on this PC, for the settings page. */
export function linuxApps(): WinApp[] {
  const enabled = loadConfig().winNotify?.apps ?? {};
  return [...new Set([...counts.keys(), ...Object.keys(enabled)])]
    .map((id) => ({ id, name: id, count: counts.get(id) ?? 0, enabled: !!enabled[id] }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}

function onLine(line: string): void {
  const n = parseNotify(line);
  if (!n || /^dualo$/i.test(n.app)) return;
  counts.set(n.app, (counts.get(n.app) ?? 0) + 1);
  const cfg = loadConfig();
  const apps = cfg.winNotify?.apps ?? {};
  if (!Object.hasOwn(apps, n.app)) {
    // Remembered, switched off: the list is not empty after a restart.
    cfg.winNotify = { apps: { ...apps, [n.app]: false } };
    return saveConfig(cfg);
  }
  if (apps[n.app]) notify({ to: "phone", kind: "windows", app: n.app, title: n.title || n.app, body: n.body.slice(0, 500) });
}

export function startLinuxNotify(): void {
  if (proc || stopped) return;
  const match = "type='method_call',interface='org.freedesktop.Notifications',member='Notify'";
  const child = spawn("busctl", ["--user", "--json=short", `--match=${match}`, "monitor"], { stdio: ["ignore", "pipe", "ignore"] });
  proc = child;
  createInterface({ input: child.stdout }).on("line", onLine);
  const again = () => {
    if (proc !== child) return;
    proc = null;
    if (!stopped) setTimeout(startLinuxNotify, 30_000).unref();
  };
  child.on("error", again);
  child.on("exit", again);
}

export function stopLinuxNotify(): void {
  stopped = true;
  proc?.kill();
}
