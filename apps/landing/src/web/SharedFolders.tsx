"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import type { WebText } from "@/content/web";
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from "@/components/ui/breadcrumb";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { canShare, hasPicker, MAX_ENTRIES, type Entry } from "./folders";
import type { Item, Link, State } from "./link";
import { hasThumb, kindOf } from "./preview";
import { bigDialog, Viewer } from "./Viewer";

function FolderIcon({ className = "size-12" }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" className={`shrink-0 ${className}`} aria-hidden="true">
      <path fill="#1d3fc4" d="M4 13a5 5 0 0 1 5-5h9.2a5 5 0 0 1 3.6 1.5l2.4 2.5H39a5 5 0 0 1 5 5v18H4Z" />
      <rect x="4" y="17" width="40" height="24" rx="5" fill="#4f74ff" />
      <rect x="4" y="17" width="40" height="1.6" rx="0.8" fill="#fff" opacity="0.4" />
    </svg>
  );
}
const card = "overflow-hidden rounded-[22px] bg-white shadow-[0_0_0_1px_rgb(11_16_32/0.05),0_24px_50px_-34px_rgb(11_16_32/0.4)]";
const note = "m-auto px-6 py-10 text-center text-[15px] text-muted";

type Kit = { weight: (n: number) => string; ext: (name: string) => ReactNode; save: (i: Item) => void };
type Props = { t: WebText; s: State; link: Link; kit: Kit };

/** Les dossiers partagés par les deux appareils. Celui de l'autre s'ouvre en grand, par-dessus la page. */
export function Folders({ t, s, link, phone, kit }: Props & { phone: boolean }) {
  const f = t.folders, on = s.phase === "on";
  const [path, setPath] = useState<string[]>([]);
  const [file, setFile] = useState<string | null>(null);
  const [can, setCan] = useState({ share: false, hint: false });
  useEffect(() => setCan({ share: canShare(phone), hint: hasPicker() }), [phone]);
  const root = s.theirs.find((d) => d.id === path[0]);

  // fermer un fichier qui arrivait seulement pour être regardé arrête l'envoi
  const look = (name: string | null) => {
    if (file) {
      const key = JSON.stringify([...path, file]), i = s.items.find((x) => x.pull === key);
      if (i?.view && i.state === "move") link.stop(i.id);
    }
    setFile(name);
  };
  const go = (p: string[]) => { look(null); setPath(p); };

  return (
    <section aria-label={f.title} className="mb-10 min-w-0">
      <div className="mb-4 flex min-h-11 items-center justify-between gap-4">
        <h2 className="text-[22px] font-semibold tracking-[-0.02em]">{f.title}</h2>
        {can.share && <button type="button" onClick={() => link.share()} disabled={!on} className="btn-secondary !text-brand h-11 shrink-0 px-4 text-[14px] font-semibold disabled:opacity-45">{f.add}</button>}
      </div>
      {s.theirs.length + s.mine.length === 0 ? (
        <div className={`${card} px-6 py-7 text-[15px] leading-relaxed text-muted`}>
          <p>{(can.share ? f.text : f.none).replace("{n}", s.peer)}</p>
          {can.share && can.hint && !phone && <p className="mt-2">{f.hint}</p>}
        </div>
      ) : (
        <ul className={`${card} divide-y divide-line`}>
          {s.theirs.map((d) => (
            <li key={d.id}>
              <button type="button" onClick={() => go([d.id])} disabled={!on} className="flex w-full items-center gap-3.5 px-4 py-3 text-left transition-colors hover:bg-sunken/60 focus-visible:bg-sunken focus-visible:outline-none disabled:opacity-50">
                <FolderIcon />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px] font-semibold">{d.name}</span>
                  <span className="mt-0.5 block truncate text-[13px] text-muted">{f.theirs.replace("{n}", s.peer)}</span>
                </span>
                <span className="web-act !text-brand">{t.open}</span>
              </button>
            </li>
          ))}
          {s.mine.map((d) => (
            <li key={d.id} className="flex items-center gap-3.5 px-4 py-3">
              <FolderIcon />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[15px] font-semibold">{d.name}</p>
                <p className="mt-0.5 text-[13px] text-muted">{f.mine}</p>
              </div>
              <button type="button" className="web-act" onClick={() => link.unshare(d.id)}>{f.stop}</button>
            </li>
          ))}
        </ul>
      )}
      <Dialog open={!!root} onOpenChange={(o) => !o && go([])}>
        {root && (
          <DialogContent closeLabel={t.net.close} className={bigDialog} onEscapeKeyDown={(e) => { if (file) { e.preventDefault(); look(null); } }}>
            <DialogTitle className="sr-only">{file ?? (path.length > 1 ? path[path.length - 1] : root.name)}</DialogTitle>
            <DialogDescription className="sr-only">{f.theirs.replace("{n}", s.peer)}</DialogDescription>
            <Browser key={JSON.stringify(path)} t={t} s={s} link={link} kit={kit} name={root.name} path={path} go={go} file={file} look={look} />
          </DialogContent>
        )}
      </Dialog>
    </section>
  );
}

function Browser({ t, s, link, kit, name, path, go, file, look }: Props & { name: string; path: string[]; go: (p: string[]) => void; file: string | null; look: (name: string | null) => void }) {
  const f = t.folders, on = s.phase === "on";
  const [list, setList] = useState<Entry[] | null | "wait">("wait");
  const [turn, setTurn] = useState(0);
  const had = useRef(false);
  useEffect(() => {
    if (!on || had.current) return;
    let over = false;
    link.ls(path).then((l) => { if (!over) { had.current = !!l; setList(l); } });
    return () => { over = true; };
    // le chemin ne change pas : chaque dossier a son propre composant (key)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [link, on, turn]);
  const crumbs = [name, ...path.slice(1), ...(file ? [file] : [])];
  const here = path.length > 1 ? path[path.length - 1] : name;
  // un dossier entier refusé : celui qui est ouvert, ou l'un de ceux qu'il contient
  const refused = s.asks[JSON.stringify(path)] === "no" ? here
    : Array.isArray(list) ? list.find((e) => e.d && s.asks[JSON.stringify([...path, e.n])] === "no")?.n : undefined;
  const jump = (i: number) => (i === path.length - 1 ? look(null) : go(path.slice(0, i + 1)));

  return (
    <>
      <div className="flex min-h-[64px] items-center gap-3 border-b border-line py-2.5 pl-5 pr-14">
        <Breadcrumb aria-label={f.title} className="min-w-0 flex-1">
          <BreadcrumbList className="text-[15px]">
            {crumbs.map((c, i) => (
              <span key={i} className="contents">
                {i > 0 && <BreadcrumbSeparator />}
                <BreadcrumbItem className="min-w-0">
                  {i === crumbs.length - 1 ? <BreadcrumbPage className="max-w-[min(420px,60vw)] truncate font-semibold">{c}</BreadcrumbPage>
                    : <BreadcrumbLink asChild><button type="button" onClick={() => jump(i)} className="max-w-[180px] truncate rounded font-semibold text-brand">{c}</button></BreadcrumbLink>}
                </BreadcrumbItem>
              </span>
            ))}
          </BreadcrumbList>
        </Breadcrumb>
        {file ? <Get t={t} s={s} link={link} kit={kit} name={file} path={[...path, file]} />
          : Array.isArray(list) && list.length > 0 && <Get t={t} s={s} link={link} kit={kit} name={here} path={path} whole="all" />}
      </div>
      {!file && refused && <p role="alert" className="border-b border-line bg-red-50 px-5 py-2.5 text-[14px] text-red-700">{f.noZip.replace("{n}", refused)}</p>}
      {!on && <p role="status" className="border-b border-line bg-amber-50 px-5 py-2.5 text-[14px]">{t.lost}</p>}
      {file && <div className="flex min-h-0 flex-1 bg-sunken"><Look t={t} s={s} link={link} path={[...path, file]} /></div>}
      {/* la liste reste en place sous le fichier ouvert : on retrouve sa position en revenant */}
      <div className={`min-h-0 flex-1 overflow-y-auto overscroll-contain ${file ? "hidden" : "flex flex-col"}`}>
        {list === "wait" ? <p className={note} role="status">{f.loading}</p>
          : list === null ? (
            <div className={note}>
              <p>{f.failed}</p>
              <button type="button" onClick={() => { setList("wait"); setTurn(turn + 1); }} disabled={!on} className="web-act mt-4">{t.retry}</button>
            </div>
          )
          : list.length === 0 ? <p className={note}>{f.empty}</p>
          : (
            <ul className="grid grid-cols-2 content-start gap-x-4 gap-y-6 p-5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
              {list.slice(0, MAX_ENTRIES).map((e) => (
                <li key={e.n} className="min-w-0">
                  {e.d ? (
                    <>
                      <button type="button" onClick={() => go([...path, e.n])} disabled={!on} className="web-tile group w-full text-left disabled:opacity-50">
                        <span className="web-tile-box"><FolderIcon className="size-[58%]" /></span>
                        <span title={e.n} className="mt-2.5 block truncate text-[14px] font-semibold">{e.n}</span>
                      </button>
                      <div className="mt-1.5 flex justify-end"><span className="web-get"><Get t={t} s={s} link={link} kit={kit} name={e.n} path={[...path, e.n]} whole="get" /></span></div>
                    </>
                  ) : <FileTile t={t} s={s} link={link} kit={kit} e={e} path={[...path, e.n]} onOpen={() => look(e.n)} />}
                </li>
              ))}
            </ul>
          )}
        {Array.isArray(list) && list.length > MAX_ENTRIES && <p className="px-5 pb-5 text-[13px] text-muted">{f.more}</p>}
      </div>
    </>
  );
}

/** Où en est un fichier de l'autre appareil : pas demandé, en route, arrivé. */
function track(s: State, path: string[]) {
  const key = JSON.stringify(path), item = s.items.find((i) => i.pull === key), ask = s.asks[key];
  const pct = item?.size ? Math.min(100, Math.round((item.done / item.size) * 100)) : 0;
  return { item, ask, pct, moving: item?.state === "move", ready: ask !== "wait" && item?.state === "done" };
}

/** Enregistre le fichier, ou le dossier entier en ZIP (`whole`) : aussitôt s'il est déjà là, sinon dès son arrivée. */
function Get({ t, s, link, kit, name, path, whole }: Props & { name: string; path: string[]; whole?: "all" | "get" }) {
  const { item, ask, pct, moving, ready } = track(s, path);
  const busy = ask === "wait" || moving;
  const label = ask === "wait" ? (whole ? t.folders.packing : t.folders.asked) : moving ? `${pct} %` : ready ? (item!.saved ? t.saved : item!.view ? t.folders.get : t.save) : t.folders[whole ?? "get"];
  return (
    <button type="button" aria-label={`${label} · ${name}`} disabled={busy || (!ready && s.phase !== "on")} onClick={() => (ready ? kit.save(item!) : link.pull(path, false, !!whole))} className="web-act justify-center tabular-nums disabled:opacity-60">
      {label}
    </button>
  );
}

/** Le fichier ouvert : on le demande, on montre où il en est, puis on l'affiche. */
function Look({ t, s, link, path }: Omit<Props, "kit"> & { path: string[] }) {
  const f = t.folders, { item, ask, pct, moving, ready } = track(s, path);
  const asked = useRef(false);
  useEffect(() => {
    if (asked.current || s.phase !== "on") return;
    asked.current = true;
    if (!ready && !moving && ask !== "wait") link.pull(path, true);
  });
  if (ready && item) return <Viewer key={item.id} t={t} i={item} />;
  if (ask === "no" || item?.state === "error" || item?.state === "stopped") return <p className={note}>{f.gone}</p>;
  return (
    <div className="m-auto w-[min(320px,80%)] text-center" role="status">
      <p className="text-[15px] text-muted">{f.opening}</p>
      <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-ink/10"><div className="h-full origin-left rounded-full bg-brand transition-transform duration-150" style={{ transform: `scaleX(${pct / 100})` }} /></div>
    </div>
  );
}

/** L'aperçu, demandé seulement quand le fichier est à l'écran ; en attendant, ou sans aperçu, son extension. */
function Picture({ link, path, on, children }: { link: Link; path: string[]; on: boolean; children: ReactNode }) {
  const box = useRef<HTMLSpanElement>(null);
  const [url, setUrl] = useState("");
  const key = JSON.stringify(path);
  useEffect(() => {
    if (url || !on) return;
    let seen = false, timer: ReturnType<typeof setTimeout> | undefined;
    const eye = new IntersectionObserver(([e]) => {
      seen = e.isIntersecting;
      clearTimeout(timer);
      // un court délai : en faisant défiler vite, on ne demande pas tout ce qui passe
      if (seen) timer = setTimeout(() => link.peek(JSON.parse(key), () => seen).then((u) => { if (u) setUrl(u); }), 120);
    });
    eye.observe(box.current!);
    return () => { seen = false; clearTimeout(timer); eye.disconnect(); };
  }, [link, key, on, url]);
  // eslint-disable-next-line @next/next/no-img-element
  return <span ref={box} className="flex size-full items-center justify-center">{url ? <img src={url} alt="" className="size-full object-cover" /> : children}</span>;
}

function FileTile({ t, s, link, kit, e, path, onOpen }: Props & { e: Entry; path: string[]; onOpen: () => void }) {
  const { ask, ready } = track(s, path), on = s.phase === "on";
  const box = <span className="web-tile-box">{hasThumb(e.n) ? <Picture link={link} path={path} on={on}>{kit.ext(e.n)}</Picture> : kit.ext(e.n)}</span>;
  return (
    <div>
      {kindOf(e.n) ? <button type="button" aria-label={`${t.open} · ${e.n}`} onClick={onOpen} disabled={!on && !ready} className="web-tile w-full">{box}</button> : box}
      <p title={e.n} className="mt-2.5 truncate text-[14px] font-semibold">{e.n}</p>
      <div className="mt-1.5 flex items-center justify-between gap-2">
        <p className={`text-[13px] tabular-nums ${ask === "no" ? "text-red-600" : "text-muted"}`}>{ask === "no" ? t.folders.gone : kit.weight(e.s ?? 0)}</p>
        <span className="web-get"><Get t={t} s={s} link={link} kit={kit} name={e.n} path={path} /></span>
      </div>
    </div>
  );
}
