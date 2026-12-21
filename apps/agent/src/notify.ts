import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { CACHE_DIR } from "./config.ts";

/**
 * Dualo's notification feed. Every event worth telling someone about becomes a note,
 * addressed to the PC (shown in the PC interface and as a Windows notification by the
 * tray icon) or to the phones (pushed live to open apps, kept in their Notifications tab).
 */

export type NoteKind = "file" | "pair" | "remote" | "device" | "windows" | "iphone" | "info";
export type Note = {
  id: number;
  at: number;
  to: "pc" | "phone";
  kind: NoteKind;
  title: string;
  body: string;
  /** Windows notifications: the app that sent it (Outlook, Teams…). */
  app?: string;
  /** Device the event is about (name as set on the PC). */
  device?: string;
  /** Page of the Dualo interface to open (hash route). */
  link?: string;
};

const FILE = join(CACHE_DIR, "notifications.json");
const MAX = 300;
let notes: Note[] = [];
let lastId = 0;
const read: Record<Note["to"], number> = { pc: 0, phone: 0 };

try {
  if (existsSync(FILE)) {
    const saved = JSON.parse(readFileSync(FILE, "utf8"));
    notes = saved.notes ?? [];
    Object.assign(read, saved.read ?? {});
    lastId = notes.reduce((m, n) => Math.max(m, n.id), 0);
  }
} catch {
  /* start fresh */
}

let saveTimer: NodeJS.Timeout | null = null;
function persist() {
  saveTimer ??= setTimeout(() => {
    saveTimer = null;
    try {
      writeFileSync(FILE + ".tmp", JSON.stringify({ notes, read }));
      renameSync(FILE + ".tmp", FILE);
    } catch {
      /* cache folder gone: keep in memory */
    }
  }, 1000);
}

const listeners = new Set<(n: Note) => void>();
/** Live subscribers (the phone connections push notes as they come). */
export function onNote(fn: (n: Note) => void): void {
  listeners.add(fn);
}

export function notify(n: Omit<Note, "id" | "at">): Note {
  const note: Note = { ...n, id: ++lastId, at: Date.now() };
  notes.push(note);
  if (notes.length > MAX) notes = notes.slice(-MAX);
  persist();
  listeners.forEach((fn) => fn(note));
  return note;
}

export function feed(to: Note["to"], since = 0): { notes: Note[]; unread: number; readUpTo: number } {
  const mine = notes.filter((n) => n.to === to);
  return {
    notes: mine.filter((n) => n.id > since).slice(-100).reverse(),
    unread: mine.filter((n) => n.id > read[to]).length,
    readUpTo: read[to],
  };
}

export function markRead(to: Note["to"], upTo?: number): void {
  read[to] = Math.max(read[to], upTo ?? lastId);
  persist();
}

export function clearFeed(to: Note["to"]): void {
  notes = notes.filter((n) => n.to !== to);
  persist();
}

export const plural = (n: number, one: string, many: string) => `${n} ${n > 1 ? many : one}`;
