import { useEffect, useState } from "react";
import { Check, ClipboardPaste, Copy, FileIcon, Paperclip, Send } from "lucide-react";
import { toast } from "sonner";
import { api, type Clip } from "./api";
import { words } from "./os";
import { Button } from "./ui";

/** Copy to this device's clipboard, also on http pages where navigator.clipboard is missing. */
async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    /* fall back below */
  }
  const ta = document.createElement("textarea");
  ta.value = text;
  ta.setAttribute("readonly", "");
  ta.style.cssText = "position:fixed;top:0;left:0;opacity:0;font-size:16px";
  document.body.appendChild(ta);
  ta.select();
  ta.setSelectionRange(0, text.length);
  let ok = false;
  try {
    ok = document.execCommand("copy");
  } catch {
    ok = false;
  }
  ta.remove();
  return ok;
}

function ago(t: number) {
  if (!t) return "";
  const s = Math.round((Date.now() - t) / 1000);
  if (s < 60) return "à l'instant";
  if (s < 3600) return `il y a ${Math.round(s / 60)} min`;
  return new Date(t).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
}

export function ClipboardPage({ local }: { local: boolean }) {
  const [clip, setClip] = useState<Clip | null>(null);
  const [draft, setDraft] = useState("");
  const [copied, setCopied] = useState(false);
  const [sending, setSending] = useState(false);

  useEffect(() => {
    let stop = false;
    const load = () => api.clipboard().then((c) => !stop && setClip(c)).catch(() => {});
    load();
    const t = setInterval(load, 2000);
    return () => {
      stop = true;
      clearInterval(t);
    };
  }, []);

  if (clip && !clip.enabled) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-10 text-sm text-muted-foreground">
        Le presse-papiers partagé est désactivé. {local ? <a className="text-primary underline" href="#/settings/partage">Réglages</a> : "Active-le dans les réglages du PC."}
      </div>
    );
  }

  const send = async () => {
    if (!draft.trim()) return;
    setSending(true);
    try {
      const c = await api.sendClipboard(draft);
      setClip({ ...c, text: draft });
      setDraft("");
      toast.success(local ? "Envoyé aux téléphones connectés" : "Copié dans le presse-papiers du PC");
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="mx-auto max-w-2xl space-y-8 px-4 pt-2 pb-6 md:pt-4 animate-rise">
      <h1 className="display hidden text-4xl md:block">Presse-papiers</h1>
      <section>
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="font-semibold">Presse-papiers du PC</h2>
          {clip?.changedAt ? <span className="text-xs text-muted-foreground">{clip.from} · {ago(clip.changedAt)}</span> : null}
        </div>
        <div className="mt-3 rounded-2xl border border-line bg-panel">
          {clip === null ? (
            <p className="px-4 py-3.5 text-sm">…</p>
          ) : clip.kind === "image" ? (
            <img src={`/api/clipboard/file/${clip.image}`} alt="Image copiée" className="max-h-72 w-full rounded-2xl object-contain p-2" />
          ) : clip.kind === "files" ? (
            <ul className="divide-y divide-line px-4 py-1.5 text-sm">
              {clip.files.map((f) => (
                <li key={f.name} className="flex items-center gap-3 py-2">
                  <FileIcon className="size-4 text-muted-foreground" />
                  <span className="min-w-0 flex-1 truncate">{f.name}</span>
                  <span className="text-xs text-muted-foreground tabular-nums">{(f.size / 1048576).toFixed(1)} Mo</span>
                </li>
              ))}
            </ul>
          ) : (
            <pre className="max-h-72 min-h-20 overflow-auto whitespace-pre-wrap break-words px-4 py-3.5 font-sans text-sm">
              {clip.text || <span className="text-muted-foreground">Vide</span>}
            </pre>
          )}
          {!local && clip?.kind === "text" && clip.text ? (
            <div className="border-t border-line p-2">
              <Button
                variant="soft"
                onClick={async () => {
                  if (await copyText(clip.text)) {
                    setCopied(true);
                    setTimeout(() => setCopied(false), 1500);
                  } else toast.error("Copie refusée par le navigateur");
                }}
              >
                {copied ? <Check className="size-4" /> : <Copy className="size-4" />} {copied ? "Copié" : "Copier sur cet appareil"}
              </Button>
            </div>
          ) : null}
        </div>
        <p className="mt-2 text-xs text-muted-foreground">
          {words().copy} sur le PC (texte, capture d'écran, fichiers dans {words().files}) : c'est envoyé tout seul aux téléphones où l'app Dualo est ouverte. Texte et images vont dans leur presse-papiers, les fichiers dans Photos ou Fichiers › Dualo.
        </p>
      </section>

      <section>
        <h2 className="font-semibold">{local ? "Envoyer aux téléphones" : "Mettre dans le presse-papiers du PC"}</h2>
        <textarea
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) void send();
          }}
          placeholder="Colle ou tape du texte ici"
          rows={4}
          className="mt-3 w-full resize-y rounded-2xl border border-line bg-panel px-4 py-3 text-base outline-none focus-visible:ring-2 focus-visible:ring-ring md:text-sm"
        />
        <div className="mt-2 flex flex-wrap gap-2">
          <Button variant="primary" onClick={send} disabled={!draft.trim() || sending}>
            <Send className="size-4" /> Envoyer
          </Button>
          {!local && <label className="inline-flex">
            <input
              type="file"
              className="hidden"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                e.target.value = "";
                if (!f) return;
                setSending(true);
                try {
                  setClip(await api.sendClipboardFile(f));
                  toast.success(`Dans le presse-papiers du PC : ${words().paste} pour coller`);
                } catch (err) {
                  toast.error((err as Error).message);
                } finally {
                  setSending(false);
                }
              }}
            />
            <span className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-xl border border-line bg-card px-3.5 text-sm font-medium hover:bg-accent">
              <Paperclip className="size-4" /> Fichier ou image
            </span>
          </label>}
          {window.isSecureContext && navigator.clipboard?.readText ? (
            <Button
              variant="soft"
              onClick={async () => {
                try {
                  setDraft(await navigator.clipboard.readText());
                } catch {
                  toast.error("Lecture du presse-papiers refusée");
                }
              }}
            >
              <ClipboardPaste className="size-4" /> Coller
            </Button>
          ) : null}
        </div>
      </section>
    </div>
  );
}
