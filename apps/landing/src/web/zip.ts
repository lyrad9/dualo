/*
 * Un dossier entier dans un seul fichier ZIP, sans compression : photos et vidéos le sont déjà.
 * Le ZIP n'est pas construit en mémoire : il renvoie aux fichiers du disque, lus au moment de l'envoi.
 */
import type { Dir } from "./folders";

const MAX_SIZE = 0xffffffff, MAX_FILES = 0xfffe; // limites du format ZIP simple : 4 Go et 65 534 fichiers
const BLOCK = 4 * 1024 * 1024;

const TABLE = Uint32Array.from({ length: 256 }, (_, n) => {
  for (let k = 0; k < 8; k++) n = n & 1 ? (n >>> 1) ^ 0xedb88320 : n >>> 1;
  return n;
});
async function crc32(f: Blob) {
  let c = 0xffffffff;
  for (let at = 0; at < f.size; at += BLOCK) {
    const b = new Uint8Array(await f.slice(at, at + BLOCK).arrayBuffer());
    for (let i = 0; i < b.length; i++) c = TABLE[(c ^ b[i]) & 255] ^ (c >>> 8);
  }
  return ~c >>> 0;
}

function dosTime(ms: number) {
  const d = new Date(ms);
  if (!(d.getFullYear() >= 1980 && d.getFullYear() < 2108)) return 0x210000; // 1er janvier 1980
  return (((d.getFullYear() - 1980) << 25) | ((d.getMonth() + 1) << 21) | (d.getDate() << 16) | (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1)) >>> 0;
}

/** Échoue si un fichier est illisible ou si le dossier dépasse les limites : jamais de ZIP incomplet. `go` arrête le travail. */
export async function zipFolder(dir: Dir, go: () => boolean): Promise<Blob> {
  const body: BlobPart[] = [], index: BlobPart[] = [];
  let at = 0, indexSize = 0, count = 0;

  const add = async (path: string, file: File | null) => {
    if (!go()) throw new Error("arrêté");
    const name = new TextEncoder().encode(path), size = file?.size ?? 0;
    if (++count > MAX_FILES || name.length > 0xffff || at + size + indexSize + 1024 * 1024 > MAX_SIZE) throw new Error("trop gros");
    // les champs communs aux deux en-têtes : version, noms en UTF-8, sans compression, date, contrôle, tailles, nom
    const common = new DataView(new ArrayBuffer(26));
    common.setUint16(0, 20, true);
    common.setUint16(2, 0x800, true);
    common.setUint32(6, dosTime(file?.lastModified ?? Date.now()), true);
    common.setUint32(10, file ? await crc32(file) : 0, true);
    common.setUint32(14, size, true);
    common.setUint32(18, size, true);
    common.setUint16(22, name.length, true);
    const head = new DataView(new ArrayBuffer(6)), tail = new DataView(new ArrayBuffer(14));
    head.setUint32(0, 0x02014b50, true);
    head.setUint16(4, 20, true);
    tail.setUint32(6, file ? 0 : 0x10, true); // dossier
    tail.setUint32(10, at, true);
    index.push(head.buffer, common.buffer, tail.buffer, name);
    indexSize += 46 + name.length;
    body.push(new Uint8Array([0x50, 0x4b, 3, 4]), common.buffer, name);
    if (file) body.push(file);
    at += 30 + name.length + size;
  };
  const walk = async (d: Dir, prefix: string, depth: number) => {
    if (depth > 90) throw new Error("trop profond");
    for (const e of await d.list(Infinity)) {
      if (e.d) {
        await add(`${prefix}${e.n}/`, null);
        await walk(await d.dir(e.n), `${prefix}${e.n}/`, depth + 1);
      } else await add(prefix + e.n, await d.file(e.n));
    }
  };
  await walk(dir, "", 0);

  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, count, true);
  end.setUint16(10, count, true);
  end.setUint32(12, indexSize, true);
  end.setUint32(16, at, true);
  return new Blob([...body, ...index, end.buffer]);
}
