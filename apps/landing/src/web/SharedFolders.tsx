"use client";

import { useEffect, useState, type ReactNode } from "react";
import type { WebText } from "@/content/web";
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from "@/components/ui/breadcrumb";
import { canShare, hasPicker, MAX_ENTRIES, type Entry } from "./folders";
import type { Item, Link, State } from "./link";

function FolderIcon() {
  return (
    <svg viewBox="0 0 48 48" className="size-12 shrink-0" aria-hidden="true">
      <path fill="#1d3fc4" d="M4 13a5 5 0 0 1 5-5h9.2a5 5 0 0 1 3.6 1.5l2.4 2.5H39a5 5 0 0 1 5 5v18H4Z" />
      <rect x="4" y="17" width="40" height="24" rx="5" fill="#4f74ff" />
      <rect x="4" y="17" width="40" height="1.6" rx="0.8" fill="#fff" opacity="0.4" />
    </svg>
  );
}
const Chevron = () => (
  <svg viewBox="0 0 12 12" className="mr-1 size-3 shrink-0 text-faint" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m4 2 4 4-4 4" /></svg>
);
const card = "overflow-hidden rounded-[22px] bg-white shadow-[0_0_0_1px_rgb(11_16_32/0.05),0_24px_50px_-34px_rgb(11_16_32/0.4)]";
const note = "px-6 py-10 text-center text-[15px] text-muted";

function FolderRow({ name, note, onOpen, disabled }: { name: string; note?: string; onOpen: () => void; disabled?: boolean }) {
  return (
    <button type="button" onClick={onOpen} disabled={disabled} className="flex w-full items-center gap-3.5 px-4 py-3 text-left transition-colors hover:bg-sunken/60 focus-visible:bg-sunken focus-visible:outline-none disabled:opacity-50">
      <FolderIcon />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[15px] font-semibold">{name}</span>
        {note && <span className="mt-0.5 block truncate text-[13px] text-muted">{note}</span>}
      </span>
      <Chevron />
    </button>
  );
}

type Kit = { weight: (n: number) => string; ext: (name: string) => ReactNode; save: (i: Item) => void };

/** Les dossiers partagés par les deux appareils, et ce qu'il y a dedans. */
export function Folders({ t, s, link, phone, kit }: { t: WebText; s: State; link: Link; phone: boolean; kit: Kit }) {
  const f = t.folders, on = s.phase === "on";
  const [path, setPath] = useState<string[]>([]);
  const [can, setCan] = useState({ share: false, hint: false });
  useEffect(() => setCan({ share: canShare(phone), hint: hasPicker() }), [phone]);
  const root = s.theirs.find((d) => d.id === path[0]);

  return (
    <section aria-label={f.title} className="mb-10 min-w-0">
      <div className="mb-4 flex min-h-11 items-center justify-between gap-4">
        <h2 className="text-[22px] font-semibold tracking-[-0.02em]">{f.title}</h2>
        {can.share && <button type="button" onClick={() => link.share()} disabled={!on} className="btn-secondary !text-brand h-11 shrink-0 px-4 text-[14px] font-semibold disabled:opacity-45">{f.add}</button>}
      </div>
      {root ? (
        <Browser key={JSON.stringify(path)} t={t} s={s} link={link} kit={kit} name={root.name} path={path} go={setPath} />
      ) : s.theirs.length + s.mine.length === 0 ? (
        <div className={`${card} px-6 py-7 text-[15px] leading-relaxed text-muted`}>
          <p>{(can.share ? f.text : f.none).replace("{n}", s.peer)}</p>
          {can.share && can.hint && !phone && <p className="mt-2">{f.hint}</p>}
        </div>
      ) : (
        <ul className={`${card} divide-y divide-line`}>
          {s.theirs.map((d) => <li key={d.id}><FolderRow name={d.name} note={f.theirs.replace("{n}", s.peer)} onOpen={() => setPath([d.id])} disabled={!on} /></li>)}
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
    </section>
  );
}

function Browser({ t, s, link, kit, name, path, go }: { t: WebText; s: State; link: Link; kit: Kit; name: string; path: string[]; go: (p: string[]) => void }) {
  const f = t.folders, on = s.phase === "on";
  const [list, setList] = useState<Entry[] | null | "wait">("wait");
  const [turn, setTurn] = useState(0);
  useEffect(() => {
    if (!on) return;
    let over = false;
    link.ls(path).then((l) => !over && setList(l));
    return () => { over = true; };
    // le chemin ne change pas : chaque dossier a son propre composant (key)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [link, on, turn]);
  const crumbs = [name, ...path.slice(1)];

  return (
    <div className={card}>
      <Breadcrumb aria-label={f.title} className="border-b border-line px-5 py-3.5">
        <BreadcrumbList className="text-[14px]">
          <BreadcrumbItem><BreadcrumbLink asChild><button type="button" onClick={() => go([])} className="rounded font-semibold text-brand">{f.all}</button></BreadcrumbLink></BreadcrumbItem>
          {crumbs.map((c, i) => (
            <span key={i} className="contents">
              <BreadcrumbSeparator />
              <BreadcrumbItem className="min-w-0">
                {i === crumbs.length - 1 ? <BreadcrumbPage className="max-w-[220px] truncate font-semibold">{c}</BreadcrumbPage>
                  : <BreadcrumbLink asChild><button type="button" onClick={() => go(path.slice(0, i + 1))} className="max-w-[160px] truncate rounded font-semibold text-brand">{c}</button></BreadcrumbLink>}
              </BreadcrumbItem>
            </span>
          ))}
        </BreadcrumbList>
      </Breadcrumb>
      {list === "wait" ? <p className={note} role="status">{f.loading}</p>
        : list === null ? (
          <div className={note}>
            <p>{f.failed}</p>
            <button type="button" onClick={() => { setList("wait"); setTurn(turn + 1); }} disabled={!on} className="web-act mt-4">{t.retry}</button>
          </div>
        )
        : list.length === 0 ? <p className={note}>{f.empty}</p>
        : (
          <ul className="max-h-[460px] divide-y divide-line overflow-y-auto overscroll-contain">
            {list.slice(0, MAX_ENTRIES).map((e) => (
              <li key={e.n}>
                {e.d ? <FolderRow name={e.n} onOpen={() => go([...path, e.n])} disabled={!on} /> : <FileRow t={t} s={s} link={link} kit={kit} e={e} path={[...path, e.n]} />}
              </li>
            ))}
          </ul>
        )}
      {Array.isArray(list) && list.length > MAX_ENTRIES && <p className="border-t border-line px-5 py-3 text-[13px] text-muted">{f.more}</p>}
    </div>
  );
}

function FileRow({ t, s, link, kit, e, path }: { t: WebText; s: State; link: Link; kit: Kit; e: Entry; path: string[] }) {
  const f = t.folders, key = JSON.stringify(path);
  const item = s.items.find((i) => i.pull === key), ask = s.asks[key];
  const busy = ask === "wait" || item?.state === "move";
  const ready = !busy && item?.state === "done";
  const pct = item?.size ? Math.min(100, Math.round((item.done / item.size) * 100)) : 0;
  const label = ask === "wait" ? f.asked : item?.state === "move" ? `${pct} %` : ready ? (item.saved ? t.saved : t.save) : f.get;
  return (
    <div className="flex items-center gap-3.5 px-4 py-3">
      {kit.ext(e.n)}
      <div className="min-w-0 flex-1">
        <p className="truncate text-[15px] font-semibold">{e.n}</p>
        <p className={`mt-0.5 text-[13px] tabular-nums ${ask === "no" ? "text-red-600" : "text-muted"}`}>{ask === "no" ? f.gone : kit.weight(e.s ?? 0)}</p>
      </div>
      <button type="button" aria-label={`${label} · ${e.n}`} disabled={busy || (!ready && s.phase !== "on")} onClick={() => (ready ? kit.save(item) : link.pull(path))} className={`web-act tabular-nums disabled:opacity-60 ${ready && !item.saved ? "strong" : ""}`}>{label}</button>
    </div>
  );
}
