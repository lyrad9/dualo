"use client";

import { useEffect, useState } from "react";
import type { WebText } from "@/content/web";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import type { Item } from "./link";
import { kindOf } from "./preview";

const note = "m-auto max-w-[420px] px-6 text-center text-[15px] leading-relaxed text-muted";
const MAX_READ = 500_000;

/** Montre un fichier reçu dans la page, sans l'enregistrer. */
export function Viewer({ t, i }: { t: WebText; i: Item }) {
  const f = t.folders, kind = kindOf(i.name), blob = i.blob;
  const [bad, setBad] = useState(false);
  const [text, setText] = useState<string | null>(null);
  const [pdf, setPdf] = useState("");
  const [inline, setInline] = useState(true);
  useEffect(() => {
    if (!blob) return;
    if (kind === "text") {
      let over = false;
      blob.slice(0, MAX_READ).text().then((x) => !over && setText(x), () => !over && setBad(true));
      return () => { over = true; };
    }
    if (kind === "pdf") {
      const url = URL.createObjectURL(new Blob([blob], { type: "application/pdf" }));
      setPdf(url);
      // un téléphone n'affiche pas un PDF au milieu d'une page, ou seulement sa première page
      setInline(navigator.pdfViewerEnabled && !/iPhone|iPad|iPod|Android/.test(navigator.userAgent) && navigator.maxTouchPoints !== 5);
      return () => URL.revokeObjectURL(url);
    }
  }, [blob, kind]);

  if (!kind || !blob || bad) return <p className={note}>{f.noView}</p>;
  if (kind === "text")
    return (
      <div className="size-full overflow-auto bg-white p-5">
        <pre className="whitespace-pre-wrap break-words font-mono text-[14px] leading-relaxed">{text}</pre>
        {blob.size > MAX_READ && <p className="mt-5 text-[14px] text-muted">{f.cut}</p>}
      </div>
    );
  if (kind === "pdf")
    return !pdf ? null : inline ? <iframe src={pdf} title={i.name} className="size-full border-0 bg-white" />
      : <a href={pdf} target="_blank" rel="noopener" className="btn-primary m-auto inline-flex h-12 items-center px-6 text-[15px] font-semibold">{t.open}</a>;
  if (kind === "audio") return <audio src={i.url} controls autoPlay onError={() => setBad(true)} className="m-auto w-[min(480px,90%)]" />;
  if (kind === "video") return <video src={i.url} controls autoPlay playsInline onError={() => setBad(true)} className="m-auto max-h-full max-w-full bg-black" />;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={i.url} alt={i.name} onError={() => setBad(true)} className="m-auto max-h-full max-w-full object-contain" />;
}

export const bigDialog = "flex h-[min(860px,calc(100dvh-2rem))] flex-col gap-0 overflow-hidden rounded-[24px] border-0 bg-white p-0 sm:max-w-[min(1100px,calc(100%-2rem))]";

/** Un fichier de la liste « Passé entre les deux », ouvert en grand. */
export function ViewerDialog({ t, i, onClose, onSave }: { t: WebText; i: Item | undefined; onClose: () => void; onSave: (i: Item) => void }) {
  return (
    <Dialog open={!!i} onOpenChange={(o) => !o && onClose()}>
      {i && (
        <DialogContent closeLabel={t.net.close} className={bigDialog}>
          <div className="flex min-h-[64px] items-center gap-3 border-b border-line py-2.5 pl-5 pr-14">
            <DialogTitle className="min-w-0 flex-1 truncate text-[16px]">{i.name}</DialogTitle>
            <DialogDescription className="sr-only">{t.in}</DialogDescription>
            <button type="button" className={`web-act ${i.saved ? "" : "strong"}`} onClick={() => onSave(i)}>{i.saved ? t.saved : t.save}</button>
          </div>
          <div className="flex min-h-0 flex-1 bg-sunken"><Viewer key={i.id} t={t} i={i} /></div>
        </DialogContent>
      )}
    </Dialog>
  );
}
