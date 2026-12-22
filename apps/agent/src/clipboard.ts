import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, statSync } from "node:fs";
import { rm, writeFile } from "node:fs/promises";
import { basename, extname, join } from "node:path";
import { CACHE_DIR, FOLDERS, loadConfig } from "./config.ts";
import { FFMPEG, IS_MAC, IS_WIN } from "./platform.ts";
import { listDevices } from "./devices.ts";
import { notify, plural } from "./notify.ts";
import { broadcast, onPhoneClip, phoneStatus } from "./phone.ts";
import { query } from "./remote.ts";
import { cleanName } from "./upload.ts";
import { record } from "./history.ts";

/**
 * Shared clipboard, without opening anything:
 * - PC → phones: Ctrl+C on text, a screenshot (image) or files in Explorer is noticed within a
 *   second (clipboard sequence number) and pushed to the connected phones. Text and images go
 *   into the phone's clipboard; files are sent to the phone (photos/videos land in Photos).
 * - phones → PC: text or an image goes into the PC clipboard, any other file is saved in
 *   Downloads\Dualo and put in the clipboard as a file, so Ctrl+V pastes it in Explorer.
 */

const MAX_TEXT = 100_000;
const MAX_FILES_BYTES = 1024 * 1024 * 1024; // files sent on Ctrl+C: 1 GB at most
const CLIP_DIR = join(CACHE_DIR, "clip");
const INBOX = join(FOLDERS.downloads, "Dualo");
/** How to paste, as written on this computer's keyboard. */
const PASTE = IS_MAC ? "⌘V" : "Ctrl+V";
mkdirSync(CLIP_DIR, { recursive: true });

export type ClipKind = "none" | "text" | "image" | "files";
type Current = { kind: ClipKind; text: string; image: string; files: { name: string; size: number }[]; changedAt: number; from: string };
let current: Current = { kind: "none", text: "", image: "", files: [], changedAt: 0, from: "pc" };
let lastSeq = -1;
let ignoreSeq = -1; // the sequence number after our own writes
let polling = false;

/** Files offered to the phones for the latest Ctrl+C (served by /api/clipboard/file/<id>). */
const offered = new Map<string, string>();
const images = new Map<string, string>(); // id → png on disk

const enabled = () => loadConfig().clipboard !== false;

export function clipboardState() {
  return { enabled: enabled(), ...current };
}

/** A PC file a phone may download once (send from the explorer): served like clipboard files. */
const shared = new Map<string, string>();
export function offerFile(path: string): string {
  const id = randomUUID();
  shared.set(id, path);
  while (shared.size > 200) shared.delete(shared.keys().next().value!);
  return id;
}

export function clipFile(id: string): string | null {
  return offered.get(id) ?? images.get(id) ?? shared.get(id) ?? null;
}

function b64(s: string) {
  return Buffer.from(s, "utf8").toString("base64");
}

async function afterWrite() {
  const line = await query("clipseq", "clipseq ", 3000);
  const n = Number(line.slice(8));
  if (Number.isFinite(n)) ignoreSeq = lastSeq = n;
}

// ---------- reading the PC clipboard ----------

type Raw = { kind: ClipKind; seq: number; text?: string; file?: string; files?: string[]; error?: string };

async function readPc(): Promise<Raw | null> {
  const line = await query("clipread " + b64(CLIP_DIR), "clipdata ", 8000);
  if (!line) return null;
  try {
    const r = JSON.parse(line.slice(9)) as Raw;
    if (r.files && !Array.isArray(r.files)) r.files = [String(r.files)];
    return r;
  } catch {
    return null;
  }
}

/** Keep the clip folder small: only the newest images. */
function pruneImages() {
  const keep = new Set([...images.values()]);
  for (const f of readdirSync(CLIP_DIR)) {
    const p = join(CLIP_DIR, f);
    if (!keep.has(p)) void rm(p, { force: true });
  }
}

function rememberImage(file: string): string {
  const id = randomUUID();
  images.set(id, file);
  while (images.size > 5) images.delete(images.keys().next().value!);
  pruneImages();
  return id;
}

/** For the web page: refresh from the PC now. */
export async function refreshPcClipboard(): Promise<void> {
  const r = await readPc();
  if (r) apply(r, "pc", false);
}

function apply(r: Raw, from: string, push: boolean) {
  lastSeq = r.seq;
  if (r.kind === "text") {
    const text = Buffer.from(r.text ?? "", "base64").toString("utf8").slice(0, MAX_TEXT);
    if (current.kind === "text" && text === current.text) return;
    current = { kind: "text", text, image: "", files: [], changedAt: Date.now(), from };
    if (push && text.trim()) broadcast({ type: "clip", kind: "text", text, from: loadConfig().deviceName });
  } else if (r.kind === "image" && r.file) {
    const id = rememberImage(r.file);
    current = { kind: "image", text: "", image: id, files: [], changedAt: Date.now(), from };
    if (push) broadcast({ type: "clip", kind: "image", url: `/api/clipboard/file/${id}`, from: loadConfig().deviceName });
  } else if (r.kind === "files" && r.files?.length) {
    const files = r.files.filter((f) => existsSync(f) && statSync(f).isFile());
    current = { kind: "files", text: "", image: "", files: files.map((f) => ({ name: basename(f), size: statSync(f).size })), changedAt: Date.now(), from };
    if (push) void sendFiles(files, r.files.length - files.length);
  }
}

/** Ctrl+C on files in Explorer: send them to every connected phone. */
async function sendFiles(files: string[], folders: number) {
  const total = files.reduce((n, f) => n + statSync(f).size, 0);
  if (folders && !files.length) {
    notify({ to: "pc", kind: "info", title: "Dossiers non envoyés", body: "Le presse-papiers partagé envoie les fichiers, pas les dossiers." });
    return;
  }
  if (total > MAX_FILES_BYTES) {
    notify({ to: "pc", kind: "info", title: "Trop lourd pour le presse-papiers", body: "Plus de 1 Go : envoie ces fichiers avec Dualo › Fichiers › Envoyer." });
    return;
  }
  offered.clear();
  const ids = files.map((f) => {
    const id = randomUUID();
    offered.set(id, f);
    return id;
  });
  // Ctrl+C on files: like any clipboard, nothing is saved on the phone. A single picture goes
  // straight into the phone's clipboard; documents (and several files) are offered in the app's
  // clipboard card, where iOS's share sheet can copy, open or send them.
  const isImage = (f: string) => /\.(png|jpe?g|gif|bmp|webp)$/i.test(f);
  const from = loadConfig().deviceName;
  if (files.length === 1 && isImage(files[0])) {
    broadcast({ type: "clip", kind: "image", url: `/api/clipboard/file/${ids[0]}`, from });
  } else {
    broadcast({
      type: "clip",
      kind: "files",
      from,
      files: files.map((f, i) => ({ url: `/api/clipboard/file/${ids[i]}`, name: basename(f), size: statSync(f).size })),
    });
  }
  for (const phone of phoneStatus().phones) {
    for (const f of files) record({ dir: "to-phone", via: "clipboard", name: basename(f), size: statSync(f).size, device: phone.deviceId, deviceName: phone.name, path: f });
  }
}

async function tick() {
  if (polling || !enabled() || !phoneStatus().phones.length) return;
  polling = true;
  try {
    const line = await query("clipseq", "clipseq ", 3000);
    const seq = Number(line.slice(8));
    if (!line || !Number.isFinite(seq)) return;
    if (lastSeq === -1) {
      lastSeq = seq; // first look: don't push what was already there
      return;
    }
    if (seq === lastSeq || seq === ignoreSeq) return;
    // Windows bumps the number several times while an app writes: let it settle.
    await new Promise((r) => setTimeout(r, 250));
    const r = await readPc();
    if (r && r.seq !== ignoreSeq) apply(r, "pc", true);
    else if (r) lastSeq = r.seq;
  } finally {
    polling = false;
  }
}

// ---------- writing the PC clipboard (from a phone) ----------

const sniff = (b: Buffer): string | null => {
  if (b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return ".png";
  if (b[0] === 0xff && b[1] === 0xd8) return ".jpg";
  if (b.subarray(0, 4).toString("latin1") === "GIF8") return ".gif";
  if (b.subarray(4, 12).toString("latin1").match(/^ftyp(heic|heix|mif1|hevc)/)) return ".heic";
  if (b.subarray(0, 4).toString("latin1") === "%PDF") return ".pdf";
  if (b.subarray(4, 8).toString("latin1") === "ftyp") return ".mp4";
  return null;
};
const IMAGE_EXT = new Set([".png", ".jpg", ".jpeg", ".gif", ".bmp", ".heic", ".heif", ".webp"]);
const EXT_OF: Record<string, string> = {
  "image/png": ".png", "image/jpeg": ".jpg", "image/gif": ".gif", "image/heic": ".heic", "image/webp": ".webp",
  "application/pdf": ".pdf", "video/mp4": ".mp4", "video/quicktime": ".mov",
};

function looksLikeText(b: Buffer) {
  if (b.length > 2_000_000 || b.includes(0)) return false;
  return !Buffer.from(b.toString("utf8"), "utf8").equals(b) ? false : true;
}

/** Write text into the PC clipboard. */
export async function setPcText(text: string, from: string): Promise<void> {
  const t = text.slice(0, MAX_TEXT);
  current = { kind: "text", text: t, image: "", files: [], changedAt: Date.now(), from };
  await query("clipset " + b64(t), "clipset", 5000);
  await afterWrite();
}

async function toPng(file: string): Promise<string | null> {
  const out = file.replace(/\.[^.]+$/, "") + "-conv.png";
  return new Promise((done) => {
    const p = spawn(FFMPEG, ["-hide_banner", "-loglevel", "error", "-y", "-i", file, "-frames:v", "1", out], { windowsHide: true });
    p.on("exit", (code) => done(code === 0 && existsSync(out) ? out : null));
    p.on("error", () => done(null));
  });
}

/**
 * Something sent by a phone (the app, or the iPhone "Back Tap" shortcut).
 * Returns what it became on the PC.
 */
export async function receiveFromPhone(body: Buffer, contentType: string, name: string, from: string, deviceId = ""): Promise<{ kind: ClipKind; file?: string }> {
  const type = contentType.split(";")[0].trim().toLowerCase();
  if (type.startsWith("text/") || ((!type || type === "application/octet-stream") && !sniff(body) && looksLikeText(body))) {
    const text = body.toString("utf8");
    if (!text.trim()) throw new Error("Presse-papiers vide");
    await setPcText(text, from);
    notify({ to: "pc", kind: "device", title: `Copié depuis ${from}`, body: text.length > 80 ? text.slice(0, 80) + "…" : text });
    return { kind: "text" };
  }
  const ext = (name && extname(name).toLowerCase()) || EXT_OF[type] || sniff(body) || ".bin";
  const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-");
  let clean = `${from} ${stamp}${ext}`;
  try {
    if (name) clean = cleanName(name);
  } catch {
    /* odd name from the phone: keep the generated one */
  }

  if (IMAGE_EXT.has(ext)) {
    const tmp = join(CLIP_DIR, `in-${Date.now()}${ext}`);
    await writeFile(tmp, body);
    let png: string | null = ext === ".heic" || ext === ".heif" || ext === ".webp" ? await toPng(tmp) : tmp;
    if (png) {
      const r = await query("clipsetimg " + b64(png), "clipset", 10_000);
      if (r === "clipset ok") {
        await afterWrite();
        const id = rememberImage(png);
        current = { kind: "image", text: "", image: id, files: [], changedAt: Date.now(), from };
        notify({ to: "pc", kind: "device", title: `Image copiée depuis ${from}`, body: `${PASTE} pour la coller.` });
        record({ dir: "to-pc", via: "clipboard", name: `Image de ${from}.png`, size: body.length, device: deviceId, deviceName: from });
        return { kind: "image" };
      }
    }
    png = null; // could not decode: keep it as a file below
  }

  mkdirSync(INBOX, { recursive: true });
  let out = join(INBOX, clean);
  for (let i = 2; existsSync(out); i++) out = join(INBOX, `${clean.slice(0, clean.length - extname(clean).length)} (${i})${extname(clean)}`);
  await writeFile(out, body);
  await query("clipsetfiles " + b64(out), "clipset", 5000);
  await afterWrite();
  current = { kind: "files", text: "", image: "", files: [{ name: basename(out), size: body.length }], changedAt: Date.now(), from };
  notify({ to: "pc", kind: "file", title: `Fichier copié depuis ${from}`, body: `${basename(out)} : ${PASTE} dans ${IS_WIN ? "l'Explorateur" : IS_MAC ? "le Finder" : "tes fichiers"} pour le coller (aussi dans Téléchargements › Dualo).` });
  record({ dir: "to-pc", via: "clipboard", name: basename(out), size: body.length, device: deviceId, deviceName: from, path: out });
  return { kind: "files", file: out };
}

export function startClipboard(): void {
  setInterval(() => void tick(), 700).unref();
  // Text sent over the phone's live connection.
  onPhoneClip((text, deviceId) => {
    if (!enabled() || !text.trim() || (current.kind === "text" && text === current.text)) return;
    const name = listDevices().find((d) => d.id === deviceId)?.name ?? "Téléphone";
    void setPcText(text, name).then(() => {
      broadcast({ type: "clip", kind: "text", text: text.slice(0, MAX_TEXT), from: name }, deviceId);
      notify({ to: "pc", kind: "device", title: `Copié depuis ${name}`, body: text.length > 80 ? text.slice(0, 80) + "…" : text });
    });
  });
}
