import { compareBy, KIND_FILTERS, matchesKind, Segmented, SortMenu, type KindFilter, type Sort } from "./controls";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ChevronRight, CloudUpload, Download, FolderOpen, FolderPlus, Images, Play, RefreshCw, Smartphone, Trash2, X } from "lucide-react";
import { api, formatDate, formatDuration, formatSize, phoneUrl, type Entry, type GalleryType, type PhoneAsset, type PhoneStatus } from "./api";
import { href } from "./router";
import { Button, Crumbs, Empty, IconButton, KindIcon, SlideRow, Spinner } from "./ui";
import { UPLOADED_EVENT, useUploads } from "./Uploads";
import { phoneSource, Viewer } from "./Viewer";
import { ConfirmDialog, downloadAll, ItemMenu, menuIcons, RenameDialog, SelectBox } from "./Actions";
import { Dialog } from "./Dialog";

/** Polls whether the iPhone app is open and connected. */
export function usePhoneStatus(enabled: boolean): PhoneStatus {
  const [s, setS] = useState<PhoneStatus>({ connected: false });
  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    const tick = () => api.phoneStatus().then((v) => alive && setS(v)).catch(() => {});
    tick();
    const id = setInterval(tick, 3000);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, [enabled]);
  return s;
}

/** iOS and Android do not say, or allow, the same things. */
const isApple = (s: PhoneStatus) => /iphone|ipad/i.test(`${s.model ?? ""} ${s.name ?? ""}`);

function Disconnected() {
  return (
    <Empty icon={<Smartphone className="size-6" />} title="Téléphone non connecté">
      <p>Ouvre l'app Dualo sur ton téléphone, sur le même Wi-Fi que ce PC ou par Internet (Réglages › Accès hors domicile). Le PC voit ta galerie tant que l'app reste ouverte à l'écran.</p>
      <a href="#/pair" className="mt-4 inline-block text-brand">Connecter un téléphone</a>
    </Empty>
  );
}

function Header({ title, children }: { title: React.ReactNode; children?: React.ReactNode }) {
  return (
    <div>
      <div className="flex items-center gap-3 px-4 py-3 sm:px-6">
        {typeof title === "string" ? <p className="display hidden flex-1 truncate py-1 text-3xl md:block">{title}</p> : title}
        <div className="flex flex-1 items-center justify-end gap-1 md:flex-none">{children}</div>
      </div>
    </div>
  );
}

function SendToPhone() {
  const input = useRef<HTMLInputElement>(null);
  const { send } = useUploads();
  return (
    <>
      <Button variant="primary" icon={<CloudUpload className="size-4" />} onClick={() => input.current?.click()}>
        <span className="hidden sm:inline">Envoyer au téléphone</span>
      </Button>
      <input
        ref={input}
        type="file"
        multiple
        hidden
        onChange={(e) => {
          const list = Array.from(e.target.files ?? []);
          if (list.length) send("phone", list);
          e.target.value = "";
        }}
      />
    </>
  );
}

const monthLabel = (ms: number) => new Date(ms).toLocaleDateString("fr-FR", { month: "long", year: "numeric" });

export function PhoneGallery({ status }: { status: PhoneStatus }) {
  const [assets, setAssets] = useState<PhoneAsset[]>([]);
  const [cursor, setCursor] = useState<string | undefined>();
  const [more, setMore] = useState(true);
  const [total, setTotal] = useState<number | null>(null);
  const [type, setType] = useState<GalleryType>("all");
  const [sort, setSort] = useState<Sort>({ key: "date", dir: "desc" });
  const order = sort.dir;
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [viewing, setViewing] = useState<number | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [deleting, setDeleting] = useState(false);
  const sentinel = useRef<HTMLDivElement>(null);
  const toggle = (src: string) =>
    setSelected((cur) => {
      const n = new Set(cur);
      if (n.has(src)) n.delete(src);
      else n.add(src);
      return n;
    });
  const busy = useRef(false);

  const loadPage = useCallback(
    async (reset: boolean) => {
      if (busy.current) return;
      busy.current = true;
      setLoading(true);
      setError(null);
      try {
        const page = await api.phoneAssets(reset ? undefined : cursor, type, order);
        setAssets((a) => (reset ? page.assets : [...a, ...page.assets]));
        setCursor(page.endCursor);
        setMore(page.hasNextPage);
        setTotal(page.total);
      } catch (e) {
        setError((e as Error).message);
      } finally {
        busy.current = false;
        setLoading(false);
      }
    },
    [cursor, type, order],
  );

  // Reload from the start when the filter changes or the iPhone (re)connects.
  useEffect(() => {
    setAssets([]);
    setCursor(undefined);
    setMore(true);
    if (status.connected) {
      busy.current = false;
      void (async () => {
        busy.current = true;
        setLoading(true);
        try {
          const page = await api.phoneAssets(undefined, type, order);
          setAssets(page.assets);
          setCursor(page.endCursor);
          setMore(page.hasNextPage);
          setTotal(page.total);
          setError(null);
        } catch (e) {
          setError((e as Error).message);
        } finally {
          busy.current = false;
          setLoading(false);
        }
      })();
    }
  }, [type, order, status.connected, status.connectedAt]);

  useEffect(() => {
    const el = sentinel.current;
    if (!el) return;
    const io = new IntersectionObserver((e) => e[0].isIntersecting && more && !busy.current && assets.length && loadPage(false), {
      rootMargin: "800px",
    });
    io.observe(el);
    return () => io.disconnect();
  }, [more, assets.length, loadPage]);

  const entries: Entry[] = useMemo(
    () =>
      assets.map((a) => ({
        name: a.name,
        path: a.src,
        kind: a.kind,
        size: 0,
        mtime: a.ctime,
        ext: a.name.split(".").pop()?.toLowerCase() ?? "",
        meta: a.kind === "video" ? `Vidéo ${formatDuration(a.duration)}` : `${a.width} × ${a.height}`,
      })),
    [assets],
  );

  const groups = useMemo(() => {
    const out: { label: string; items: number[] }[] = [];
    assets.forEach((a, i) => {
      const label = monthLabel(a.ctime);
      if (out.at(-1)?.label !== label) out.push({ label, items: [] });
      out.at(-1)!.items.push(i);
    });
    return out;
  }, [assets]);

  if (!status.connected) return <Disconnected />;

  return (
    <div className="flex min-h-full flex-col">
      {selected.size > 0 && (
        <div className="sticky top-2 z-30 h-0">
        <div className="mx-3 flex h-14 items-center gap-2 rounded-2xl bg-raised px-3 shadow-lg ring-1 ring-line sm:mx-5 animate-rise">
          <IconButton label="Annuler la sélection" onClick={() => setSelected(new Set())}>
            <X className="size-4.5" />
          </IconButton>
          <p className="flex-1 text-sm font-semibold">
            {selected.size} sélectionné{selected.size > 1 ? "s" : ""}
          </p>
          <IconButton label="Télécharger les originaux" onClick={() => downloadAll([...selected].map((src) => phoneUrl.raw(src, true)))}>
            <Download className="size-4.5" />
          </IconButton>
          <IconButton label="Supprimer du téléphone" className="hover:text-red-500" onClick={() => setDeleting(true)}>
            <Trash2 className="size-4.5" />
          </IconButton>
        </div>
        </div>
      )}
      <Header title={"Photos"}>
        <Segmented
          label="Type"
          value={type}
          onChange={setType}
          className="mr-auto md:mr-2"
          options={[
            { value: "all", label: "Tout", icon: "all" },
            { value: "photo", label: "Photos", icon: "image" },
            { value: "video", label: "Vidéos", icon: "video" },
            { value: "screenshot", label: "Captures", icon: "screenshot" },
          ]}
        />
        <SortMenu value={sort} onChange={setSort} keys={["date"]} />
        <SendToPhone />
        <IconButton label="Actualiser" onClick={() => loadPage(true)}>
          <RefreshCw className={`size-4.5 ${loading ? "animate-spin" : ""}`} />
        </IconButton>
      </Header>

      <div className="flex-1 px-4 py-4 sm:px-6">
        {total !== null && <p className="mb-4 text-sm text-muted-foreground">{total.toLocaleString("fr-FR")} élément{total > 1 ? "s" : ""}</p>}
        {error ? (
          <Empty icon={<Images className="size-6" />} title="Galerie indisponible">
            <p>{error}</p>
            <Button className="mt-4" onClick={() => loadPage(true)}>Réessayer</Button>
          </Empty>
        ) : !loading && assets.length === 0 ? (
          <Empty icon={<Images className="size-6" />} title="Rien à afficher" />
        ) : (
          groups.map((g) => (
            <section key={g.label} className="mb-6">
              <h2 className="mb-2 text-sm font-semibold capitalize text-fg">{g.label}</h2>
              <ul className="grid grid-cols-3 gap-1 sm:grid-cols-[repeat(auto-fill,minmax(150px,1fr))] sm:gap-1.5">
                {g.items.map((i) => (
                  <li key={assets[i].src}>
                    <AssetTile
                      asset={assets[i]}
                      onOpen={() => (selected.size ? toggle(assets[i].src) : setViewing(i))}
                      selected={selected.has(assets[i].src)}
                      selecting={selected.size > 0}
                      onToggle={() => toggle(assets[i].src)}
                    />
                  </li>
                ))}
              </ul>
            </section>
          ))
        )}
        <div ref={sentinel} className="flex justify-center py-6">
          {loading && <Spinner className="size-5 text-faint" />}
        </div>
      </div>

      {viewing !== null && entries[viewing] && (
        <Viewer source={phoneSource} entries={entries} index={viewing} onIndex={setViewing} onClose={() => setViewing(null)} />
      )}

      <ConfirmDialog
        open={deleting}
        title={`Supprimer ${selected.size} élément${selected.size > 1 ? "s" : ""} du téléphone ?`}
        confirm="Supprimer"
        onClose={() => setDeleting(false)}
        onConfirm={async () => {
          await api.phoneDelete([...selected]);
          setDeleting(false);
          setAssets((a) => a.filter((x) => !selected.has(x.src)));
          setTotal((t) => (t === null ? t : t - selected.size));
          setSelected(new Set());
        }}
      >
        <p>
          <span className="font-semibold text-fg">Regarde ton téléphone :</span> il te demande de confirmer la suppression.
        </p>
        <p>
          {isApple(status)
            ? "Les photos vont dans « Supprimés récemment », récupérables pendant 30 jours."
            : "Selon le téléphone, les photos peuvent être supprimées pour de bon."}
        </p>
      </ConfirmDialog>
    </div>
  );
}

function AssetTile({
  asset, onOpen, selected, selecting, onToggle,
}: { asset: PhoneAsset; onOpen: () => void; selected: boolean; selecting: boolean; onToggle: () => void }) {
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  return (
    <div className="group relative">
    <button
      onClick={onOpen}
      className={`relative block aspect-square w-full overflow-hidden rounded-lg bg-sunken transition ${selected ? "scale-[0.94] ring-3 ring-brand" : ""}`}
      aria-label={asset.name}
    >
      {!loaded && !failed && <div className="skeleton absolute inset-0" />}
      {failed ? (
        <span className="flex size-full items-center justify-center">
          <KindIcon kind={asset.kind} className="size-8" />
        </span>
      ) : (
        <img
          src={phoneUrl.thumb(asset.src)}
          alt=""
          loading="lazy"
          decoding="async"
          onLoad={() => setLoaded(true)}
          onError={() => setFailed(true)}
          className={`size-full object-cover transition duration-300 group-hover:scale-[1.03] ${loaded ? "opacity-100" : "opacity-0"}`}
        />
      )}
      {asset.kind === "video" && (
        <span className="absolute right-1.5 bottom-1.5 flex items-center gap-1 rounded-md bg-black/55 px-1.5 py-0.5 text-[11px] font-medium text-white backdrop-blur">
          <Play className="size-2.5 fill-current" />
          {formatDuration(asset.duration)}
        </span>
      )}
    </button>
      <div className="absolute top-1.5 left-1.5">
        <SelectBox checked={selected} onToggle={onToggle} visible={selecting} />
      </div>
    </div>
  );
}

export function PhoneFiles({ status, path }: { status: PhoneStatus; path: string }) {
  const [all, setEntries] = useState<Entry[] | null>(null);
  const [sort, setSort] = useState<Sort>({ key: "name", dir: "asc" });
  const [kind, setKind] = useState<KindFilter>("all");
  const entries = useMemo(() => (all ? all.filter((e) => matchesKind(e.kind, kind)).sort(compareBy<Entry>(sort)) : null), [all, kind, sort]);
  const counts = useMemo(() => {
    const c: Partial<Record<KindFilter, number>> = {};
    for (const f of KIND_FILTERS) c[f.value] = (all ?? []).filter((e) => matchesKind(e.kind, f.value)).length;
    return c;
  }, [all]);
  const [error, setError] = useState<string | null>(null);
  const [viewing, setViewing] = useState<number | null>(null);
  const [renaming, setRenaming] = useState<Entry | null>(null);
  const [deleting, setDeleting] = useState<Entry | null>(null);
  const [creating, setCreating] = useState(false);
  const relOf = (e: Entry) => (e.path.startsWith("f:") ? e.path.slice(2) : e.path);

  const load = useCallback(async () => {
    setError(null);
    try {
      const r = await api.phoneFiles(path);
      setEntries(
        r.entries.map((e) => ({ ...e, path: e.kind === "folder" ? e.path : `f:${e.path}`, ext: e.name.split(".").pop()?.toLowerCase() ?? "" })),
      );
    } catch (e) {
      setError((e as Error).message);
    }
  }, [path]);

  useEffect(() => {
    setEntries(null);
    if (status.connected) load();
  }, [load, status.connected, status.connectedAt]);

  useEffect(() => {
    const on = (e: Event) => (e as CustomEvent).detail === "phone" && load();
    window.addEventListener(UPLOADED_EVENT, on);
    return () => window.removeEventListener(UPLOADED_EVENT, on);
  }, [load]);

  const files = useMemo(() => (entries ?? []).filter((e) => e.kind !== "folder"), [entries]);
  if (!status.connected) return <Disconnected />;
  const crumbs = path ? path.split("/") : [];

  return (
    <div className="flex min-h-full flex-col">
      <Header
        title={
          <Crumbs
            items={[
              { label: "Fichiers", to: "#/files" },
              { label: "Documents", to: href({ name: "phonefiles", path: "" }) },
              ...crumbs.map((c, i) => ({ label: c, to: href({ name: "phonefiles", path: crumbs.slice(0, i + 1).join("/") }) })),
            ]}
          />
        }
      >
        <SendToPhone />
        <IconButton label="Nouveau dossier" onClick={() => setCreating(true)}>
          <FolderPlus className="size-4.5" />
        </IconButton>
        <IconButton label="Actualiser" onClick={load}>
          <RefreshCw className="size-4.5" />
        </IconButton>
      </Header>
      <div className="flex-1 px-4 py-4 sm:px-6">
        {!path && (
          <p className="mb-4 rounded-xl bg-sunken px-3.5 py-2.5 text-xs text-muted-foreground">
            Les documents de Dualo sur le téléphone : ce que ce PC lui a envoyé, et ce que tu as ajouté toi-même
            (app Dualo › Partager › Importer des fichiers). Le reste du téléphone n'est pas visible d'ici.
          </p>
        )}
        <div className="mb-4 flex items-center gap-2">
          <SlideRow>
            {all && all.length > 0 && (
              <Segmented
                label="Type de fichier"
                value={kind}
                onChange={setKind}
                className="flex-nowrap"
                options={KIND_FILTERS.filter((f) => f.value === "all" || (counts[f.value] ?? 0) > 0).map((f) => ({ ...f, count: counts[f.value] }))}
              />
            )}
          </SlideRow>
          <SortMenu value={sort} onChange={setSort} />
        </div>
        {error ? (
          <Empty icon={<FolderOpen className="size-6" />} title="Dossier indisponible">
            <p>{error}</p>
          </Empty>
        ) : !entries ? (
          <div className="flex justify-center py-16"><Spinner className="size-6 text-faint" /></div>
        ) : entries.length === 0 && all?.length ? (
          <Empty icon={<FolderOpen className="size-6" />} title="Aucun fichier de ce type" />
        ) : entries.length === 0 ? (
          <Empty icon={<FolderOpen className="size-6" />} title="Aucun fichier">
            <p>Envoie des fichiers depuis ce PC, ou importe-les sur le téléphone (app Dualo › Partager › Importer des fichiers).</p>
          </Empty>
        ) : (
          <ul className="divide-y divide-line rounded-2xl border border-line bg-panel">
            {entries.map((e) => (
              <li key={e.path} className="group relative flex items-center gap-2 pr-3 transition-colors first:rounded-t-[15px] last:rounded-b-[15px] hover:bg-brand/[0.07]">
                <div className="min-w-0 flex-1">
                {e.kind === "folder" ? (
                  <a href={href({ name: "phonefiles", path: e.path })} className="flex items-center gap-3 px-4 py-3 after:absolute after:inset-0">
                    <KindIcon kind="folder" className="size-6" />
                    <span className="flex-1 truncate text-sm font-medium">{e.name}</span>
                    <ChevronRight className="size-4 text-faint" />
                  </a>
                ) : (
                  <button onClick={() => setViewing(files.indexOf(e))} className="flex w-full items-center gap-3 px-4 py-3 text-left after:absolute after:inset-0">
                    <KindIcon kind={e.kind} className="size-6" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">{e.name}</span>
                      <span className="block text-xs text-muted-foreground">{formatSize(e.size)} · {formatDate(e.mtime)}</span>
                    </span>
                  </button>
                )}
                </div>
                <ItemMenu
                  className="z-10 has-[[role=menu]]:z-30 sm:opacity-0 sm:group-hover:opacity-100 sm:focus-within:opacity-100"
                  items={[
                    { label: "Renommer", icon: menuIcons.rename, onSelect: () => setRenaming(e) },
                    ...(e.kind === "folder" ? [] : [{ label: "Télécharger", icon: menuIcons.download, onSelect: () => downloadAll([phoneUrl.raw(e.path, true)]) }]),
                    { label: "Supprimer", icon: menuIcons.remove, danger: true, onSelect: () => setDeleting(e) },
                  ]}
                />
              </li>
            ))}
          </ul>
        )}
      </div>
      {viewing !== null && files[viewing] && (
        <Viewer source={phoneSource} entries={files} index={viewing} onIndex={setViewing} onClose={() => setViewing(null)} />
      )}
      <RenameDialog
        open={!!renaming}
        initial={renaming?.name ?? ""}
        onClose={() => setRenaming(null)}
        onRename={async (name) => {
          await api.phoneRename(relOf(renaming!), name);
          setRenaming(null);
          load();
        }}
      />
      <ConfirmDialog
        open={!!deleting}
        title="Supprimer du téléphone ?"
        confirm="Supprimer définitivement"
        onClose={() => setDeleting(null)}
        onConfirm={async () => {
          await api.phoneDelete([`f:${relOf(deleting!)}`]);
          setDeleting(null);
          load();
        }}
      >
        <p>« {deleting?.name} » sera supprimé définitivement de l'app Dualo sur le téléphone : les fichiers d'app n'ont pas de corbeille.</p>
      </ConfirmDialog>
      <NewPhoneFolder
        open={creating}
        onClose={() => setCreating(false)}
        onCreate={async (name) => {
          await api.phoneMkdir(path, name);
          setCreating(false);
          load();
        }}
      />
    </div>
  );
}

function NewPhoneFolder({ open, onClose, onCreate }: { open: boolean; onClose: () => void; onCreate: (name: string) => Promise<void> }) {
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (open) {
      setName("");
      setError(null);
    }
  }, [open]);
  return (
    <Dialog open={open} onClose={onClose} title="Nouveau dossier sur le téléphone">
      <form
        className="space-y-3 pt-1"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!name.trim()) return;
          try {
            await onCreate(name.trim());
          } catch (err) {
            setError((err as Error).message);
          }
        }}
      >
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
          <Button type="submit" variant="primary" disabled={!name.trim()}>Créer</Button>
        </div>
      </form>
    </Dialog>
  );
}
