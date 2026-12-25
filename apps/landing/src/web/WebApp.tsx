"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { renderSVG } from "uqr";
import type { WebText } from "@/content/web";
import { Logo } from "@/components/Logo";
import { Phone } from "@/components/devices";
import { Icon3D } from "@/components/Icon3D";
import { Folders } from "./SharedFolders";
import { NetworkHelp } from "./NetworkHelp";
import { ViewerDialog } from "./Viewer";
import { kindOf } from "./preview";
import { Link, MAX_TEXT, type Item, type State } from "./link";

const CODE = /^[A-HJKMNP-Z2-9]{6}$/;
const clean = (s: string) => s.toUpperCase().replace(/[^A-HJKMNP-Z2-9]/g, "").slice(0, 6);
const isIos = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const isPhone = () => isIos() || /Android/.test(navigator.userAgent);
function deviceName() {
  const u = navigator.userAgent;
  if (/iPhone|iPod/.test(u)) return "iPhone";
  if (isIos()) return "iPad";
  if (/Android/.test(u)) return "Android";
  if (/Windows/.test(u)) return "PC Windows";
  if (/Mac/.test(u)) return "Mac";
  return "Linux";
}
function weight(n: number, t: WebText) {
  let i = 0;
  while (n >= 1000 && i < 3) { n /= 1000; i++; }
  return `${n.toLocaleString(t.locale, { maximumFractionDigits: i < 2 || n >= 100 ? 0 : 1 })} ${t.units[i]}`;
}

/** Garde le même objet Link pendant toute la vie de la page, et redessine quand il change. */
const EMPTY: State = { phase: "opening", code: "", host: true, peer: "", ask: "", items: [], mine: [], theirs: [], asks: {} };
function useLink() {
  const [link, setLink] = useState<Link | null>(null);
  useEffect(() => {
    const l = new Link(deviceName());
    setLink(l);
    const start = () => {
      const c = clean(location.hash.slice(1));
      if (CODE.test(c)) l.join(c);
      else l.host();
    };
    // au tour suivant : en développement React monte la page deux fois, et la première instance ne doit rien demander
    const first = setTimeout(start, 0);
    window.addEventListener("hashchange", start);
    return () => { clearTimeout(first); window.removeEventListener("hashchange", start); l.end(); };
  }, []);
  const s = useSyncExternalStore(
    useCallback((fn) => link?.subscribe(fn) ?? (() => {}), [link]),
    () => link?.get() ?? EMPTY,
    () => EMPTY,
  );
  return { link, s };
}

export function WebApp({ t }: { t: WebText }) {
  const { link, s } = useLink();
  const [phone, setPhone] = useState(false);
  useEffect(() => setPhone(isPhone()), []);
  const linked = s.phase === "on" || s.phase === "lost";

  // ne pas perdre un transfert en cours ou un fichier reçu en fermant la page par erreur
  const risky = s.items.some((i) => i.state === "move" || (i.dir === "in" && i.kind === "file" && i.state === "done" && !i.saved && !i.view));
  useEffect(() => {
    if (!risky) return;
    const on = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", on);
    return () => window.removeEventListener("beforeunload", on);
  }, [risky]);

  // l'écran reste allumé pendant la liaison : un téléphone qui s'éteint coupe tout
  useEffect(() => {
    if (!linked || !("wakeLock" in navigator)) return;
    let lock: WakeLockSentinel | undefined, over = false;
    const ask = () => document.visibilityState === "visible" && navigator.wakeLock.request("screen").then((l) => (over ? void l.release() : (lock = l)), () => {});
    ask();
    document.addEventListener("visibilitychange", ask);
    return () => { over = true; document.removeEventListener("visibilitychange", ask); lock?.release().catch(() => {}); };
  }, [linked]);

  const restart = () => {
    if (location.hash) history.replaceState(null, "", location.pathname);
    link?.host(true);
  };
  const leave = () => {
    history.replaceState(null, "", location.pathname);
    link?.leave();
  };

  return (
    <div className="relative flex min-h-dvh flex-col bg-canvas">
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 bg-[url(/bg/hero.webp)] bg-cover bg-bottom opacity-80" />
      <header className="relative z-10 mx-auto flex h-20 w-full max-w-[1100px] items-center gap-3 px-5">
        <a href={t.home} aria-label="Dualo" className="mr-auto"><Logo /></a>
        {linked ? (
          <>
            <span className="flex h-11 min-w-0 items-center gap-2.5 rounded-[14px] bg-white px-4 text-[14px] font-semibold shadow-[0_1px_3px_rgb(11_16_32/0.1)]" role="status">
              <span className={`size-2.5 shrink-0 rounded-full ${s.phase === "on" ? "bg-aqua" : "animate-pulse bg-amber-400"}`} />
              <span className="truncate">{s.peer}</span>
              <span className="hidden font-normal text-muted sm:inline">{s.phase === "on" ? t.linked : "…"}</span>
            </span>
            <button type="button" onClick={leave} className="btn-secondary h-11 shrink-0 px-3.5 text-[14px] font-semibold">{t.leave}</button>
          </>
        ) : (
          <>
            <a href={t.otherHref} aria-label={t.otherLabel} className="rounded-[10px] px-2.5 py-2 text-[13px] font-semibold text-ink/60 hover:bg-ink/[0.05] hover:text-ink">{t.other}</a>
            <a href={t.download} className="btn-secondary !text-brand inline-flex h-11 items-center px-4 text-[14px] font-semibold">{t.getApp}</a>
          </>
        )}
      </header>

      <main className="relative z-10 mx-auto flex w-full max-w-[1100px] flex-1 flex-col px-5 pb-10">
        {linked && link ? (
          <Exchange t={t} s={s} link={link} phone={phone} />
        ) : s.host && s.phase !== "failed" && s.phase !== "offline" && s.phase !== "connecting" ? (
          <Start t={t} s={s} phone={phone} onJoin={(c) => { history.replaceState(null, "", `#${c}`); link?.join(c); }} onNew={() => link?.host(true)} />
        ) : (
          <Status t={t} s={s} onRetry={() => (s.host ? link?.host() : link?.join(s.code))} onBack={restart} />
        )}
      </main>

      <p className="relative z-10 mx-auto max-w-[640px] px-5 pb-7 text-center text-[13px] leading-relaxed text-muted">{t.privacy}</p>
      {s.phase === "asking" && link && <Ask t={t} name={s.ask} onAnswer={(ok) => link.answerAsk(ok)} />}
    </div>
  );
}

/* ------------------------------------------------ avant la liaison */

/** Une touche en relief par caractère, comme sur le clavier. */
function CodeKeys({ code }: { code: string }) {
  return (
    <p className="flex gap-1.5 sm:gap-2" aria-label={code.split("").join(" ")}>
      {(code || "······").split("").map((c, i) => (
        <span key={i} aria-hidden="true" className={`flex h-[52px] w-[42px] items-center justify-center rounded-[12px] bg-[linear-gradient(180deg,#ffffff,#f3f4f7)] text-[24px] font-bold shadow-[inset_0_1px_0_#fff,0_0_0_1px_rgb(11_16_32/0.06),0_5px_0_#c6cad3,0_12px_16px_-6px_rgb(11_16_32/0.4)] sm:h-[60px] sm:w-[50px] sm:text-[28px] ${i === 3 ? "ml-2 sm:ml-3" : ""} ${code ? "" : "text-faint"}`}>
          {c}
        </span>
      ))}
    </p>
  );
}

function Qr({ url, alt }: { url: string; alt: string }) {
  return <div role="img" aria-label={alt} className="[&_svg]:block [&_svg]:size-full" dangerouslySetInnerHTML={{ __html: renderSVG(url, { border: 0, blackColor: "#0b1020", whiteColor: "transparent" }) }} />;
}

function JoinForm({ t, onJoin }: { t: WebText; onJoin: (c: string) => void }) {
  const [v, setV] = useState("");
  return (
    <form className="flex gap-2.5" onSubmit={(e) => { e.preventDefault(); if (CODE.test(v)) onJoin(v); }}>
      <input
        value={v}
        onChange={(e) => setV(clean(e.target.value))}
        aria-label={t.codeLabel}
        placeholder="ABC234"
        autoCapitalize="characters"
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        className="h-14 w-full min-w-0 max-w-[230px] rounded-[14px] bg-white px-4 text-[22px] font-bold tracking-[0.18em] shadow-[inset_0_2px_4px_rgb(11_16_32/0.08),0_0_0_1px_rgb(11_16_32/0.1)] outline-none placeholder:font-semibold placeholder:text-faint/60 focus-visible:shadow-[0_0_0_3px_#2e5bff]"
      />
      <button type="submit" disabled={!CODE.test(v)} className="btn-primary h-14 shrink-0 px-6 text-[16px] font-semibold disabled:opacity-45">{t.join}</button>
    </form>
  );
}

function Start({ t, s, phone, onJoin, onNew }: { t: WebText; s: State; phone: boolean; onJoin: (c: string) => void; onNew: () => void }) {
  const url = s.code && typeof location !== "undefined" ? `${location.origin}${t.self}#${s.code}` : "";
  const [copied, setCopied] = useState(false);
  const code =
    s.phase === "expired" ? (
      <div className="flex flex-wrap items-center gap-4">
        <p className="text-[16px] text-muted">{t.expired}</p>
        <button type="button" onClick={onNew} className="btn-primary h-12 px-5 text-[15px] font-semibold">{t.newCode}</button>
      </div>
    ) : (
      <CodeKeys code={s.code} />
    );
  const qr = url && s.phase !== "expired" ? <Qr url={url} alt={t.qrAlt} /> : <p className="flex aspect-square items-center justify-center text-center text-[14px] text-muted">{s.phase === "expired" ? t.expired : t.preparing}</p>;

  if (phone)
    return (
      <div className="pt-6">
        <h1 className="t-h2">{t.titlePhone}</h1>
        <p className="mt-4 text-[17px] leading-relaxed text-muted">{t.leadPhone}</p>
        <div className="mt-7"><JoinForm t={t} onJoin={onJoin} /></div>
        <NetworkHelp t={t} />
        <p className="mb-5 mt-12 text-[15px] text-muted">{t.showMine}</p>
        <div className="mb-7 w-[210px] rounded-[24px] bg-white p-5 shadow-[0_24px_50px_-30px_rgb(11_16_32/0.5)]">{qr}</div>
        {code}
      </div>
    );
  return (
    <div className="grid flex-1 items-center gap-12 py-8 lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-20">
      <div>
        <h1 className="t-h2 !text-[clamp(2.5rem,5.6vw,4.5rem)]">{t.titlePc}</h1>
        <p className="t-lead mt-5 max-w-[500px] text-muted">{t.leadPc}</p>
        <p className="mb-4 mt-10 max-w-[460px] text-[15px] text-muted">{t.orType}</p>
        <div className="flex flex-wrap items-center gap-x-6 gap-y-5">
          {code}
          {url && s.phase !== "expired" && (
            <button
              type="button"
              onClick={() => navigator.clipboard.writeText(url).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1600); }, () => {})}
              className="text-[15px] font-semibold text-brand underline-offset-4 hover:underline"
            >
              {copied ? t.copied : t.copyLink}
            </button>
          )}
        </div>
        <p className="mb-3 mt-12 text-[15px] text-muted">{t.haveCode}</p>
        <JoinForm t={t} onJoin={onJoin} />
        <NetworkHelp t={t} />
      </div>
      <div className="mx-auto w-[260px] lg:w-[300px]">
        <Phone>
          <div className="flex size-full flex-col items-center justify-center bg-white px-[13%]"><div className="w-full">{qr}</div></div>
        </Phone>
      </div>
    </div>
  );
}

/** Attente ou souci pendant la liaison : un message, et quoi faire. */
function Status({ t, s, onRetry, onBack }: { t: WebText; s: State; onRetry: () => void; onBack: () => void }) {
  const busy = s.phase === "joining" || s.phase === "connecting" || s.phase === "opening";
  const [title, body] = {
    joining: [t.joining, t.joiningText], connecting: [t.connecting, t.connectingText], opening: [t.connecting, t.connectingText],
    refused: [t.refused, t.refusedText], badcode: [t.badcode, t.badcodeText], failed: [t.failed, t.failedText], offline: [t.offline, t.offlineText],
  }[s.phase as "joining"];
  return (
    <div className="flex flex-1 flex-col items-center justify-center py-14 text-center" role="status">
      <Pairing busy={busy} />
      <h1 className="t-h2-left mt-10 max-w-[560px]">{title}</h1>
      <p className="mt-4 max-w-[460px] text-[17px] leading-relaxed text-muted">{body}</p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        {!busy && s.phase !== "badcode" && <button type="button" onClick={onRetry} className="btn-primary h-12 px-6 text-[15px] font-semibold">{t.retry}</button>}
        {s.phase === "failed" && <NetworkHelp t={t} button />}
        <button type="button" onClick={onBack} className="btn-secondary h-12 px-5 text-[15px] font-semibold">{busy ? t.cancel : t.back}</button>
      </div>
    </div>
  );
}

/** Les deux moitiés du logo se rapprochent pendant la connexion, et restent écartées en cas de souci. */
function Pairing({ busy }: { busy: boolean }) {
  return (
    <svg viewBox="-40 0 336 256" className="h-24 overflow-visible" aria-hidden="true">
      <path className={busy ? "web-half-l" : ""} transform={busy ? undefined : "translate(-34 0)"} fill="#14D9C4" d="M103 30 H39 C24.7 30 13 41.7 13 56 V200 C13 214.3 24.7 226 39 226 H103 L59 182 H59 V74 H59 Z" />
      <path className={busy ? "web-half-r" : ""} transform={busy ? undefined : "translate(34 0)"} fill="#2E5BFF" d="M141 30 H145 A98 98 0 0 1 145 226 H141 L97 182 H145 A52 54 0 0 0 145 74 H97 Z" />
    </svg>
  );
}

function Ask({ t, name, onAnswer }: { t: WebText; name: string; onAnswer: (ok: boolean) => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { ref.current?.showModal(); }, []);
  return (
    <dialog ref={ref} onCancel={(e) => { e.preventDefault(); onAnswer(false); }} aria-labelledby="ask" className="m-auto w-[min(440px,calc(100vw-32px))] rounded-[24px] bg-white p-7 text-ink shadow-[0_40px_90px_-30px_rgb(11_16_32/0.6)] backdrop:bg-ink/45">
      <p className="text-[14px] font-semibold text-brand">{t.askTitle}</p>
      <h2 id="ask" className="mt-2 text-[24px] font-semibold leading-tight tracking-[-0.02em]">{t.ask.replace("{n}", name)}</h2>
      <p className="mt-3 text-[15px] leading-relaxed text-muted">{t.askText}</p>
      <div className="mt-7 flex justify-end gap-3">
        <button type="button" onClick={() => onAnswer(false)} className="btn-secondary h-12 px-5 text-[15px] font-semibold">{t.refuse}</button>
        <button type="button" onClick={() => onAnswer(true)} className="btn-primary h-12 px-6 text-[15px] font-semibold">{t.allow}</button>
      </div>
    </dialog>
  );
}

/* ------------------------------------------------ une fois reliés */

function save(i: Item, link: Link) {
  if (!i.blob || !i.url) return;
  const file = new File([i.blob], i.name, { type: i.blob.type });
  // sur iPhone, la feuille de partage permet « Enregistrer l'image » dans Photos
  if (isIos() && navigator.canShare?.({ files: [file] })) return void navigator.share({ files: [file] }).then(() => link.saved(i.id), () => {});
  const a = document.createElement("a");
  a.href = i.url;
  a.download = i.name;
  a.click();
  link.saved(i.id);
}

function Exchange({ t, s, link, phone }: { t: WebText; s: State; link: Link; phone: boolean }) {
  const [over, setOver] = useState(false);
  const files = useRef<HTMLInputElement>(null), media = useRef<HTMLInputElement>(null);
  const [text, setText] = useState("");
  const [open, setOpen] = useState("");
  const on = s.phase === "on";

  // déposer n'importe où dans la page, ou coller une image ou un fichier
  useEffect(() => {
    let depth = 0;
    const has = (e: DragEvent) => !!e.dataTransfer?.types.includes("Files");
    const enter = (e: DragEvent) => { if (has(e)) { e.preventDefault(); depth++; setOver(true); } };
    const leave = (e: DragEvent) => { if (has(e) && --depth <= 0) { depth = 0; setOver(false); } };
    const hover = (e: DragEvent) => { if (has(e)) e.preventDefault(); };
    const drop = (e: DragEvent) => { if (!has(e)) return; e.preventDefault(); depth = 0; setOver(false); link.addFiles(e.dataTransfer!.files); };
    const paste = (e: ClipboardEvent) => { if (e.clipboardData?.files.length) { e.preventDefault(); link.addFiles(e.clipboardData.files); } };
    window.addEventListener("dragenter", enter); window.addEventListener("dragleave", leave); window.addEventListener("dragover", hover); window.addEventListener("drop", drop); window.addEventListener("paste", paste);
    return () => { window.removeEventListener("dragenter", enter); window.removeEventListener("dragleave", leave); window.removeEventListener("dragover", hover); window.removeEventListener("drop", drop); window.removeEventListener("paste", paste); };
  }, [link]);

  const pick = (e: React.ChangeEvent<HTMLInputElement>) => { if (e.target.files?.length) link.addFiles(e.target.files); e.target.value = ""; };
  const submit = () => { if (link.sendText(text)) setText(""); };
  const ready = s.items.filter((i) => i.dir === "in" && i.kind === "file" && i.state === "done" && !i.saved && !i.view);

  // un fichier demandé dans un dossier partagé s'enregistre dès son arrivée ; sur iPhone il faut toucher « Enregistrer »
  const kept = useRef(new Set<string>());
  useEffect(() => {
    if (isIos()) return;
    for (const i of s.items) if (i.pull && !i.view && i.state === "done" && !kept.current.has(i.id)) { kept.current.add(i.id); if (!i.saved) save(i, link); }
  }, [s.items, link]);

  const saveAll = async () => {
    if (isIos()) {
      const all = ready.map((i) => new File([i.blob!], i.name, { type: i.blob!.type }));
      if (navigator.canShare?.({ files: all })) return void navigator.share({ files: all }).then(() => ready.forEach((i) => link.saved(i.id)), () => {});
    }
    for (const i of ready) { save(i, link); await new Promise((r) => setTimeout(r, 350)); }
  };

  return (
    <div className="grid gap-8 pt-4 lg:grid-cols-[430px_minmax(0,1fr)] lg:gap-14">
      <section aria-label={t.send}>
        {!on && (
          <div role="status" className="mb-6 rounded-[16px] bg-white p-4 text-[15px] shadow-[0_0_0_1px_rgb(11_16_32/0.06)]">
            <p className="font-semibold">{t.lost}</p>
            <p className="mt-1 text-muted">{t.lostText}</p>
          </div>
        )}
        <div className={`web-drop ${over ? "over" : ""}`}>
          <Icon3D name="upload" size={60} />
          <h1 className="mt-5 text-[24px] font-semibold leading-tight tracking-[-0.02em]">{over ? t.dropNow : phone ? t.dropPhone.replace("{n}", s.peer) : t.drop}</h1>
          {!phone && <p className="mt-1.5 text-[15px] text-muted">{t.dropText.replace("{n}", s.peer)}</p>}
          <div className="mt-6 flex flex-wrap justify-center gap-2.5">
            {phone && <button type="button" onClick={() => media.current?.click()} className="btn-primary h-12 px-5 text-[15px] font-semibold">{t.photos}</button>}
            <button type="button" onClick={() => files.current?.click()} className={`${phone ? "btn-secondary" : "btn-primary"} h-12 px-5 text-[15px] font-semibold`}>{t.choose}</button>
          </div>
        </div>
        <input ref={files} type="file" multiple hidden onChange={pick} data-testid="files" />
        <input ref={media} type="file" multiple hidden accept="image/*,video/*" onChange={pick} />

        <form className="mt-6 rounded-[20px] bg-white p-3 shadow-[0_0_0_1px_rgb(11_16_32/0.06),0_18px_36px_-26px_rgb(11_16_32/0.4)] focus-within:shadow-[0_0_0_3px_#2e5bff]" onSubmit={(e) => { e.preventDefault(); submit(); }}>
          <textarea
            value={text}
            maxLength={MAX_TEXT}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); submit(); } }}
            aria-label={t.textLabel}
            placeholder={t.textPlaceholder}
            rows={3}
            className="block w-full resize-none bg-transparent px-2 pt-1 text-[16px] leading-relaxed outline-none placeholder:text-muted/80"
          />
          <div className="flex justify-end"><button type="submit" disabled={!text.trim() || !on} className="btn-primary h-11 px-5 text-[15px] font-semibold disabled:opacity-45">{t.send}</button></div>
        </form>
      </section>

      <div className="min-w-0">
      <Folders t={t} s={s} link={link} phone={phone} kit={{ weight: (n) => weight(n, t), ext: (n) => <Ext label={extOf(n)} dir="in" />, save: (i) => save(i, link) }} />
      <section aria-label={t.list}>
        <div className="mb-4 flex min-h-11 items-center justify-between gap-4">
          <h2 className="text-[22px] font-semibold tracking-[-0.02em]">{t.list}</h2>
          {ready.length > 1 && <button type="button" onClick={saveAll} className="btn-secondary !text-brand h-11 px-4 text-[14px] font-semibold">{t.saveAll}</button>}
        </div>
        {s.items.length === 0 ? (
          <div className="rounded-[22px] bg-white px-6 py-10 text-center shadow-[0_0_0_1px_rgb(11_16_32/0.05),0_24px_50px_-34px_rgb(11_16_32/0.4)]">
            <p className="text-[17px] font-semibold">{t.empty}</p>
            <p className="mt-1.5 text-[15px] text-muted">{t.emptyText}</p>
          </div>
        ) : (
          <ul className="divide-y divide-line overflow-hidden rounded-[22px] bg-white shadow-[0_0_0_1px_rgb(11_16_32/0.05),0_24px_50px_-34px_rgb(11_16_32/0.4)]">
            {s.items.map((i) => <Row key={i.id} t={t} i={i} link={link} onOpen={() => setOpen(i.id)} />)}
          </ul>
        )}
        <ViewerDialog t={t} i={s.items.find((i) => i.id === open)} onClose={() => setOpen("")} onSave={(i) => save(i, link)} />
        {ready.length > 0 && <p className="mt-4 text-[14px] text-muted">{t.keep}</p>}
      </section>
      </div>
    </div>
  );
}

function Row({ t, i, link, onOpen }: { t: WebText; i: Item; link: Link; onOpen: () => void }) {
  const [copied, setCopied] = useState(false);
  const pct = i.size ? Math.min(100, Math.round((i.done / i.size) * 100)) : 0;
  const url = i.kind === "text" && /^https?:\/\/\S+$/.test(i.text!) ? i.text : null;
  const way = i.dir === "in" ? t.in : t.out;
  const note =
    i.kind === "text" ? way
    : i.state === "wait" ? `${weight(i.size, t)} · ${t.waiting}`
    : i.state === "move" ? `${weight(Math.min(i.done, i.size), t)} / ${weight(i.size, t)}`
    : i.state === "stopped" ? t.stopped
    : i.state === "error" ? t.error
    : `${way} · ${weight(i.size, t)}`;
  const seen = i.dir === "in" && i.kind === "file" && i.state === "done" && !!kindOf(i.name);
  const live = i.state === "wait" || i.state === "move";
  return (
    <li className="flex items-center gap-3.5 px-4 py-3.5">
      {seen ? <button type="button" aria-label={`${t.open} · ${i.name}`} onClick={onOpen} className="shrink-0 rounded-[11px] outline-offset-2 transition-transform hover:scale-105 focus-visible:outline-3 focus-visible:outline-brand"><Thumb i={i} /></button> : <Thumb i={i} />}
      <div className="min-w-0 flex-1">
        <p className={i.kind === "text" ? "line-clamp-3 whitespace-pre-wrap break-words text-[15px] leading-snug" : "truncate text-[15px] font-semibold"}>{i.kind === "text" ? i.text : i.name}</p>
        <p className={`mt-0.5 text-[13px] tabular-nums ${i.state === "error" ? "text-red-600" : "text-muted"}`}>{note}</p>
        {i.state === "move" && (
          <div role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={i.name} className="mt-2 h-1.5 overflow-hidden rounded-full bg-sunken">
            <div className="h-full origin-left rounded-full bg-brand transition-transform duration-150 ease-linear" style={{ transform: `scaleX(${pct / 100})` }} />
          </div>
        )}
      </div>
      {i.kind === "text" && i.dir === "in" && (
        <>
          {url && <a href={url} target="_blank" rel="noopener noreferrer" className="web-act">{t.open}</a>}
          <button type="button" className="web-act" onClick={() => navigator.clipboard.writeText(i.text!).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1600); }, () => {})}>{copied ? t.copied : t.copy}</button>
        </>
      )}
      {i.dir === "in" && i.kind === "file" && i.state === "done" && <button type="button" className={`web-act ${i.saved || i.view ? "" : "strong"}`} onClick={() => save(i, link)}>{i.saved ? t.saved : t.save}</button>}
      {i.dir === "out" && (i.state === "stopped" || i.state === "error") && <button type="button" className="web-act" onClick={() => link.retry(i.id)}>{t.retry}</button>}
      <button type="button" aria-label={live ? t.stop : t.remove} title={live ? t.stop : t.remove} onClick={() => (live ? link.stop(i.id) : link.remove(i.id))} className="-mr-1.5 flex size-10 shrink-0 items-center justify-center rounded-[11px] text-faint transition-colors hover:bg-sunken hover:text-ink">
        <svg viewBox="0 0 12 12" className="size-3" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="m2 2 8 8M10 2l-8 8" /></svg>
      </button>
    </li>
  );
}

/** Miniature de l'image, ou page aux couleurs de Dualo avec l'extension du fichier. */
function Thumb({ i }: { i: Item }): ReactNode {
  // eslint-disable-next-line @next/next/no-img-element
  if (i.url && i.type.startsWith("image/")) return <img src={i.url} alt="" className="size-12 shrink-0 rounded-[11px] object-cover" />;
  return <Ext label={i.kind === "text" ? "Aa" : extOf(i.name)} dir={i.dir} big={i.kind === "text"} />;
}
const extOf = (name: string) => (name.match(/\.([a-z0-9]{1,4})$/i)?.[1] ?? "•").toUpperCase();
function Ext({ label, dir, big }: { label: string; dir: Item["dir"]; big?: boolean }) {
  return (
    <span aria-hidden="true" className={`flex size-12 shrink-0 items-center justify-center rounded-[11px] font-bold ${big ? "text-[17px]" : "text-[12px]"} ${dir === "in" ? "bg-[linear-gradient(180deg,#4decd9,#14d9c4)] text-[#06211e]" : "bg-[linear-gradient(180deg,#5d80ff,#2e5bff)] text-white"}`}>
      {label}
    </span>
  );
}
