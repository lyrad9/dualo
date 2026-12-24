import { useEffect, useMemo, useState } from "react";
import { ArrowDownToLine, ArrowUpFromLine, FolderSearch, History as HistoryIcon, Search, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { api, formatSize, type HistoryPage, type Transfer } from "./api";
import { ConfirmDialog } from "./Actions";
import { words } from "./os";
import { KIND_FILTERS, Segmented, type KindFilter } from "./controls";
import { Button, Empty, IconButton, KindIcon, SlideRow, Spinner } from "./ui";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

type Dir = "all" | "to-phone" | "to-pc";

const VIA: Record<Transfer["via"], string> = {
  send: "Envoi",
  upload: "Envoi",
  clipboard: "Presse-papiers",
  backup: "Sauvegarde",
  download: "Téléchargé",
};

function dayLabel(t: number) {
  const d = new Date(t);
  const today = new Date();
  const yesterday = new Date(Date.now() - 86400e3);
  if (d.toDateString() === today.toDateString()) return "Aujourd'hui";
  if (d.toDateString() === yesterday.toDateString()) return "Hier";
  return d.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", year: d.getFullYear() === today.getFullYear() ? undefined : "numeric" });
}

/** Everything that went between the PC and the devices, searchable. */
export function HistoryPage({ local }: { local: boolean }) {
  const [q, setQ] = useState("");
  const [dir, setDir] = useState<Dir>("all");
  const [kind, setKind] = useState<KindFilter>("all");
  const [device, setDevice] = useState("all");
  const [page, setPage] = useState<HistoryPage | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [clearing, setClearing] = useState(false);

  const params = useMemo(
    () => ({ q, dir: dir === "all" ? "" : dir, kind: kind === "all" ? "" : kind, device: device === "all" ? "" : device }),
    [q, dir, kind, device],
  );

  useEffect(() => {
    let stop = false;
    const t = setTimeout(() => {
      api.history(params).then((p) => !stop && setPage(p)).catch((e) => !stop && toast.error((e as Error).message));
    }, q ? 200 : 0);
    return () => {
      stop = true;
      clearTimeout(t);
    };
  }, [params, q]);

  const more = async () => {
    if (!page?.items.length) return;
    setLoadingMore(true);
    try {
      const next = await api.history({ ...params, before: String(page.items.at(-1)!.id) });
      setPage({ ...next, items: [...page.items, ...next.items] });
    } finally {
      setLoadingMore(false);
    }
  };

  const groups = useMemo(() => {
    const out: { day: string; items: Transfer[] }[] = [];
    for (const t of page?.items ?? []) {
      const day = dayLabel(t.at);
      if (out.at(-1)?.day !== day) out.push({ day, items: [] });
      out.at(-1)!.items.push(t);
    }
    return out;
  }, [page]);

  const filtered = !!(q || dir !== "all" || kind !== "all" || device !== "all");

  return (
    <div className="in-[.is-pc]:flex in-[.is-pc]:h-full in-[.is-pc]:flex-col">
      <div className="mx-auto w-full max-w-3xl shrink-0 px-4 pt-2 pb-3 sm:px-8 md:pt-4">
      <h1 className="display mb-6 hidden text-4xl md:block">Passé entre les deux</h1>
      <div className="flex items-center gap-2">
        <label className="flex h-9 min-w-0 flex-1 items-center gap-2 rounded-xl border border-line bg-panel px-3 text-sm focus-within:border-brand">
          <Search className="size-4 shrink-0 text-faint" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Rechercher un fichier, un appareil…"
            className="min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-faint md:text-sm"
          />
          {q && (
            <button onClick={() => setQ("")} aria-label="Effacer" className="text-faint hover:text-fg">
              <X className="size-4" />
            </button>
          )}
        </label>
        {page && page.devices.length > 1 && (
          <Select value={device} onValueChange={setDevice}>
            <SelectTrigger className="h-9 w-44 rounded-xl" aria-label="Appareil">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Tous les appareils</SelectItem>
              {page.devices.map((d) => (
                <SelectItem key={d.id} value={d.id}>{d.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
        {local && (
          <IconButton label="Effacer l'historique" className="hover:text-red-500" onClick={() => setClearing(true)}>
            <Trash2 className="size-4.5" />
          </IconButton>
        )}
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Segmented
          label="Sens"
          value={dir}
          onChange={setDir}
          options={[
            { value: "all", label: "Tout" },
            { value: "to-phone", label: "Vers le téléphone" },
            { value: "to-pc", label: "Vers le PC" },
          ]}
        />
        <SlideRow>
          <Segmented label="Type de fichier" value={kind} onChange={setKind} className="flex-nowrap" options={KIND_FILTERS.filter((f) => f.value !== "folder").map((f) => (f.value === "all" ? { ...f, label: "Tous les types" } : f))} />
        </SlideRow>
      </div>

      </div>
      <div className="page-scroll flex-1 [scrollbar-gutter:stable_both-edges]">
      <div className="mx-auto w-full max-w-3xl px-4 pb-6 sm:px-8 animate-rise">
      {!page ? (
        <div className="flex justify-center py-16"><Spinner className="size-6 text-faint" /></div>
      ) : page.items.length === 0 ? (
        <Empty icon={<HistoryIcon className="size-6" />} title={filtered ? "Aucun transfert trouvé" : "Rien pour l'instant"}>
          <p>{filtered ? "Essaie un autre mot ou enlève un filtre." : "Les fichiers envoyés entre le PC et tes appareils s'afficheront ici."}</p>
        </Empty>
      ) : (
        <>
          <p className="mt-4 text-xs text-muted-foreground">{page.total} transfert{page.total > 1 ? "s" : ""}</p>
          {groups.map((g) => (
            <section key={g.day} className="mt-5">
              <h2 className="mb-2 text-[15px] font-semibold first-letter:uppercase">{g.day}</h2>
              <ul className="divide-y divide-line rounded-2xl border border-line bg-panel">
                {g.items.map((t) => (
                  <li key={t.id} className="flex items-center gap-3 px-4 py-3">
                    <div className="relative">
                      <KindIcon kind={t.kind as never} className="size-6" />
                      <span className={`absolute -right-1.5 -bottom-1.5 flex size-4 items-center justify-center rounded-full ring-2 ring-panel ${t.dir === "to-phone" ? "bg-brand text-white" : "bg-emerald-500 text-white"}`}>
                        {t.dir === "to-phone" ? <ArrowUpFromLine className="size-2.5" /> : <ArrowDownToLine className="size-2.5" />}
                      </span>
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{t.name}</p>
                      <p className="truncate text-xs text-muted-foreground">
                        {t.dir === "to-phone" ? `Vers ${t.deviceName}` : `Depuis ${t.deviceName}`} · {VIA[t.via]}
                        {t.size ? ` · ${formatSize(t.size)}` : ""} · {new Date(t.at).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}
                      </p>
                    </div>
                    {local && t.path ? (
                      <IconButton
                        label={`Afficher dans ${words().files}`}
                        onClick={() => api.revealTransfer(t.id).catch((e) => toast.error((e as Error).message))}
                      >
                        <FolderSearch className="size-4.5" />
                      </IconButton>
                    ) : null}
                  </li>
                ))}
              </ul>
            </section>
          ))}
          {page.more && (
            <div className="mt-6 flex justify-center">
              <Button onClick={more} disabled={loadingMore}>{loadingMore ? "Chargement…" : "Voir plus"}</Button>
            </div>
          )}
        </>
      )}

      </div>
      </div>

      <ConfirmDialog
        open={clearing}
        title="Effacer l'historique ?"
        confirm="Effacer"
        onClose={() => setClearing(false)}
        onConfirm={async () => {
          await api.clearHistory();
          setPage({ items: [], total: 0, more: false, devices: [] });
          setClearing(false);
        }}
      >
        <p>Seule la liste est effacée : les fichiers restent où ils sont.</p>
      </ConfirmDialog>
    </div>
  );
}
