import busboy from "busboy";
import { createWriteStream, existsSync } from "node:fs";
import { rename, rm, stat } from "node:fs/promises";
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

/** Streams multipart uploads straight to disk (no size limit, no memory buffering). */
export async function receiveUpload(req: IncomingMessage, dir: string): Promise<string[]> {
  const s = await stat(dir).catch(() => null);
  if (!s?.isDirectory()) throw new HttpError(404, "Dossier de destination introuvable");
  const saved: string[] = [];
  const temps = new Set<string>();
  const writes: Promise<void>[] = [];

  try {
    await new Promise<void>((done, fail) => {
      let bb;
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
        const tmp = join(dir, `.${name}.${process.pid}.${temps.size}.dualo-part`);
        temps.add(tmp);
        const out = createWriteStream(tmp);
        writes.push(
          new Promise<void>((ok, ko) => {
            out.on("finish", async () => {
              try {
                const final = freeName(dir, name);
                await rename(tmp, join(dir, final));
                temps.delete(tmp);
                saved.push(final);
                ok();
              } catch (e) {
                ko(e);
              }
            });
            out.on("error", ko);
            file.on("error", ko);
          }),
        );
        file.pipe(out);
      });
      bb.on("close", () => done());
      bb.on("error", fail);
      req.on("aborted", () => fail(new HttpError(499, "Envoi interrompu")));
      req.pipe(bb);
    });
    await Promise.all(writes);
  } catch (e) {
    await Promise.allSettled(writes);
    await Promise.all([...temps].map((t) => rm(t, { force: true })));
    throw e;
  }
  return saved;
}
