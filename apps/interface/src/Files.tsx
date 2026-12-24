import { useEffect, useState } from "react";
import { ChevronRight, Folder as FolderIcon, History, Plus } from "lucide-react";
import { api, phoneUrl, thumbUrl, type PhoneStatus, type Root } from "./api";
import { href } from "./router";
import { Empty, Spinner } from "./ui";

/** Every folder in one place: the PC's shared folders, and what is on the phone when seen from the PC. */
export function FilesPage({ local, name, roots, phone, inApp }: { local: boolean; name: string; roots: Root[] | null; phone: PhoneStatus; inApp: boolean }) {
  return (
    <div className="mx-auto w-full max-w-5xl px-5 pt-3 sm:px-8 md:pt-6 animate-rise">
      {!inApp && phone.connected && (
        <section className="mb-10">
          <h2 className="display mb-5 text-xl md:mb-6 md:text-4xl">Sur {phone.name ?? "le téléphone"}</h2>
          <div className={GRID}>
            <PhoneFolder kind="photos" />
            <PhoneFolder kind="files" />
          </div>
        </section>
      )}
      <section>
        <h2 className="display mb-5 text-xl md:mb-6 md:text-4xl">Sur {local ? "ce PC" : name}</h2>
        {!roots ? (
          <Spinner className="size-6 text-faint" />
        ) : roots.length === 0 ? (
          <Empty icon={<FolderIcon className="size-6" />} title="Aucun dossier partagé">
            {local ? <a className="text-brand" href="#/settings/partage">Choisis les dossiers que ton téléphone peut voir.</a> : "Sur le PC, ouvre Dualo puis Réglages pour choisir les dossiers à partager."}
          </Empty>
        ) : (
          <div className={GRID}>
            {roots.map((r) => (
              <PcFolder key={r.id} root={r} />
            ))}
            {local && (
              <a href="#/settings/partage" className="mt-[9%] flex min-h-28 flex-col items-center justify-center gap-2 rounded-2xl text-sm font-semibold text-muted-foreground border-2 border-dashed border-fg/25 transition-colors hover:border-brand hover:bg-brand/[0.05] hover:text-brand">
                <Plus className="size-6" /> Partager un dossier
              </a>
            )}
          </div>
        )}
      </section>
      <a href="#/history" className="mt-10 flex items-center gap-4 rounded-2xl bg-panel p-4 shadow-[0_18px_34px_-22px_rgb(11_16_32/0.4)]">
        <History className="size-6 text-brand" strokeWidth={1.9} />
        <span className="flex-1">
          <span className="block font-semibold">Passé entre les deux</span>
          <span className="block text-sm text-muted-foreground">Tout ce qui a été envoyé, d'un côté comme de l'autre</span>
        </span>
        <ChevronRight className="size-5 text-faint" />
      </a>
    </div>
  );
}

const GRID = "grid grid-cols-2 gap-x-5 gap-y-7 sm:grid-cols-3 lg:grid-cols-4 sm:gap-x-7 sm:gap-y-9";

function Folder({ to, title, hint, shots, tone = "" }: { to: string; title: string; hint?: string; shots: string[]; tone?: string }) {
  return (
    <a href={to} className={`folder ${tone} ${shots.length === 1 ? "single" : ""}`}>
      <span className="back" />
      {shots.slice(0, 2).map((s) => (
        <img key={s} src={s} alt="" loading="lazy" onError={(e) => (e.currentTarget.style.display = "none")} />
      ))}
      <span className="front">
        <span className="truncate text-[15.5px] font-semibold">{title}</span>
        {hint && <span className="truncate text-[13px]">{hint}</span>}
      </span>
    </a>
  );
}

function PcFolder({ root }: { root: Root }) {
  const [info, setInfo] = useState<{ count: number; shots: string[] } | null>(null);
  useEffect(() => {
    let alive = true;
    api
      .list(root.id, "")
      .then((l) => {
        if (!alive) return;
        const shots = l.entries.filter((e) => e.kind === "image" || e.kind === "video").sort((a, b) => b.mtime - a.mtime);
        setInfo({ count: l.entries.length, shots: shots.slice(0, 2).map((e) => thumbUrl(root.id, e.path, e.mtime)) });
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [root.id]);
  return <Folder to={href({ name: "pc", root: root.id, path: "" })} title={root.name} hint={info ? (info.count ? `${info.count} élément${info.count > 1 ? "s" : ""}` : "Vide") : " "} shots={info?.shots ?? []} />;
}

function PhoneFolder({ kind }: { kind: "photos" | "files" }) {
  const [info, setInfo] = useState<{ count: number; shots: string[] } | null>(null);
  useEffect(() => {
    let alive = true;
    const read =
      kind === "photos"
        ? api.phoneAssets(undefined, "all").then((p) => ({ count: p.total, shots: p.assets.slice(0, 2).map((a) => phoneUrl.thumb(a.src)) }))
        : api.phoneFiles("").then((p) => ({ count: p.entries.length, shots: p.entries.filter((e) => e.kind === "image").slice(0, 2).map((e) => phoneUrl.thumb(`f:${e.path}`)) }));
    read.then((v) => alive && setInfo(v)).catch(() => {});
    return () => {
      alive = false;
    };
  }, [kind]);
  const n = info?.count ?? 0;
  return kind === "photos" ? (
    <Folder tone="aqua" to="#/phone" title="Photos et vidéos" hint={info ? n.toLocaleString("fr-FR") : " "} shots={info?.shots ?? []} />
  ) : (
    <Folder tone="aqua" to="#/phone/files" title="Documents" hint={info ? (n ? `${n} élément${n > 1 ? "s" : ""}` : "Vide") : " "} shots={info?.shots ?? []} />
  );
}

