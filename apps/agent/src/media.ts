import { spawn, type ChildProcess } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, rmSync, statSync } from "node:fs";
import { readFile, stat } from "node:fs/promises";
import { join } from "node:path";
import { CACHE_DIR } from "./config.ts";
import { HttpError } from "./http.ts";
import { kindOf } from "./files.ts";
import { FFMPEG, FFPROBE } from "./platform.ts";

const THUMBS = join(CACHE_DIR, "thumbs");
const HLS = join(CACHE_DIR, "hls");
mkdirSync(THUMBS, { recursive: true });
mkdirSync(HLS, { recursive: true });

let ffmpegOk: boolean | null = null;
/** ffmpeg was installed or removed: check again at the next use. */
export const forgetFfmpeg = () => void (ffmpegOk = null);
export async function hasFfmpeg(): Promise<boolean> {
  if (ffmpegOk !== null) return ffmpegOk;
  ffmpegOk = await new Promise<boolean>((done) => {
    const p = spawn(FFMPEG, ["-version"], { windowsHide: true });
    p.on("error", () => done(false));
    p.on("exit", (code) => done(code === 0));
  });
  return ffmpegOk;
}

function run(cmd: string, args: string[], timeoutMs = 60_000): Promise<{ code: number; out: string; err: string }> {
  return new Promise((done, fail) => {
    const p = spawn(cmd, args, { windowsHide: true });
    let out = "";
    let err = "";
    p.stdout.on("data", (d) => (out += d));
    p.stderr.on("data", (d) => (err += d));
    const t = setTimeout(() => p.kill("SIGKILL"), timeoutMs);
    p.on("error", (e) => {
      clearTimeout(t);
      fail(e);
    });
    p.on("exit", (code) => {
      clearTimeout(t);
      done({ code: code ?? -1, out, err });
    });
  });
}

async function keyOf(abs: string, extra = ""): Promise<string> {
  const s = await stat(abs);
  return createHash("sha1").update(`${abs}|${s.size}|${s.mtimeMs}|${extra}`).digest("hex").slice(0, 20);
}

// ---------- probing ----------

export type VideoInfo = {
  duration: number;
  container: string;
  vcodec: string | null;
  acodec: string | null;
  width: number;
  height: number;
  pixFmt: string | null;
};

const probeCache = new Map<string, VideoInfo>();

export async function probe(abs: string): Promise<VideoInfo> {
  const key = await keyOf(abs);
  const hit = probeCache.get(key);
  if (hit) return hit;
  if (!(await hasFfmpeg())) throw new HttpError(501, "Ce PC n'a pas ffmpeg : ajoute-le dans Dualo sur le PC, Réglages › Composants");
  const r = await run(FFPROBE, ["-v", "error", "-print_format", "json", "-show_streams", "-show_format", abs], 45_000);
  if (r.code !== 0) throw new HttpError(422, "Vidéo illisible");
  const j = JSON.parse(r.out);
  const v = j.streams?.find((s: { codec_type: string }) => s.codec_type === "video");
  const a = j.streams?.find((s: { codec_type: string }) => s.codec_type === "audio");
  const info: VideoInfo = {
    duration: Number(j.format?.duration) || 0,
    container: String(j.format?.format_name ?? ""),
    vcodec: v?.codec_name ?? null,
    acodec: a?.codec_name ?? null,
    width: v?.width ?? 0,
    height: v?.height ?? 0,
    pixFmt: v?.pix_fmt ?? null,
  };
  probeCache.set(key, info);
  return info;
}

/** Can a browser play the original file directly (with Range requests)? */
export function playableDirectly(info: VideoInfo): boolean {
  const mp4Like = /mp4|mov|m4a|3gp/.test(info.container);
  const video = info.vcodec === "h264" || info.vcodec === "hevc";
  const audio = info.acodec === null || ["aac", "mp3", "alac"].includes(info.acodec);
  return mp4Like && video && audio;
}

// ---------- thumbnails ----------

const thumbJobs = new Map<string, Promise<string>>();
let running = 0;
const waiting: (() => void)[] = [];
async function slot<T>(fn: () => Promise<T>): Promise<T> {
  if (running >= 3) await new Promise<void>((r) => waiting.push(r));
  running++;
  try {
    return await fn();
  } finally {
    running--;
    waiting.shift()?.();
  }
}

export async function thumbnail(abs: string): Promise<string> {
  const key = await keyOf(abs, "t2");
  const out = join(THUMBS, `${key}.jpg`);
  if (existsSync(out)) return out;
  const pending = thumbJobs.get(key);
  if (pending) return pending;
  const job = (async () => {
    if (!(await hasFfmpeg())) throw new HttpError(501, "ffmpeg absent");
    const vf = "scale=400:400:force_original_aspect_ratio=increase,crop=400:400";
    const isVideo = kindOf(abs) === "video";
    const attempt = (seek: string | null) =>
      run(FFMPEG, [
        "-hide_banner", "-loglevel", "error", "-y",
        ...(seek ? ["-ss", seek] : []),
        "-i", abs, "-frames:v", "1", "-vf", vf, "-q:v", "5", out,
      ], 30_000);
    await slot(async () => {
      let r = await attempt(isVideo ? "3" : null);
      if ((r.code !== 0 || !existsSync(out)) && isVideo) r = await attempt(null);
      if (r.code !== 0 || !existsSync(out)) throw new HttpError(422, "Aperçu impossible");
    });
    return out;
  })();
  thumbJobs.set(key, job);
  try {
    return await job;
  } finally {
    thumbJobs.delete(key);
  }
}

// ---------- HLS transcoding (for formats browsers can't play) ----------

type Session = { dir: string; proc: ChildProcess | null; lastAccess: number; done: boolean };
const sessions = new Map<string, Session>();

export function hlsDir(key: string): string {
  if (!/^[a-f0-9]{20}$/.test(key)) throw new HttpError(400, "Clé invalide");
  const s = sessions.get(key);
  if (s) s.lastAccess = Date.now();
  return join(HLS, key);
}

async function waitForPlaylist(dir: string, timeoutMs: number): Promise<void> {
  const file = join(dir, "index.m3u8");
  const until = Date.now() + timeoutMs;
  while (Date.now() < until) {
    try {
      const txt = await readFile(file, "utf8");
      if (txt.includes("#EXTINF")) return;
    } catch {
      /* not yet */
    }
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new HttpError(504, "La conversion de la vidéo met trop de temps à démarrer");
}

export async function startHls(abs: string): Promise<string> {
  const key = await keyOf(abs, "hls1");
  const dir = join(HLS, key);
  const existing = sessions.get(key);
  if (existing) {
    existing.lastAccess = Date.now();
    await waitForPlaylist(dir, 30_000);
    return key;
  }
  // Finished conversion from an earlier session: reuse it.
  try {
    const txt = await readFile(join(dir, "index.m3u8"), "utf8");
    if (txt.includes("#EXT-X-ENDLIST")) {
      sessions.set(key, { dir, proc: null, lastAccess: Date.now(), done: true });
      return key;
    }
  } catch {
    /* fresh */
  }
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });

  const info = await probe(abs);
  const copyVideo = info.vcodec === "h264" && (info.pixFmt === "yuv420p" || info.pixFmt === "yuvj420p");
  const video = copyVideo
    ? ["-c:v", "copy"]
    : ["-c:v", "libx264", "-preset", "veryfast", "-crf", "22", "-pix_fmt", "yuv420p",
       "-profile:v", "high", "-level", "4.1", "-vf", "scale=-2:'min(1080,ih)'"];
  const args = [
    "-hide_banner", "-loglevel", "error", "-y", "-i", abs,
    "-map", "0:v:0", "-map", "0:a:0?",
    ...video,
    "-c:a", "aac", "-ac", "2", "-b:a", "160k",
    "-f", "hls", "-hls_time", "6", "-hls_list_size", "0", "-hls_playlist_type", "event",
    "-hls_segment_filename", join(dir, "seg%05d.ts"), join(dir, "index.m3u8"),
  ];
  const proc = spawn(FFMPEG, args, { windowsHide: true });
  const session: Session = { dir, proc, lastAccess: Date.now(), done: false };
  sessions.set(key, session);
  let errText = "";
  proc.stderr.on("data", (d) => (errText = (errText + d).slice(-2000)));
  proc.on("exit", (code) => {
    session.proc = null;
    session.done = code === 0;
    if (code !== 0 && code !== null) console.error(`[hls] ffmpeg a échoué (${code}) : ${errText.trim()}`);
  });
  await waitForPlaylist(dir, 30_000);
  return key;
}

// Stop conversions nobody is watching; clean old cache entries.
setInterval(() => {
  const now = Date.now();
  for (const [key, s] of sessions) {
    if (now - s.lastAccess < 90_000) continue;
    if (s.proc) {
      s.proc.kill("SIGKILL");
      rmSync(s.dir, { recursive: true, force: true });
    }
    sessions.delete(key);
  }
}, 15_000).unref();

export function cleanCache(): void {
  const dayAgo = Date.now() - 24 * 3600_000;
  for (const name of readdirSync(HLS)) {
    const p = join(HLS, name);
    try {
      if (statSync(p).mtimeMs < dayAgo) rmSync(p, { recursive: true, force: true });
    } catch {
      /* ignore */
    }
  }
}

export function stopAllTranscodes(): void {
  for (const s of sessions.values()) s.proc?.kill("SIGKILL");
}
