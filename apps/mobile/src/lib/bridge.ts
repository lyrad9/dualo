import { Directory, File, FileMode, Paths, type FileHandle } from "expo-file-system";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import * as Media from "expo-media-library/legacy";
import * as VideoThumbnails from "expo-video-thumbnails";
import { receiveClipFiles, receiveClipImage, receiveClipText, sendPhoneClip } from "./clip";
import { showNote } from "./notes";
import { setBackupStatus, type BackupStatus } from "./backup";
import { startBattery, stopBattery } from "./battery";
import { ring } from "./ring";
import { describeDevice } from "./identity";
import { getPrefs, loadPrefs, onPrefs, setPrefs } from "./prefs";
import { locate, STRANGER, type Place } from "./locate";
import type { Pairing } from "./session";

/**
 * The phone side of Dualo. While the app is on screen it keeps a WebSocket open to
 * the agent on the PC and answers its requests: list the gallery or the app folder,
 * describe a file, read a byte range, make a preview, download a file sent by the PC.
 * Binary replies are framed as [uint32 request id][bytes].
 */

export type BridgeState = "idle" | "connecting" | "connected" | "offline";
type Listener = (s: BridgeState, detail: { error?: string; served: number; origin: string; away: boolean; found: boolean }) => void;

/** Everything the PC can see in "Fichiers de l'app" lives here. */
export function appFolder(): Directory {
  const dir = new Directory(Paths.document, "Dualo");
  if (!dir.exists) dir.create({ intermediates: true });
  return dir;
}
/** Files sent by the PC are temporary: deleted after this many days unless kept. */
export const INBOX_DAYS = 7;

/** Kept files (moved out of the temporary inbox by "Garder"). */
export function keptFolder(): Directory {
  const dir = new Directory(appFolder(), "Gardés");
  if (!dir.exists) dir.create({ intermediates: true });
  return dir;
}

/** Days left before a received file is deleted (from its arrival time). */
export function daysLeft(f: File): number {
  const at = f.modificationTime ?? Date.now();
  return Math.max(0, Math.ceil(INBOX_DAYS - (Date.now() - at) / 86_400_000));
}

/** Delete received files older than INBOX_DAYS (called when the app connects). */
export function purgeInbox(): void {
  try {
    for (const it of inboxFolder().list()) {
      if (it instanceof File && daysLeft(it) === 0) it.delete();
    }
  } catch {
    /* nothing to clean */
  }
}

/** Keep a received file: move it from the temporary inbox to Dualo › Gardés. */
export function keepFile(uri: string): void {
  const f = new File(uri);
  if (!f.exists) return;
  const target = uniqueFile(keptFolder(), f.name);
  f.move(target);
}

export function inboxFolder(): Directory {
  const dir = new Directory(appFolder(), "Reçus du PC");
  if (!dir.exists) dir.create({ intermediates: true });
  return dir;
}

const EXT_KIND: Record<string, string> = {};
const addKind = (k: string, exts: string) => exts.split(" ").forEach((e) => (EXT_KIND[e] = k));
addKind("image", "jpg jpeg png gif webp heic heif bmp tif tiff avif");
addKind("video", "mp4 m4v mov mkv avi webm 3gp");
addKind("audio", "mp3 m4a aac wav flac ogg opus");
addKind("document", "pdf doc docx xls xlsx ppt pptx txt md rtf csv pages numbers key epub");
addKind("archive", "zip rar 7z tar gz");
const kindOf = (name: string) => EXT_KIND[name.split(".").pop()?.toLowerCase() ?? ""] ?? "other";

type Resolved = { uri: string; name: string; kind: string; width?: number; height?: number; mtime: number };

function safeRel(rel: string): string {
  const clean = rel.replace(/\\/g, "/").replace(/^\/+/, "");
  if (clean.split("/").some((p) => p === ".." || p === ".")) throw new Error("Chemin interdit");
  return clean;
}

function fileAt(rel: string): File {
  const clean = safeRel(rel);
  return clean ? new File(appFolder(), ...clean.split("/")) : new File(appFolder(), "");
}

const resolved = new Map<string, Resolved>();
async function resolve(src: string): Promise<Resolved> {
  const hit = resolved.get(src);
  if (hit) return hit;
  let r: Resolved;
  if (src.startsWith("a:")) {
    const info = await Media.getAssetInfoAsync(src.slice(2), { shouldDownloadFromNetwork: true });
    if (!info.localUri) throw new Error("Fichier indisponible (iCloud ?)");
    r = {
      uri: info.localUri.split("#")[0],
      name: info.filename,
      kind: info.mediaType === "video" ? "video" : "image",
      width: info.width,
      height: info.height,
      mtime: info.modificationTime,
    };
  } else if (src.startsWith("f:")) {
    const f = fileAt(src.slice(2));
    if (!f.exists) throw new Error("Fichier introuvable");
    r = { uri: f.uri, name: f.name, kind: kindOf(f.name), mtime: f.modificationTime ?? 0 };
  } else {
    throw new Error("Source inconnue");
  }
  resolved.set(src, r);
  if (resolved.size > 500) resolved.delete(resolved.keys().next().value!);
  return r;
}

// Open file handles are reused for the sequential reads of a video stream.
const handles = new Map<string, { h: FileHandle; used: number }>();
function handleFor(src: string, uri: string): FileHandle {
  const cur = handles.get(src);
  if (cur) {
    cur.used = Date.now();
    return cur.h;
  }
  const h = new File(uri).open(FileMode.ReadOnly);
  handles.set(src, { h, used: Date.now() });
  return h;
}
function closeIdleHandles(all = false) {
  const now = Date.now();
  for (const [src, v] of handles) {
    if (all || now - v.used > 20_000) {
      try {
        v.h.close();
      } catch {
        /* already closed */
      }
      handles.delete(src);
    }
  }
}

async function jpegOf(r: Resolved, maxSide: number, quality: number): Promise<Uint8Array> {
  let source = r.uri;
  let w = r.width ?? 0;
  let h = r.height ?? 0;
  let temp: File | null = null;
  if (r.kind === "video") {
    const t = await VideoThumbnails.getThumbnailAsync(r.uri, { time: 1000, quality: 0.8 });
    source = t.uri;
    w = t.width;
    h = t.height;
    temp = new File(t.uri);
  }
  const ctx = ImageManipulator.manipulate(source);
  if (!w || !h || Math.max(w, h) > maxSide) {
    // Keep the aspect ratio: constrain the longest side (previews: the shortest one).
    const portrait = h > w;
    if (maxSide <= 600) ctx.resize(portrait ? { width: maxSide } : { height: maxSide });
    else ctx.resize(portrait ? { height: maxSide } : { width: maxSide });
  }
  const img = await ctx.renderAsync();
  const saved = await img.saveAsync({ compress: quality, format: SaveFormat.JPEG });
  const out = new File(saved.uri);
  const bytes = await out.bytes();
  try {
    out.delete();
    temp?.delete();
  } catch {
    /* temp files are cleaned by iOS anyway */
  }
  return bytes;
}

function uniqueFile(dir: Directory, name: string): File {
  const dot = name.lastIndexOf(".");
  const stem = dot > 0 ? name.slice(0, dot) : name;
  const ext = dot > 0 ? name.slice(dot) : "";
  let f = new File(dir, name);
  for (let i = 1; f.exists; i++) f = new File(dir, `${stem} (${i})${ext}`);
  return f;
}

/** Formats the Photos app accepts. */
const GALLERY_EXT = new Set(["jpg", "jpeg", "png", "heic", "heif", "gif", "webp", "mp4", "mov", "m4v"]);

/**
 * Photos and videos sent by the PC go into the Photos app, in a "Dualo" album, so they show
 * up in the gallery like any other picture. Other files (PDF, ZIP…) stay in Fichiers › Dualo.
 */
async function saveToGallery(file: File): Promise<boolean> {
  const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
  if (!getPrefs().saveToGallery || !GALLERY_EXT.has(ext)) return false;
  try {
    const perm = await Media.requestPermissionsAsync();
    if (!perm.granted) return false;
    const asset = await Media.createAssetAsync(file.uri);
    const album = await Media.getAlbumAsync("Dualo");
    if (album) await Media.addAssetsToAlbumAsync([asset], album, false);
    else await Media.createAlbumAsync("Dualo", asset, false);
    file.delete(); // now in Photos: no second copy in the app's folder
    return true;
  } catch {
    return false; // unsupported format, full storage…: the file stays in Fichiers › Dualo
  }
}

type Req = { id: number; op: string; [k: string]: unknown };

class Bridge {
  private ws: WebSocket | null = null;
  private pairing: Pairing | null = null;
  private state: BridgeState = "idle";
  private error: string | undefined;
  private served = 0;
  private retry = 0;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private sweeper: ReturnType<typeof setInterval> | null = null;
  private listeners = new Set<Listener>();
  private wanted = false;

  subscribe(fn: Listener): () => void {
    this.listeners.add(fn);
    fn(this.state, { error: this.error, served: this.served, origin: this.origin(), away: this.away, found: !!this.place });
    return () => this.listeners.delete(fn);
  }
  private emit(s: BridgeState, error?: string) {
    this.state = s;
    this.error = error;
    this.listeners.forEach((fn) => fn(s, { error, served: this.served, origin: this.origin(), away: this.away, found: !!this.place }));
  }

  /** Where the PC answers now (locate.ts): same network, this phone's hotspot, or the Internet. */
  private place: Place | null = null;
  private get away(): boolean {
    return this.place?.away === true;
  }
  origin(): string {
    return this.place?.origin ?? (this.pairing ? `http://${this.pairing.host}` : "");
  }
  private find() {
    const { remoteUrl, hosts } = getPrefs();
    return locate({ ...this.pairing!, hosts, remoteUrl });
  }
  private wsUrl(): string {
    const o = this.origin();
    return `${o.replace(/^http/, "ws")}/ws/phone?t=${encodeURIComponent(this.pairing!.token)}`;
  }

  start(p: Pairing) {
    purgeInbox();
    const changed = !this.pairing || this.pairing.host !== p.host || this.pairing.token !== p.token;
    this.pairing = p;
    this.wanted = true;
    if (changed) {
      this.place = null;
      this.round++;
      this.searching = false;
      this.ws?.close();
    }
    if (!this.ws) void this.connect();
    this.sweeper ??= setInterval(() => closeIdleHandles(), 10_000);
  }

  stop() {
    this.wanted = false;
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    this.round++;
    this.searching = false;
    this.ws?.close();
    this.ws = null;
    closeIdleHandles(true);
    if (this.sweeper) clearInterval(this.sweeper);
    this.sweeper = null;
    this.emit("idle");
  }

  private searching = false;
  private round = 0;
  private async connect() {
    if (!this.pairing || !this.wanted || this.searching) return;
    this.emit("connecting");
    // The network may have changed since last time: look for the PC again.
    this.searching = true;
    const mine = ++this.round;
    await loadPrefs;
    const place = await this.find();
    if (mine !== this.round) return;
    this.searching = false;
    if (!this.pairing || !this.wanted || this.ws) return;
    if (place === STRANGER) {
      this.emit("offline", "Dualo répond, mais il ne reconnaît plus ce téléphone. Relie-le à nouveau : Réglages, puis scanne le code du PC.");
      return this.later();
    }
    if (!place) {
      this.emit(
        "offline",
        getPrefs().remoteUrl
          ? "Le PC ne répond ni sur ce réseau, ni par Internet. Dualo est-il ouvert sur le PC, et l'accès hors domicile activé ?"
          : "Le PC ne répond pas sur ce réseau. Pour l'utiliser d'ailleurs : Réglages de Dualo sur le PC › Accès hors domicile.",
      );
      return this.later();
    }
    this.place = place;
    this.emit("connecting");
    const ws = new WebSocket(this.wsUrl());
    ws.binaryType = "arraybuffer";
    this.ws = ws;
    const slow = setTimeout(() => ws.close(), 12_000);
    ws.onopen = () => {
      clearTimeout(slow);
      this.retry = 0;
      const me = describeDevice();
      ws.send(JSON.stringify({ type: "hello", name: me.name, model: me.model, os: me.os, app: "1.0.0" }));
      this.sendBackupPrefs();
      void startBattery((m) => ws.readyState === WebSocket.OPEN && ws.send(JSON.stringify(m)));
      // Copied something on the iPhone while away? Send it to the PC.
      setTimeout(() => void this.syncClip(), 600);
      this.emit("connected");
    };
    ws.onmessage = (e) => {
      if (typeof e.data !== "string") return;
      let req: Req;
      try {
        req = JSON.parse(e.data);
      } catch {
        return;
      }
      // A notification from the PC (file sent, Windows notification…): show a banner.
      if ((req as unknown as { type?: string }).type === "note") {
        void showNote((req as unknown as { note: Parameters<typeof showNote>[0] }).note);
        return;
      }
      // The PC is looking for this iPhone.
      if ((req as unknown as { type?: string }).type === "ring") {
        void ring(String((req as unknown as { from?: string }).from ?? "Le PC"));
        return;
      }
      // The PC's Internet address (it changes when the PC's tunnel restarts): remember it.
      if ((req as unknown as { type?: string }).type === "tunnel") {
        const url = String((req as unknown as { url?: string }).url ?? "");
        const hosts = ((req as unknown as { hosts?: unknown[] }).hosts ?? []).map(String).filter((h) => /^[\d.]+:\d+$/.test(h)).slice(0, 8);
        const p = getPrefs();
        if ((url && url !== p.remoteUrl) || (hosts.length && hosts.join() !== p.hosts.join()))
          void setPrefs({ remoteUrl: url || p.remoteUrl, hosts: hosts.length ? hosts : p.hosts });
        return;
      }
      if ((req as unknown as { type?: string }).type === "backup-status") {
        setBackupStatus(req as unknown as BackupStatus);
        return;
      }
      // Text copied on the PC: put it in the iPhone's clipboard.
      if ((req as unknown as { type?: string }).type === "clip") {
        const c = req as unknown as { kind?: string; text?: string; url?: string; from?: string; files?: { url: string; name: string; size: number }[] };
        if (c.kind === "image" && c.url) void receiveClipImage(this.urlFor(c.url), String(c.from ?? "PC"));
        else if (c.kind === "files" && c.files?.length)
          void receiveClipFiles(c.files.map((f) => ({ ...f, url: this.urlFor(f.url) })), String(c.from ?? "PC"));
        else void receiveClipText(String(c.text ?? ""), String(c.from ?? "PC"));
        return;
      }
      void this.handle(ws, req);
    };
    ws.onerror = () => {};
    ws.onclose = (e) => {
      clearTimeout(slow);
      if (this.ws !== ws && this.ws) return; // replaced meanwhile
      this.ws = null;
      stopBattery();
      if (!this.wanted) return;
      if (e.code === 4001) {
        // Revoked on the PC: retrying is pointless until the iPhone is paired again.
        this.wanted = false;
        this.emit("offline", "Ce téléphone a été déconnecté depuis le PC. Rescanne le code pour le reconnecter.");
        return;
      }
      this.emit("offline", e.reason || "La connexion au PC s'est coupée.");
      this.later();
    };
  }
  private later() {
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.connect(), Math.min(15_000, 1000 * 2 ** this.retry++));
  }

  retryNow() {
    if (this.timer) clearTimeout(this.timer);
    this.retry = 0;
    if (!this.ws) void this.connect();
  }

  /** Tell the PC whether to back up new photos (sent on connect and when the setting changes). */
  sendBackupPrefs(): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    const p = getPrefs();
    this.ws.send(JSON.stringify({ type: "backup", enabled: p.backup, since: p.backupSince, videos: p.backupVideos }));
  }

  /** Full URL (with this iPhone's key) for a path on the PC. */
  urlFor(path: string): string {
    const p = this.pairing!;
    return `${this.origin()}${path}${path.includes("?") ? "&" : "?"}t=${encodeURIComponent(p.token)}`;
  }

  /**
   * The webcam page in the phone's browser: browsers only give the camera to https pages, so it
   * goes through the PC's Internet address, already logged in with this phone's key.
   */
  webcamUrl(): string | null {
    const remote = getPrefs().remoteUrl;
    if (!this.pairing || !remote) return null;
    return `${remote.replace(/\/$/, "")}/pair?token=${encodeURIComponent(this.pairing.token)}&next=${encodeURIComponent("cam.html")}`;
  }

  /** Where the webcam page sends its pictures when the phone and the PC have no direct way (cam.html). */
  relayUrl(): string | null {
    if (!this.pairing || !this.away) return null;
    return this.cameraUrl();
  }
  /** The same, wherever the PC answers now: on this network the app carries the pictures (webcam.tsx). */
  cameraUrl(): string | null {
    if (!this.pairing) return null;
    return `${this.origin().replace(/^http/, "ws")}/ws/camera?role=send&t=${encodeURIComponent(this.pairing.token)}`;
  }

  /** Where the Android app sends its screen (modules/dualo-screen). */
  screenUrl(): string | null {
    if (!this.pairing || !this.place) return null;
    return `${this.origin().replace(/^http/, "ws")}/ws/screen?t=${encodeURIComponent(this.pairing.token)}`;
  }

  /** Link for the iOS "Open on PC" shortcut (share sheet): POST a URL there. */
  openUrlShortcut(): string | null {
    return this.pairing ? this.urlFor("/api/openurl") : null;
  }

  /** Link for the iOS "Back Tap" shortcut: POST the clipboard there. */
  shortcutUrl(): string | null {
    return this.pairing ? this.urlFor("/api/clipboard") : null;
  }

  /** Send the iPhone clipboard to the PC (automatic on return, or forced by the button). */
  syncClip(force = false) {
    return sendPhoneClip(
      {
        text: (t) => this.sendClip(t),
        image: async (base64) => {
          if (!this.pairing) return false;
          const r = await fetch(this.urlFor("/api/clipboard"), {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ image: base64, type: "image/png" }),
          }).catch(() => null);
          return !!r?.ok;
        },
      },
      force,
    ).catch(() => "empty" as const);
  }

  /** Send text to the PC's clipboard. False when not connected. */
  sendClip(text: string): boolean {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return false;
    this.ws.send(JSON.stringify({ type: "clip", text }));
    return true;
  }

  private reply(ws: WebSocket, id: number, ok: boolean, data?: unknown, error?: string) {
    if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ id, ok, data, error }));
  }
  private replyBytes(ws: WebSocket, id: number, bytes: Uint8Array) {
    const frame = new Uint8Array(4 + bytes.length);
    new DataView(frame.buffer).setUint32(0, id);
    frame.set(bytes, 4);
    if (ws.readyState === WebSocket.OPEN) ws.send(frame.buffer);
    this.served++;
  }

  private async handle(ws: WebSocket, req: Req) {
    try {
      switch (req.op) {
        case "assets": {
          const perm = await Media.getPermissionsAsync();
          if (!perm.granted) throw new Error("Autorise l'accès aux photos dans l'app Dualo (onglet Partager)");
          const type = req.type as string;
          const page = await Media.getAssetsAsync({
            first: (req.first as number) || 60,
            after: (req.after as string) || undefined,
            mediaType: type === "photo" || type === "screenshot" ? "photo" : type === "video" ? "video" : ["photo", "video"],
            ...(type === "screenshot" ? { mediaSubtypes: ["screenshot" as const] } : {}),
            sortBy: [["creationTime", req.order === "asc"]],
          });
          return this.reply(ws, req.id, true, {
            total: page.totalCount,
            endCursor: page.endCursor,
            hasNextPage: page.hasNextPage,
            assets: page.assets.map((a) => ({
              src: `a:${a.id}`,
              name: a.filename,
              kind: a.mediaType === "video" ? "video" : "image",
              width: a.width,
              height: a.height,
              duration: a.duration,
              ctime: a.creationTime,
              mtime: a.modificationTime,
            })),
          });
        }
        case "files": {
          const rel = safeRel((req.path as string) ?? "");
          const dir = rel ? new Directory(appFolder(), ...rel.split("/")) : appFolder();
          if (!dir.exists) throw new Error("Dossier introuvable");
          const entries = dir.list().map((it) => {
            const path = rel ? `${rel}/${it.name}` : it.name;
            if (it instanceof Directory) return { name: it.name, path, kind: "folder", size: 0, mtime: 0 };
            return { name: it.name, path, kind: kindOf(it.name), size: it.size ?? 0, mtime: it.modificationTime ?? 0 };
          });
          return this.reply(ws, req.id, true, { path: rel, entries });
        }
        case "stat": {
          const r = await resolve(req.src as string);
          const f = new File(r.uri);
          return this.reply(ws, req.id, true, { size: f.size ?? 0, name: r.name, mtime: r.mtime });
        }
        case "read": {
          const src = req.src as string;
          const r = await resolve(src);
          const h = handleFor(src, r.uri);
          h.offset = req.start as number;
          return this.replyBytes(ws, req.id, await h.readBytes(req.length as number));
        }
        case "thumb":
          return this.replyBytes(ws, req.id, await jpegOf(await resolve(req.src as string), 400, 0.7));
        case "jpeg":
          return this.replyBytes(ws, req.id, await jpegOf(await resolve(req.src as string), 2560, 0.88));
        case "mkdir": {
          const rel = safeRel((req.path as string) ?? "");
          const parent = rel ? new Directory(appFolder(), ...rel.split("/")) : appFolder();
          const dir = new Directory(parent, req.name as string);
          if (dir.exists) throw new Error("Un dossier porte déjà ce nom");
          dir.create();
          return this.reply(ws, req.id, true, { ok: true });
        }
        case "rename": {
          const rel = safeRel(req.path as string);
          if (!rel) throw new Error("Impossible de renommer ce dossier");
          const parts = rel.split("/");
          const parent = parts.length > 1 ? new Directory(appFolder(), ...parts.slice(0, -1)) : appFolder();
          const name = req.name as string;
          if (new File(parent, name).exists || new Directory(parent, name).exists) throw new Error("Un élément porte déjà ce nom");
          const asDir = new Directory(parent, parts.at(-1)!);
          if (asDir.exists) asDir.rename(name);
          else {
            const f = new File(parent, parts.at(-1)!);
            if (!f.exists) throw new Error("Élément introuvable");
            f.rename(name);
          }
          resolved.clear();
          closeIdleHandles(true);
          return this.reply(ws, req.id, true, { name });
        }
        case "delete": {
          const srcs = req.srcs as string[];
          closeIdleHandles(true);
          const assets = srcs.filter((s) => s.startsWith("a:")).map((s) => s.slice(2));
          let removed = 0;
          for (const src of srcs.filter((s) => s.startsWith("f:"))) {
            const rel = safeRel(src.slice(2));
            if (!rel) continue;
            const parts = rel.split("/");
            const dir = new Directory(appFolder(), ...parts);
            const file = new File(appFolder(), ...parts);
            if (dir.exists) dir.delete();
            else if (file.exists) file.delete();
            else continue;
            removed++;
          }
          // iOS asks for confirmation on the iPhone; the photos go to "Supprimés récemment" for 30 days.
          if (assets.length) {
            const ok = await Media.deleteAssetsAsync(assets);
            if (!ok) throw new Error("Suppression refusée sur le téléphone");
            removed += assets.length;
          }
          resolved.clear();
          return this.reply(ws, req.id, true, { removed });
        }
        case "download": {
          const p = this.pairing!;
          const url = `${this.origin()}${req.url as string}?t=${encodeURIComponent(p.token)}`;
          const target = uniqueFile(inboxFolder(), req.name as string);
          await File.downloadFileAsync(url, target);
          const gallery = await saveToGallery(target);
          return this.reply(ws, req.id, true, { name: target.name, gallery });
        }
        default:
          throw new Error(`Opération inconnue : ${req.op}`);
      }
    } catch (e) {
      this.reply(ws, req.id, false, undefined, (e as Error).message || String(e));
    }
  }
}

export const bridge = new Bridge();

let lastBackupKey = "";
onPrefs(() => {
  const p = getPrefs();
  const key = `${p.backup}|${p.backupSince}|${p.backupVideos}`;
  if (key === lastBackupKey) return;
  lastBackupKey = key;
  bridge.sendBackupPrefs();
});
