import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { copyFile, rename, rm, utimes } from "node:fs/promises";
import { homedir } from "node:os";
import { basename, extname, join } from "node:path";
import { CONFIG_DIR } from "./config.ts";
import { listDevices, onRevoke } from "./devices.ts";
import { notify, plural } from "./notify.ts";
import { ask, onPhoneGone, onPhoneMessage, pullToCache, sendToPhone, withPhone } from "./phone.ts";
import { cleanName } from "./upload.ts";
import { record } from "./history.ts";

/**
 * Automatic backup of the iPhone's new photos and videos to the PC.
 * The phone switches it on (Partager tab) and says from when ("since"); while the app is
 * open, the agent lists the newest assets, pulls the ones it does not have yet and files
 * them in Pictures\Dualo\<device>\<year-month>\. Already saved assets are remembered by id.
 */

type Asset = { src: string; name: string; kind: string; ctime: number; mtime: number };
type DeviceBackup = { done: string[]; count: number; last: number };
type State = Record<string, DeviceBackup>;

const STATE_FILE = join(CONFIG_DIR, "backup.json");
export const BACKUP_ROOT = join(homedir(), "Pictures", "Dualo");

let state: State = {};
try {
  state = JSON.parse(readFileSync(STATE_FILE, "utf8")) as State;
} catch {
  state = {};
}
const save = () => {
  try {
    writeFileSync(STATE_FILE, JSON.stringify(state));
  } catch {
    /* ignore */
  }
};

type Live = { enabled: boolean; since: number; videos: boolean; running: boolean; timer?: NodeJS.Timeout; pending: number; current: string };
const live = new Map<string, Live>();

/** cleanName() throws on odd names: never let that stop a backup. */
function safeName(n: string, fallback: string) {
  try {
    return cleanName(n) || fallback;
  } catch {
    return fallback;
  }
}

function deviceName(id: string) {
  return listDevices().find((d) => d.id === id)?.name ?? "iPhone";
}

export function backupStatus(deviceId: string) {
  const l = live.get(deviceId);
  const s = state[deviceId];
  return {
    enabled: l?.enabled ?? false,
    running: l?.running ?? false,
    pending: l?.pending ?? 0,
    current: l?.current ?? "",
    count: s?.count ?? 0,
    last: s?.last ?? 0,
    folder: join(BACKUP_ROOT, safeName(deviceName(deviceId), "iPhone")),
  };
}

function push(deviceId: string) {
  sendToPhone(deviceId, { type: "backup-status", ...backupStatus(deviceId) });
}

/** Free file name in dir (IMG_0001.HEIC, IMG_0001 (2).HEIC…). */
function freeName(dir: string, name: string) {
  const ext = extname(name);
  const base = name.slice(0, name.length - ext.length);
  let n = name;
  for (let i = 2; existsSync(join(dir, n)); i++) n = `${base} (${i})${ext}`;
  return n;
}

async function listNew(deviceId: string, l: Live, done: Set<string>): Promise<Asset[]> {
  const todo: Asset[] = [];
  let after: string | undefined;
  // Newest first; stop at the first asset older than "since".
  for (let page = 0; page < 50; page++) {
    const r = await ask<{ assets: Asset[]; endCursor: string; hasNextPage: boolean }>(
      "assets",
      { type: l.videos ? "all" : "photo", order: "desc", first: 100, after },
      30_000,
    );
    let older = false;
    for (const a of r.assets) {
      if (a.ctime < l.since) {
        older = true;
        break;
      }
      if (!done.has(a.src)) todo.push(a);
    }
    if (older || !r.hasNextPage) break;
    after = r.endCursor;
  }
  return todo.reverse(); // oldest first
}

async function run(deviceId: string) {
  const l = live.get(deviceId);
  if (!l || !l.enabled || l.running) return;
  l.running = true;
  const s = (state[deviceId] ??= { done: [], count: 0, last: 0 });
  const done = new Set(s.done);
  let saved = 0;
  try {
    await withPhone(deviceId, async () => {
      const todo = await listNew(deviceId, l, done);
      l.pending = todo.length;
      push(deviceId);
      const root = join(BACKUP_ROOT, safeName(deviceName(deviceId), "iPhone"));
      for (const a of todo) {
        if (!live.get(deviceId)?.enabled) break;
        l.current = a.name;
        push(deviceId);
        const cached = await pullToCache(a.src);
        const d = new Date(a.ctime || Date.now());
        const dir = join(root, `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`);
        mkdirSync(dir, { recursive: true });
        const out = join(dir, freeName(dir, safeName(a.name, `photo-${Date.now()}${extname(cached)}`)));
        try {
          await rename(cached, out);
        } catch {
          await copyFile(cached, out);
          await rm(cached, { force: true });
        }
        // Keep the shooting date as the file date (sorting in Explorer).
        if (a.ctime) await utimes(out, new Date(), new Date(a.ctime)).catch(() => {});
        done.add(a.src);
        s.done.push(a.src);
        s.count++;
        record({ dir: "to-pc", via: "backup", name: basename(out), size: statSync(out).size, device: deviceId, deviceName: deviceName(deviceId), path: out, at: Date.now() });
        s.last = Date.now();
        saved++;
        l.pending--;
        save();
      }
    });
  } catch (e) {
    console.warn(`[sauvegarde] ${(e as Error).message}`);
  } finally {
    l.running = false;
    l.current = "";
    l.pending = 0;
    push(deviceId);
  }
  if (saved) {
    notify({
      to: "pc",
      kind: "file",
      title: `${plural(saved, "photo sauvegardée", "photos sauvegardées")} depuis ${deviceName(deviceId)}`,
      body: join(BACKUP_ROOT, safeName(deviceName(deviceId), "iPhone")),
    });
  }
}

onPhoneMessage((m, deviceId) => {
  if (m.type !== "backup") return;
  const enabled = Boolean(m.enabled);
  const l: Live = live.get(deviceId) ?? { enabled: false, since: 0, videos: true, running: false, pending: 0, current: "" };
  l.enabled = enabled;
  l.since = Number(m.since) || 0;
  l.videos = m.videos !== false;
  live.set(deviceId, l);
  clearInterval(l.timer);
  if (enabled) {
    void run(deviceId);
    // New photos taken while the app stays open.
    l.timer = setInterval(() => void run(deviceId), 60_000);
  }
  push(deviceId);
});

onPhoneGone((deviceId) => {
  const l = live.get(deviceId);
  if (l) clearInterval(l.timer);
  live.delete(deviceId);
});

// A device removed on the PC: forget what was saved from it (the files stay).
onRevoke((deviceId) => {
  delete state[deviceId];
  save();
});
