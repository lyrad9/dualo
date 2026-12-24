import busboy from "busboy";
import { randomUUID } from "node:crypto";
import { createWriteStream, existsSync, type WriteStream } from "node:fs";
import { copyFile, rename, rm, stat, statfs, utimes } from "node:fs/promises";
import type { IncomingMessage } from "node:http";
import { basename, extname, join } from "node:path";
import { HttpError } from "./http.ts";

/** "photo.jpg" → "photo (1).jpg" until the name is free. Never overwrite. */
function freeName(dir: string, name: string): string {
  const ext = extname(name);
  const stem = name.slice(0, name.length - ext.length);
  let candidate = name;
  for (let i = 1; existsSync(join(dir, candidate)); i++) candidate = `${stem} (${i})${ext}`;
  return candidate;
}

export function cleanName(raw: string): string {
  const name = basename(raw.replace(/\\/g, "/")).replace(/[<>:"/\\|?*\x00-\x1f]/g, "_").trim();
  if (!name || name === "." || name === ".." || /^\.+$/.test(name)) throw new HttpError(400, "Nom de fichier invalide");
  return name.slice(0, 200);
}

/** One at a time: two photos called "image.jpg" sent together must not take the same free name. */
let naming: Promise<unknown> = Promise.resolve();
function settle(tmp: string, dir: string, name: string): Promise<string> {
  const job = naming.then(async () => {
    const final = freeName(dir, name);
    await rename(tmp, join(dir, final));
    return final;
  });
  naming = job.catch(() => {});
  return job;
}

/** A file already fetched from the phone (in the cache): goes to dir, with its own date. Gives its path. */
export async function savePulled(cached: string, dir: string, name: string, mtime: number): Promise<string> {
  const tmp = join(dir, `.${randomUUID()}.part`);
  try {
    await copyFile(cached, tmp);
    if (mtime) await utimes(tmp, new Date(), new Date(mtime)).catch(() => {});
    const path = join(dir, await settle(tmp, dir, cleanName(name)));
    await rm(cached, { force: true });
    return path;
  } catch (e) {
    await rm(tmp, { force: true });
    throw e;
  }
}

const size = (n: number) => (n >= 1e9 ? `${(n / 1e9).toFixed(1).replace(".", ",")} Go` : `${Math.max(1, Math.round(n / 1e6))} Mo`);
const RESERVE = 50e6; // Windows itself needs a little

/** Refuses at once, with the reason, what the PC's disk cannot hold. */
export async function checkRoom(dir: string, bytes: number): Promise<void> {
  const s = await stat(dir).catch(() => null);
  if (!s?.isDirectory()) throw new HttpError(404, "Dossier de destination introuvable");
  const fs = await statfs(dir).catch(() => null);
  if (!fs || !Number.isFinite(bytes)) return;
  const free = fs.bavail * fs.bsize;
  if (bytes + RESERVE > free) throw new HttpError(507, `Le disque du PC est presque plein : il reste ${size(free)}. Libère de la place, ou choisis un dossier sur un autre disque.`);
}

function readable(e: unknown): unknown {
  const code = (e as NodeJS.ErrnoException)?.code;
  if (code === "ENOSPC") return new HttpError(507, "Le disque du PC est plein.");
  if (code === "EACCES" || code === "EPERM") return new HttpError(403, "Windows interdit d'écrire dans ce dossier.");
  return e;
}

/** Streams multipart uploads straight to disk (no size limit, no memory buffering). */
export async function receiveUpload(req: IncomingMessage, dir: string): Promise<string[]> {
  await checkRoom(dir, Number(req.headers["content-length"] ?? NaN));
  const saved: string[] = [];
  const open = new Map<string, WriteStream>(); // temporary files not yet in place
  const writes: Promise<void>[] = [];
  let bb: ReturnType<typeof busboy> | null = null;

  try {
    await new Promise<void>((done, fail) => {
      try {
        bb = busboy({ headers: req.headers, defParamCharset: "utf8" });
      } catch {
        fail(new HttpError(400, "Envoi invalide"));
        return;
      }
      bb.on("file", (_field, file, info) => {
        let name: string;
        try {
          name = cleanName(info.filename ?? "");
        } catch (e) {
          file.resume();
          fail(e);
          return;
        }
        const tmp = join(dir, `.${randomUUID()}.dualo-part`);
        const out = createWriteStream(tmp);
        open.set(tmp, out);
        const job = new Promise<void>((ok, ko) => {
          out.on("finish", () => {
            settle(tmp, dir, name).then((final) => {
              open.delete(tmp);
              saved.push(final);
              ok();
            }, ko);
          });
          out.on("error", ko);
          file.on("error", ko);
        });
        // A full disk stops everything now: nothing else would tell the phone.
        job.catch(fail);
        writes.push(job);
        file.pipe(out);
      });
      bb.on("close", () => Promise.all(writes).then(() => done(), fail));
      bb.on("error", fail);
      const cut = () => fail(new HttpError(499, "Envoi interrompu"));
      req.on("aborted", cut);
      req.on("close", () => !req.complete && cut());
      req.pipe(bb);
    });
  } catch (e) {
    if (bb) req.unpipe(bb);
    req.resume(); // let the phone finish talking, so that it reads our answer
    await Promise.all(
      [...open].map(async ([tmp, out]) => {
        if (!out.closed) await new Promise<void>((r) => (out.once("close", r), out.destroy()));
        await rm(tmp, { force: true }).catch(() => {});
      }),
    );
    throw readable(e);
  }
  return saved;
}
