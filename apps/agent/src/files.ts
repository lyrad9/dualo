import { createReadStream } from "node:fs";
import { readdir, stat } from "node:fs/promises";
import type { IncomingMessage, ServerResponse } from "node:http";
import { extname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { loadConfig, type Root } from "./config.ts";
import { HttpError } from "./http.ts";
import { OS_NAME } from "./platform.ts";

export type Kind = "folder" | "image" | "video" | "audio" | "document" | "archive" | "code" | "other";
export type Entry = { name: string; path: string; kind: Kind; size: number; mtime: number; ext: string };

const KINDS: Record<string, Kind> = {};
const add = (k: Kind, exts: string) => exts.split(" ").forEach((e) => (KINDS[e] = k));
add("image", "jpg jpeg png gif webp bmp svg heic heif avif tif tiff ico");
add("video", "mp4 m4v mov mkv avi webm wmv flv mpg mpeg ts m2ts 3gp ogv");
add("audio", "mp3 m4a aac wav flac ogg opus wma");
add("document", "pdf doc docx xls xlsx ppt pptx odt ods txt md rtf csv epub");
add("archive", "zip rar 7z tar gz bz2 xz iso");
add("code", "js ts tsx jsx json html css py java c cpp cs go rs php rb sh ps1 yml yaml xml sql");

export function kindOf(name: string): Kind {
  return KINDS[extname(name).slice(1).toLowerCase()] ?? "other";
}

const MIME: Record<string, string> = {
  jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", gif: "image/gif", webp: "image/webp",
  bmp: "image/bmp", svg: "image/svg+xml", heic: "image/heic", heif: "image/heif", avif: "image/avif", ico: "image/x-icon",
  mp4: "video/mp4", m4v: "video/mp4", mov: "video/quicktime", webm: "video/webm", mkv: "video/x-matroska",
  avi: "video/x-msvideo", ts: "video/mp2t", "3gp": "video/3gpp", ogv: "video/ogg",
  mp3: "audio/mpeg", m4a: "audio/mp4", aac: "audio/aac", wav: "audio/wav", flac: "audio/flac", ogg: "audio/ogg", opus: "audio/opus",
  pdf: "application/pdf", txt: "text/plain; charset=utf-8", md: "text/plain; charset=utf-8", csv: "text/csv; charset=utf-8",
  json: "application/json", html: "text/plain; charset=utf-8", zip: "application/zip",
  css: "text/css", js: "text/javascript", webmanifest: "application/manifest+json", woff2: "font/woff2",
};
export function mimeOf(name: string): string {
  return MIME[extname(name).slice(1).toLowerCase()] ?? "application/octet-stream";
}

export function findRoot(id: string | null): Root {
  const root = loadConfig().roots.find((r) => r.id === id);
  if (!root) throw new HttpError(404, "Dossier partagé introuvable");
  return root;
}

/** Resolve a path inside a shared root; refuses anything that escapes it. */
export function safePath(root: Root, rel: string | null): string {
  const clean = (rel ?? "").replace(/\\/g, "/").replace(/^\/+/, "");
  const abs = resolve(root.path, clean);
  const r = relative(root.path, abs);
  if (r.startsWith("..") || isAbsolute(r)) throw new HttpError(403, "Chemin interdit");
  return abs;
}

export function relPath(root: Root, abs: string): string {
  return relative(root.path, abs).split(sep).join("/");
}

const HIDDEN = /^(desktop\.ini|thumbs\.db|\$recycle\.bin|system volume information|\..*)$/i;

export async function listDir(root: Root, rel: string | null): Promise<Entry[]> {
  const dir = safePath(root, rel);
  let names;
  try {
    names = await readdir(dir, { withFileTypes: true });
  } catch (e) {
    const code = (e as NodeJS.ErrnoException).code;
    if (code === "ENOENT") throw new HttpError(404, "Dossier introuvable");
    if (code === "ENOTDIR") throw new HttpError(400, "Ce n'est pas un dossier");
    if (code === "EPERM" || code === "EACCES") throw new HttpError(403, `Accès refusé par ${OS_NAME}`);
    throw e;
  }
  const entries = await Promise.all(
    names
      .filter((d) => !HIDDEN.test(d.name) && (d.isDirectory() || d.isFile() || d.isSymbolicLink()))
      .map(async (d): Promise<Entry | null> => {
        const abs = join(dir, d.name);
        try {
          const s = await stat(abs);
          const folder = s.isDirectory();
          return {
            name: d.name,
            path: relPath(root, abs),
            kind: folder ? "folder" : kindOf(d.name),
            size: folder ? 0 : s.size,
            mtime: s.mtimeMs,
            ext: folder ? "" : extname(d.name).slice(1).toLowerCase(),
          };
        } catch {
          return null; // broken link, locked system file…
        }
      }),
  );
  return entries.filter((e): e is Entry => e !== null);
}

/** Serve a file with HTTP Range support (needed by iOS Safari for video). */
export async function serveFile(
  req: IncomingMessage,
  res: ServerResponse,
  abs: string,
  opts: { download?: boolean; name?: string; cache?: string; type?: string } = {},
): Promise<void> {
  let s;
  try {
    s = await stat(abs);
  } catch {
    throw new HttpError(404, "Fichier introuvable");
  }
  if (!s.isFile()) throw new HttpError(400, "Ce n'est pas un fichier");
  const name = opts.name ?? abs.split(sep).pop()!;
  const etag = `"${s.size.toString(36)}-${Math.floor(s.mtimeMs).toString(36)}"`;
  const headers: Record<string, string | number> = {
    "content-type": opts.type ?? mimeOf(name),
    "accept-ranges": "bytes",
    etag,
    "last-modified": s.mtime.toUTCString(),
    "cache-control": opts.cache ?? "private, max-age=0, must-revalidate",
    "x-content-type-options": "nosniff",
  };
  if (opts.download) {
    headers["content-disposition"] = `attachment; filename*=UTF-8''${encodeURIComponent(name)}`;
  }
  if (req.headers["if-none-match"] === etag) {
    res.writeHead(304, headers);
    res.end();
    return;
  }
  const range = req.headers.range;
  let start = 0;
  let end = s.size - 1;
  let status = 200;
  if (range && s.size > 0) {
    const m = /^bytes=(\d*)-(\d*)$/.exec(range);
    if (!m || (m[1] === "" && m[2] === "")) {
      res.writeHead(416, { "content-range": `bytes */${s.size}` });
      res.end();
      return;
    }
    if (m[1] === "") {
      start = Math.max(0, s.size - Number(m[2]));
    } else {
      start = Number(m[1]);
      if (m[2] !== "") end = Math.min(Number(m[2]), s.size - 1);
    }
    if (start > end || start >= s.size) {
      res.writeHead(416, { "content-range": `bytes */${s.size}` });
      res.end();
      return;
    }
    status = 206;
    headers["content-range"] = `bytes ${start}-${end}/${s.size}`;
  }
  headers["content-length"] = s.size === 0 ? 0 : end - start + 1;
  res.writeHead(status, headers);
  if (req.method === "HEAD" || s.size === 0) {
    res.end();
    return;
  }
  const stream = createReadStream(abs, { start, end });
  stream.on("error", () => res.destroy());
  res.on("close", () => stream.destroy());
  stream.pipe(res);
}
