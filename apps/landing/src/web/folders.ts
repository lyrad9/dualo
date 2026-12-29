/*
 * Les dossiers qu'une personne choisit de partager. L'autre appareil peut les parcourir et demander un fichier, jamais écrire.
 * Rien n'est lu avant qu'il ouvre un dossier, et le partage disparaît avec la page.
 */
export type Entry = { n: string; d?: 1; s?: number };
export interface Dir {
  /** Au plus `max` éléments ; un de plus que MAX_ENTRIES suffit pour savoir que la liste est coupée. */
  list(max?: number): Promise<Entry[]>;
  dir(name: string): Promise<Dir>;
  file(name: string): Promise<File>;
}
export const MAX_ENTRIES = 3000;

/** Les fichiers cachés et ceux du système (.env, .git, desktop.ini…) ne sont ni montrés ni donnés. */
const hidden = (n: string) => n.startsWith(".") || n.startsWith("~$") || /^(desktop\.ini|thumbs\.db)$/i.test(n);
const missing = () => new Error("introuvable");

type Handle = FileSystemDirectoryHandle & { values(): AsyncIterable<FileSystemDirectoryHandle | FileSystemFileHandle> };
type Picker = { showDirectoryPicker?: (o: { mode: "read" }) => Promise<Handle> };

function live(h: Handle): Dir {
  return {
    async list(max = MAX_ENTRIES + 1) {
      const all: (FileSystemDirectoryHandle | FileSystemFileHandle)[] = [];
      for await (const e of h.values()) {
        if (hidden(e.name)) continue;
        all.push(e);
        if (all.length >= max) break;
      }
      const out: Entry[] = [];
      for (let i = 0; i < all.length; i += 64) {
        out.push(...(await Promise.all(all.slice(i, i + 64).map(async (e): Promise<Entry> => {
          if (e.kind === "directory") return { n: e.name, d: 1 };
          return { n: e.name, s: await e.getFile().then((f) => f.size, () => undefined) };
        }))));
      }
      return out;
    },
    async dir(n) {
      if (hidden(n)) throw missing();
      return live((await h.getDirectoryHandle(n)) as Handle);
    },
    async file(n) {
      if (hidden(n)) throw missing();
      return (await h.getFileHandle(n)).getFile();
    },
  };
}

type Tree = Map<string, Tree | File>;
function fixed(t: Tree): Dir {
  return {
    list: async (max = MAX_ENTRIES + 1) => Array.from(t, ([n, v]): Entry => (v instanceof File ? { n, s: v.size } : { n, d: 1 })).slice(0, max),
    async dir(n) {
      const v = t.get(n);
      if (!v || v instanceof File) throw missing();
      return fixed(v);
    },
    async file(n) {
      const v = t.get(n);
      if (!(v instanceof File)) throw missing();
      return v;
    },
  };
}

/** Firefox et Safari ne donnent pas accès au dossier lui-même, seulement à la liste de ses fichiers. */
function pickList() {
  return new Promise<{ name: string; dir: Dir } | null>((done) => {
    const input = document.createElement("input");
    input.type = "file";
    input.webkitdirectory = true;
    input.oncancel = () => done(null);
    input.onchange = () => {
      const root: Tree = new Map();
      let name = "";
      for (const f of input.files ?? []) {
        const [top, ...path] = f.webkitRelativePath.split("/");
        name = top;
        if (path.some(hidden)) continue;
        const last = path.pop()!;
        let at = root;
        for (const p of path) {
          let next = at.get(p);
          if (!(next instanceof Map)) at.set(p, (next = new Map()));
          at = next;
        }
        at.set(last, f);
      }
      done(name ? { name, dir: fixed(root) } : null);
    };
    input.click();
  });
}

export const hasPicker = () => "showDirectoryPicker" in window;
export const canShare = (phone: boolean) => hasPicker() || (!phone && "webkitdirectory" in HTMLInputElement.prototype);

export async function pickFolder(): Promise<{ name: string; dir: Dir } | null> {
  const w = window as unknown as Picker;
  if (!w.showDirectoryPicker) return pickList();
  try {
    const h = await w.showDirectoryPicker({ mode: "read" });
    return { name: h.name, dir: live(h) };
  } catch {
    return null; // choix annulé
  }
}

/** Dossiers d'abord, puis l'ordre naturel : « 2 » avant « 10 ». */
export const sorted = (list: Entry[]) => list.sort((a, b) => (b.d ?? 0) - (a.d ?? 0) || a.n.localeCompare(b.n, undefined, { numeric: true, sensitivity: "base" }));
