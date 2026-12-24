import { appendFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { CONFIG_DIR } from "./config.ts";
import { lineOf } from "./devices.ts";
import { kindOf } from "./files.ts";

/**
 * History of everything that went between the PC and the devices: files sent, photos backed up,
 * clipboard files… One JSON line per transfer in %APPDATA%\Dualo\history.jsonl (newest last).
 */

export type Direction = "to-phone" | "to-pc";
export type Via = "send" | "upload" | "clipboard" | "backup" | "download";
export type Transfer = {
  id: number;
  at: number;
  dir: Direction;
  via: Via;
  name: string;
  size: number;
  kind: string;
  device: string; // device id
  deviceName: string;
  /** Where the file is on the PC (sent from, or saved to), when known. */
  path?: string;
};

const FILE = join(CONFIG_DIR, "history.jsonl");
const MAX = 5000;
let items: Transfer[] = [];
try {
  if (existsSync(FILE)) {
    items = readFileSync(FILE, "utf8")
      .split("\n")
      .filter(Boolean)
      .map((l) => {
        try {
          return JSON.parse(l) as Transfer;
        } catch {
          return null;
        }
      })
      .filter((x): x is Transfer => x !== null);
  }
} catch {
  items = [];
}
let nextId = (items.at(-1)?.id ?? 0) + 1;

export function record(t: Omit<Transfer, "id" | "at" | "kind"> & { at?: number }): void {
  const entry: Transfer = { id: nextId++, at: t.at ?? Date.now(), kind: kindOf(t.name), ...t };
  items.push(entry);
  try {
    if (items.length > MAX * 1.2) {
      items = items.slice(-MAX);
      writeFileSync(FILE, items.map((x) => JSON.stringify(x)).join("\n") + "\n");
    } else appendFileSync(FILE, JSON.stringify(entry) + "\n");
  } catch {
    /* read-only profile: keep it in memory */
  }
}

/** The same phone after a reinstall counts as one in the filter. */
const lineId = (id: string) => lineOf(id)?.id ?? id;

const fold = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

export function search(opts: { q?: string; dir?: string; device?: string; kind?: string; via?: string; before?: number; limit?: number }) {
  const q = fold(opts.q?.trim() ?? "");
  const words = q ? q.split(/\s+/) : [];
  const limit = Math.min(500, Math.max(1, opts.limit ?? 100));
  const matches: Transfer[] = [];
  let total = 0;
  let afterCursor = 0;
  for (let i = items.length - 1; i >= 0; i--) {
    const t = items[i];
    if (opts.dir && t.dir !== opts.dir) continue;
    if (opts.device && lineId(t.device) !== lineId(opts.device)) continue;
    if (opts.kind && opts.kind !== "all") {
      const k = ["archive", "code"].includes(t.kind) ? "other" : t.kind;
      if (k !== opts.kind) continue;
    }
    if (opts.via && t.via !== opts.via) continue;
    if (words.length) {
      const hay = fold(`${t.name} ${t.deviceName} ${t.path ?? ""}`);
      if (!words.every((w) => hay.includes(w))) continue;
    }
    total++;
    if (opts.before && t.id >= opts.before) continue;
    afterCursor++;
    if (matches.length < limit) matches.push(t);
  }
  // Devices that appear in the history (for the filter), newest first.
  const devices = new Map<string, string>();
  for (let i = items.length - 1; i >= 0; i--) {
    const id = lineId(items[i].device);
    if (!devices.has(id)) devices.set(id, lineOf(id)?.name ?? items[i].deviceName);
  }
  return {
    items: matches,
    total,
    more: afterCursor > matches.length,
    devices: [...devices].map(([id, name]) => ({ id, name })),
  };
}

export function getTransfer(id: number): Transfer | undefined {
  return items.find((t) => t.id === id);
}

export function clearHistory(): void {
  items = [];
  try {
    writeFileSync(FILE, "");
  } catch {
    /* ignore */
  }
}
