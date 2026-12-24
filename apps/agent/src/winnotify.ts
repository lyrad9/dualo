import { existsSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { loadConfig, saveConfig } from "./config.ts";
import { linuxApps, startLinuxNotify } from "./linuxnotify.ts";
import { notify } from "./notify.ts";
import { IS_LINUX, IS_WIN } from "./platform.ts";

/**
 * Windows notifications → iPhone. Windows keeps every toast in a SQLite database
 * (wpndatabase.db). We read it (read-only, every 3 s) and forward the toasts of the
 * apps the user picked. Nothing is forwarded until an app is switched on.
 */

const DB = join(process.env.LOCALAPPDATA ?? "", "Microsoft", "Windows", "Notifications", "wpndatabase.db");

const KNOWN: [RegExp, string][] = [
  [/outlook/i, "Outlook"],
  [/teams/i, "Teams"],
  [/windowslive\.mail/i, "Courrier"],
  [/windowslive\.calendar/i, "Calendrier"],
  [/whatsapp/i, "WhatsApp"],
  [/telegram/i, "Telegram"],
  [/discord/i, "Discord"],
  [/slack/i, "Slack"],
  [/chrome/i, "Chrome"],
  [/msedge|microsoftedge/i, "Edge"],
  [/firefox/i, "Firefox"],
  [/skydrive|onedrive/i, "OneDrive"],
  [/defender/i, "Sécurité Windows"],
  [/^Claude/i, "Claude"],
  [/spotify/i, "Spotify"],
];

export function appName(id: string): string {
  for (const [re, name] of KNOWN) if (re.test(id)) return name;
  if (id.startsWith("Windows.SystemToast.")) {
    // Windows.SystemToast.BackgroundAccess → "Windows · Background Access"
    const what = id.slice("Windows.SystemToast.".length).replace(/([a-z])([A-Z])/g, "$1 $2");
    return `Windows · ${what}`;
  }
  const afterBang = id.includes("!") ? id.split("!").pop()! : id;
  const parts = afterBang.split(/[.\\/]/).filter((p) => p && !/^\d+$/.test(p) && !/^(exe|app|desktop|microsoft|com)$/i.test(p));
  const last = parts.pop() ?? id;
  return last.replace(/_[a-z0-9]{13}$/i, "").replace(/^./, (c) => c.toUpperCase());
}

/** Dualo's own tray bubbles and other legacy balloons: never forwarded. */
const IGNORED = /^(Microsoft\.Explorer\.Notification\.|Dualo$)/;

function textOf(xml: string): string[] {
  const out: string[] = [];
  const re = /<text\b[^>]*>([\s\S]*?)<\/text>/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(xml))) {
    const t = m[1]
      .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
      .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&")
      .trim();
    if (t) out.push(t);
  }
  return out;
}

let db: DatabaseSync | null = null;
let lastSeen = -1;

function open(): DatabaseSync | null {
  if (db) return db;
  if (!existsSync(DB)) return null;
  try {
    db = new DatabaseSync(DB, { readOnly: true });
    return db;
  } catch {
    return null;
  }
}

export type WinApp = { id: string; name: string; count: number; enabled: boolean };

/** Apps that have sent notifications on this PC, for the settings page. */
export function winApps(): WinApp[] {
  if (IS_LINUX) return linuxApps();
  const d = open();
  if (!d) return [];
  const enabled = loadConfig().winNotify?.apps ?? {};
  try {
    const rows = d
      .prepare(
        "select h.PrimaryId id, count(n.Id) c from NotificationHandler h join Notification n on n.HandlerId = h.RecordId where n.Type = 'toast' group by h.PrimaryId order by c desc",
      )
      .all() as { id: string; c: number }[];
    return rows.filter((r) => !IGNORED.test(r.id)).map((r) => ({ id: r.id, name: appName(r.id), count: Number(r.c), enabled: !!enabled[r.id] }));
  } catch {
    return [];
  }
}

export function setWinApp(id: string, on: boolean): void {
  const cfg = loadConfig();
  const wn = cfg.winNotify ?? { apps: {} };
  wn.apps = { ...wn.apps, [id]: on };
  cfg.winNotify = wn;
  saveConfig(cfg);
}

function poll(): void {
  const d = open();
  if (!d) return;
  try {
    if (lastSeen < 0) {
      // Start from now: only new notifications are forwarded.
      const r = d.prepare("select max(Id) m from Notification").get() as { m: number | null };
      lastSeen = Number(r?.m ?? 0);
      return;
    }
    const enabled = loadConfig().winNotify?.apps ?? {};
    const rows = d
      .prepare(
        "select n.Id id, h.PrimaryId app, cast(n.Payload as text) payload from Notification n join NotificationHandler h on n.HandlerId = h.RecordId where n.Id > ? and n.Type = 'toast' order by n.Id",
      )
      .all(lastSeen) as { id: number; app: string; payload: string }[];
    for (const r of rows) {
      lastSeen = Math.max(lastSeen, Number(r.id));
      if (IGNORED.test(r.app) || !enabled[r.app]) continue;
      const [title = appName(r.app), ...rest] = textOf(String(r.payload ?? ""));
      notify({ to: "phone", kind: "windows", app: appName(r.app), title, body: rest.join("\n").slice(0, 500) });
    }
  } catch {
    // Windows is writing to the database: try again at the next tick.
    db?.close();
    db = null;
  }
}

if (IS_WIN) setInterval(poll, 3000).unref();
if (IS_LINUX) startLinuxNotify();
