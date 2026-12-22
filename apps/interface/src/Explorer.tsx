import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ChevronRight, CloudUpload, Download, FolderOpen, Trash2, FolderPlus, Play, RefreshCw, Search, X,
} from "lucide-react";
import { api, fileUrl, formatDate, formatSize, thumbUrl, type Entry, type Listing } from "./api";
import { Dialog } from "./Dialog";
import { ConfirmDialog, downloadAll, ItemMenu, menuIcons, RenameDialog, SelectBox, type MenuItem } from "./Actions";
import { go, href } from "./router";
import { Button, Empty, IconButton, KindIcon, Spinner } from "./ui";
import { UPLOADED_EVENT, useUploads } from "./Uploads";
import { pcSource, Viewer } from "./Viewer";

import { words } from "./os";
import { usePhoneStatus } from "./Phone";
import { toast } from "sonner";
import { Smartphone } from "lucide-react";
import { compareBy, KIND_FILTERS, matchesKind, Segmented, SortMenu, ViewToggle, type KindFilter, type Sort } from "./controls";

function loadSort(): Sort {
  try {
    const raw = localStorage.getItem("dualo.sort2");
    if (raw) return JSON.parse(raw);
  } catch {
    /* private mode */
  }
  return { key: "name", dir: "asc" };
}
const pref = <T extends string>(key: string, fallback: T): T => {
  try {
    return (localStorage.getItem(key) as T) || fallback;
  } catch {
    return fallback;
  }
};
const save = (key: string, v: string) => {
  try {
    localStorage.setItem(key, v);
  } catch {
    /* private mode */
  }
};

export function Explorer({ root, path }: { root: string; path: string }) {
  const [data, setData] = useState<Listing | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const phones = usePhoneStatus(true).phones ?? [];
  const [view, setView] = useState<"grid" | "list">(() => pref("dualo.view", "grid"));
  const [sort, setSort] = useState<Sort>(loadSort);
  const [kind, setKind] = useState<KindFilter>("all");
  const [filter, setFilter] = useState("");
  const [viewing, setViewing] = useState<number | null>(null);
  const [dragging, setDragging] = useState(false);
  const [newFolder, setNewFolder] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [renaming, setRenaming] = useState<Entry | null>(null);
  const [deleting, setDeleting] = useState<Entry[] | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const { send } = useUploads();
  const source = useMemo(() => pcSource(root), [root]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setData(await api.list(root, path));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, [root, path]);

  useEffect(() => {
    setData(null);
    setFilter("");
    setViewing(null);
    setSelected(new Set());
    load();
  }, [load]);

  useEffect(() => {
    const on = (e: Event) => {
      const d = (e as CustomEvent).detail;
      if (d !== "phone" && d.root === root && d.path === path) load();
    };
    window.addEventListener(UPLOADED_EVENT, on);
    return () => window.removeEventListener(UPLOADED_EVENT, on);
  }, [root, path, load]);

  const entries = useMemo(() => {
    const list = (data?.entries ?? []).filter((e) => e.name.toLowerCase().includes(filter.toLowerCase()) && matchesKind(e.kind, kind));
    return list.sort(compareBy<Entry>(sort));
  }, [data, filter, sort, kind]);
  const counts = useMemo(() => {
    const c: Partial<Record<KindFilter, number>> = {};
    for (const f of KIND_FILTERS) c[f.value] = (data?.entries ?? []).filter((e) => matchesKind(e.kind, f.value)).length;
    return c;
  }, [data]);
  const files = useMemo(() => entries.filter((e) => e.kind !== "folder"), [entries]);

  const selecting = selected.size > 0;
  const toggle = (p: string) =>
    setSelected((cur) => {
      const n = new Set(cur);
      if (n.has(p)) n.delete(p);
      else n.add(p);
      return n;
    });
  const picked = entries.filter((e) => selected.has(e.path));
  const sendTo = async (paths: string[], device: { deviceId: string; name: string }) => {
    const id = toast.loading(`Envoi à ${device.name}…`);
    try {
      const r = await api.sendFilesToPhone(root, paths, device.deviceId);
      toast.success(
        `${r.saved.length > 1 ? `${r.saved.length} fichiers envoyés` : "Envoyé"} à ${device.name}${r.gallery ? " · dans Photos › Dualo" : ""}`,
        { id },
      );
    } catch (err) {
      toast.error((err as Error).message, { id });
    }
  };
  const sendItems = (paths: string[]): MenuItem[] =>
    phones.length
      ? phones.map((p) => ({ label: `Envoyer à ${p.name}`, icon: <Smartphone className="size-4" />, onSelect: () => void sendTo(paths, p) }))
      : [{ label: "Envoyer à un appareil", icon: <Smartphone className="size-4" />, onSelect: () => toast.info("Aucun appareil connecté : ouvre l'app Dualo sur le téléphone.") }];
  const menuFor = (e: Entry): MenuItem[] => [
    { label: "Renommer", icon: menuIcons.rename, onSelect: () => setRenaming(e) },
    ...(e.kind === "folder" ? [] : [{ label: "Télécharger", icon: menuIcons.download, onSelect: () => downloadAll([fileUrl(root, e.path, true)]) }]),
    ...(e.kind === "folder" ? [] : sendItems([e.path])),
    { label: "Supprimer", icon: menuIcons.remove, danger: true, onSelect: () => setDeleting([e]) },
  ];

  const open = (e: Entry) => {
    if (e.kind === "folder") go({ name: "pc", root, path: e.path });
    else setViewing(files.indexOf(e));
  };

  const crumbs = path ? path.split("/") : [];
  const onDrop = (ev: React.DragEvent) => {
    ev.preventDefault();
    setDragging(false);
    const list = Array.from(ev.dataTransfer.files);
    if (list.length) send({ root, path }, list);
  };

  return (
    <div
      className="relative flex min-h-full flex-col"
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes("Files")) {
          e.preventDefault();
          setDragging(true);
        }
      }}
      onDragLeave={(e) => e.currentTarget === e.target && setDragging(false)}
      onDrop={onDrop}
    >
      {/* floats over the page, so that nothing moves when it appears */}
      {selecting && (
        <div className="sticky top-2 z-30 h-0">
          <div className="mx-3 flex h-14 items-center gap-2 rounded-2xl bg-raised px-3 shadow-lg ring-1 ring-line sm:mx-5 animate-rise">
            <IconButton label="Annuler la sélection" onClick={() => setSelected(new Set())}>
              <X className="size-4.5" />
            </IconButton>
            <p className="flex-1 text-sm font-semibold">
              {selected.size} sélectionné{selected.size > 1 ? "s" : ""}
            </p>
            <Button variant="ghost" onClick={() => setSelected(new Set(entries.map((e) => e.path)))}>
              <span className="hidden sm:inline">Tout sélectionner</span>
              <span className="sm:hidden">Tout</span>
            </Button>
            {picked.some((e) => e.kind !== "folder") && (
              <IconButton
                label="Télécharger"
                onClick={() => downloadAll(picked.filter((e) => e.kind !== "folder").map((e) => fileUrl(root, e.path, true)))}
              >
                <Download className="size-4.5" />
              </IconButton>
            )}
            <IconButton label="Supprimer" className="hover:text-red-500" onClick={() => setDeleting(picked)}>
              <Trash2 className="size-4.5" />
            </IconButton>
          </div>
        </div>
      )}

      {/* header: no background, it scrolls away with the page */}
      <div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3 sm:px-6">
          <nav className="hidden min-w-0 flex-1 items-center gap-1 text-xl md:flex" aria-label="Fil d'Ariane">
            <a href={href({ name: "pc", root, path: "" })} className="shrink-0 rounded-lg px-1.5 py-1 font-semibold text-fg hover:bg-hover">
              {data?.root.name ?? "…"}
            </a>
            {crumbs.map((c, i) => (
              <span key={i} className="flex min-w-0 items-center gap-1">
                <ChevronRight className="size-4 shrink-0 text-faint" />
                <a
                  href={href({ name: "pc", root, path: crumbs.slice(0, i + 1).join("/") })}
                  className={`truncate rounded-lg px-1.5 py-1 hover:bg-hover ${i === crumbs.length - 1 ? "font-semibold text-fg" : "text-muted-foreground"}`}
                >
                  {c}
                </a>
              </span>
            ))}
          </nav>
          <div className="flex flex-1 items-center justify-end gap-1 md:flex-none">
            <Button variant="primary" icon={<CloudUpload className="size-4" />} onClick={() => fileInput.current?.click()}>
              <span className="hidden sm:inline">Envoyer ici</span>
            </Button>
            <IconButton label="Nouveau dossier" onClick={() => setNewFolder(true)}>
              <FolderPlus className="size-4.5" />
            </IconButton>
            <IconButton label="Actualiser" onClick={load}>
              <RefreshCw className={`size-4.5 ${loading && data ? "animate-spin" : ""}`} />
            </IconButton>
          </div>
        </div>
        <div className="flex items-center gap-2 px-4 pb-3 sm:px-6">
          <label className="flex h-9 min-w-0 flex-1 items-center gap-2 rounded-xl border border-line bg-panel px-3 text-sm focus-within:border-brand sm:max-w-xs">
            <Search className="size-4 shrink-0 text-faint" />
            <input
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              placeholder="Rechercher dans ce dossier"
              className="min-w-0 flex-1 bg-transparent outline-none placeholder:text-faint"
            />
            {filter && (
              <button onClick={() => setFilter("")} aria-label="Effacer" className="text-faint hover:text-fg">
                <X className="size-4" />
              </button>
            )}
          </label>
          <div className="ml-auto flex shrink-0 items-center gap-1">
            <SortMenu
              value={sort}
              onChange={(v) => {
                setSort(v);
                save("dualo.sort2", JSON.stringify(v));
              }}
            />
            <ViewToggle
              value={view}
              onChange={(v) => {
                setView(v);
                save("dualo.view", v);
              }}
            />
          </div>
        </div>
        <div className="flex items-center gap-2 px-4 pb-3 sm:px-6">
          <div className="-mx-1 -my-1 min-w-0 flex-1 overflow-x-auto px-1 py-1 [scrollbar-width:none]">
            {data && data.entries.length > 0 && (
              <Segmented
                label="Type de fichier"
                value={kind}
                onChange={setKind}
                className="flex-nowrap"
                options={KIND_FILTERS.filter((f) => f.value === "all" || (counts[f.value] ?? 0) > 0).map((f) => ({ ...f, count: counts[f.value] }))}
              />
            )}
          </div>
        </div>
      </div>

      <input
        ref={fileInput}
        type="file"
        multiple
        hidden
        onChange={(e) => {
          const list = Array.from(e.target.files ?? []);
          if (list.length) send({ root, path }, list);
          e.target.value = "";
        }}
      />

      {/* content */}
      <div className="flex-1 px-4 py-4 sm:px-6">
        {error ? (
          <Empty icon={<FolderOpen className="size-6" />} title="Impossible d'ouvrir ce dossier">
            <p>{error}</p>
            <Button className="mt-4" onClick={load}>Réessayer</Button>
          </Empty>
        ) : !data ? (
          <Skeleton view={view} />
        ) : entries.length === 0 ? (
          <Empty icon={<FolderOpen className="size-6" />} title={filter ? "Aucun résultat" : "Ce dossier est vide"}>
            {!filter && <p>Glisse des fichiers ici ou utilise « Envoyer ici ».</p>}
          </Empty>
        ) : view === "grid" ? (
          <ul className="grid grid-cols-[repeat(auto-fill,minmax(140px,1fr))] gap-3 sm:grid-cols-[repeat(auto-fill,minmax(168px,1fr))] sm:gap-4">
            {entries.map((e) => (
              <li key={e.path}>
                <GridItem
                  entry={e}
                  root={root}
                  onOpen={() => open(e)}
                  selected={selected.has(e.path)}
                  selecting={selecting}
                  onToggle={() => toggle(e.path)}
                  menu={menuFor(e)}
                />
              </li>
            ))}
          </ul>
        ) : (
          <ListHeader>
            {entries.map((e) => (
              <ListRow
                key={e.path}
                entry={e}
                root={root}
                onOpen={() => open(e)}
                selected={selected.has(e.path)}
                selecting={selecting}
                onToggle={() => toggle(e.path)}
                menu={menuFor(e)}
              />
            ))}
          </ListHeader>
        )}
      </div>

      {dragging && (
        <div className="pointer-events-none fixed inset-0 z-30 flex items-center justify-center bg-brand/10 p-6 backdrop-blur-[2px]">
          <div className="flex flex-col items-center gap-3 rounded-3xl border-2 border-dashed border-brand bg-raised px-12 py-10 text-center shadow-2xl">
            <CloudUpload className="size-10 text-brand" />
            <p className="text-lg font-semibold">Dépose pour envoyer</p>
            <p className="text-sm text-muted-foreground">dans « {crumbs.at(-1) ?? data?.root.name} »</p>
          </div>
        </div>
      )}

      {viewing !== null && files[viewing] && (
        <Viewer source={source} entries={files} index={viewing} onIndex={setViewing} onClose={() => setViewing(null)} />
      )}

      <RenameDialog
        open={!!renaming}
        initial={renaming?.name ?? ""}
        onClose={() => setRenaming(null)}
        onRename={async (name) => {
          await api.rename(root, renaming!.path, name);
          setRenaming(null);
          load();
        }}
      />
      <ConfirmDialog
        open={!!deleting}
        title={deleting && deleting.length > 1 ? `Supprimer ${deleting.length} éléments ?` : "Supprimer cet élément ?"}
        confirm="Mettre à la corbeille"
        onClose={() => setDeleting(null)}
        onConfirm={async () => {
          const r = await api.remove(root, deleting!.map((e) => e.path));
          setDeleting(null);
          setSelected(new Set());
          load();
          if (r.failed.length) alert(`${r.failed.length} élément(s) n'ont pas pu être supprimés (utilisés par un autre programme ?).`);
        }}
      >
        <p>
          {deleting?.length === 1 ? `« ${deleting[0].name} » va` : `${deleting?.length} éléments vont`} dans {words().trash}.
        </p>
        <p>Tu pourras les récupérer depuis cette corbeille.</p>
      </ConfirmDialog>

      <NewFolderDialog
        open={newFolder}
        onClose={() => setNewFolder(false)}
        onCreate={async (name) => {
          await api.mkdir(root, path, name);
          setNewFolder(false);
          load();
        }}
      />
    </div>
  );
}

export function Thumb({ entry, root, className }: { entry: Entry; root: string; className: string }) {
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const visual = (entry.kind === "image" || entry.kind === "video") && !failed;
  return (
    <div className={`relative overflow-hidden bg-sunken ${className}`}>
      {visual ? (
        <>
          {!loaded && <div className="skeleton absolute inset-0" />}
          <img
            src={thumbUrl(root, entry.path, entry.mtime)}
            alt=""
            loading="lazy"
            decoding="async"
            onLoad={() => setLoaded(true)}
            onError={() => setFailed(true)}
            className={`size-full object-cover transition-opacity duration-300 ${loaded ? "opacity-100" : "opacity-0"}`}
          />
          {entry.kind === "video" && loaded && (
            <span className="absolute inset-0 flex items-center justify-center">
              <span className="flex size-9 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur">
                <Play className="ml-0.5 size-4 fill-current" />
              </span>
            </span>
          )}
        </>
      ) : (
        <div className="flex size-full items-center justify-center">
          <KindIcon kind={entry.kind} className="size-14" />
        </div>
      )}
    </div>
  );
}

type ItemProps = {
  entry: Entry;
  root: string;
  onOpen: () => void;
  selected: boolean;
  selecting: boolean;
  onToggle: () => void;
  menu: MenuItem[];
};

export function GridItem({ entry, root, onOpen, selected, selecting, onToggle, menu }: ItemProps) {
  const folder = entry.kind === "folder";
  return (
    <div className="group relative">
      <button
        onClick={selecting ? onToggle : onOpen}
        className={`flex w-full flex-col overflow-hidden rounded-2xl border bg-panel text-left transition-all hover:-translate-y-0.5 hover:shadow-lg hover:shadow-brand/5 active:scale-[0.99] ${
          selected ? "border-brand ring-2 ring-brand/40" : "border-line hover:border-brand/40"
        }`}
      >
        <Thumb entry={entry} root={root} className={`aspect-square w-full ${folder ? "bg-brand/[0.06]" : ""}`} />
        <div className="min-w-0 px-3 py-2.5">
          <p className="truncate text-sm font-medium" title={entry.name}>{entry.name}</p>
          <p className="mt-0.5 truncate text-xs text-muted-foreground">{folder ? "Dossier" : `${formatSize(entry.size)} · ${formatDate(entry.mtime)}`}</p>
        </div>
      </button>
      <div className="absolute top-2 left-2">
        <SelectBox checked={selected} onToggle={onToggle} visible={selecting} />
      </div>
      {!selecting && (
        <div className="absolute top-2 right-2 transition-opacity sm:opacity-0 sm:group-hover:opacity-100 sm:focus-within:opacity-100">
          <ItemMenu items={menu} />
        </div>
      )}
    </div>
  );
}

export function ListRow({ entry: e, root, onOpen, selected, selecting, onToggle, menu }: ItemProps) {
  return (
    <li className={`group grid grid-cols-[auto_1fr_auto] items-center gap-3 px-2 sm:grid-cols-[auto_1fr_160px_110px_44px] sm:gap-4 sm:px-4 ${selected ? "bg-selected" : ""}`}>
      <SelectBox checked={selected} onToggle={onToggle} visible={selecting} />
      <button onClick={selecting ? onToggle : onOpen} className="flex min-w-0 items-center gap-3 rounded-lg py-2 text-left">
        <Thumb entry={e} root={root} className="size-10 shrink-0 rounded-lg" />
        <span className="min-w-0">
          <span className="block truncate text-sm font-medium">{e.name}</span>
          <span className="block truncate text-xs text-muted-foreground sm:hidden">
            {e.kind === "folder" ? "Dossier" : `${formatSize(e.size)} · ${formatDate(e.mtime)}`}
          </span>
        </span>
      </button>
      <span className="hidden text-sm text-muted-foreground sm:block">{formatDate(e.mtime)}</span>
      <span className="hidden text-right text-sm tabular-nums text-muted-foreground sm:block">{e.kind === "folder" ? "—" : formatSize(e.size)}</span>
      {selecting ? <span /> : <ItemMenu items={menu} className="justify-self-end sm:opacity-0 sm:group-hover:opacity-100 sm:focus-within:opacity-100" />}
    </li>
  );
}

export function ListHeader({ children }: { children: React.ReactNode }) {
  return (
    <div className="rounded-2xl border border-line bg-panel">
      <div className="hidden grid-cols-[auto_1fr_160px_110px_44px] gap-4 border-b border-line px-4 py-2 text-xs font-medium text-faint sm:grid">
        <span className="w-6" />
        <span>Nom</span>
        <span>Modifié</span>
        <span className="text-right">Taille</span>
        <span />
      </div>
      <ul className="divide-y divide-line">{children}</ul>
    </div>
  );
}

export function Skeleton({ view }: { view: "grid" | "list" }) {
  return view === "grid" ? (
    <div className="grid grid-cols-[repeat(auto-fill,minmax(140px,1fr))] gap-3 sm:grid-cols-[repeat(auto-fill,minmax(168px,1fr))] sm:gap-4">
      {Array.from({ length: 12 }, (_, i) => (
        <div key={i} className="overflow-hidden rounded-2xl border border-line bg-panel">
          <div className="skeleton aspect-square" />
          <div className="space-y-2 p-3">
            <div className="skeleton h-3 w-3/4 rounded" />
            <div className="skeleton h-2.5 w-1/2 rounded" />
          </div>
        </div>
      ))}
    </div>
  ) : (
    <div className="flex justify-center py-16">
      <Spinner className="size-6 text-faint" />
    </div>
  );
}

function NewFolderDialog({ open, onClose, onCreate }: { open: boolean; onClose: () => void; onCreate: (name: string) => Promise<void> }) {
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (open) {
      setName("");
      setError(null);
    }
  }, [open]);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setBusy(true);
    try {
      await onCreate(name.trim());
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog open={open} onClose={onClose} title="Nouveau dossier">
      <form onSubmit={submit} className="space-y-3 pt-1">
        <input
          autoFocus
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Nom du dossier"
          className="h-10 w-full rounded-xl border border-line bg-panel px-3 text-sm outline-none focus:border-brand"
        />
        {error && <p className="text-sm text-red-500">{error}</p>}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>Annuler</Button>
          <Button type="submit" variant="primary" disabled={busy || !name.trim()}>Créer</Button>
        </div>
      </form>
    </Dialog>
  );
}
