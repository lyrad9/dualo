import { useRef, useState } from "react";
import { ClipboardPaste, ExternalLink, Mic } from "lucide-react";
import { toast } from "sonner";
import { api } from "./api";
import { Button } from "./ui";

/** Open a link on the PC's browser. */
export function OpenLink() {
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const open = async (u = url) => {
    setBusy(true);
    try {
      await api.openUrl(u);
      toast.success("Ouvert sur le PC");
      setUrl("");
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="rounded-2xl border border-line bg-panel p-4">
      <h2 className="flex items-center gap-2 font-semibold">
        <ExternalLink className="size-4.5" /> Ouvrir un lien sur le PC
      </h2>
      <form
        className="mt-3 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void open();
        }}
      >
        <input
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          inputMode="url"
          placeholder="Colle un lien (https://…)"
          className="h-10 min-w-0 flex-1 rounded-xl border border-line bg-card px-3 text-base outline-none focus-visible:border-brand md:text-sm"
        />
        {window.isSecureContext && navigator.clipboard?.readText ? (
          <Button
            type="button"
            icon={<ClipboardPaste className="size-4" />}
            onClick={async () => {
              try {
                const t = await navigator.clipboard.readText();
                setUrl(t);
                if (/^https?:\/\//i.test(t.trim())) void open(t);
              } catch {
                toast.error("Lecture du presse-papiers refusée");
              }
            }}
          >
            Coller
          </Button>
        ) : null}
        <Button type="submit" variant="primary" disabled={!url.trim() || busy}>
          Ouvrir
        </Button>
      </form>
      <p className="mt-2 text-xs text-muted-foreground">
        Encore plus rapide : depuis Safari ou WhatsApp, bouton Partager › « Ouvrir sur le PC » (raccourci à créer une fois : app Dualo › Partager).
      </p>
    </section>
  );
}

/**
 * Dictation: what you type here (or say with the iPhone keyboard's microphone) is written on the
 * PC as you go, where the cursor is. Corrections are sent as Backspace.
 */
export function Dictate() {
  const [text, setText] = useState("");
  const sent = useRef("");
  const queue = useRef(Promise.resolve());

  const sync = (next: string) => {
    const prev = sent.current;
    let common = 0;
    while (common < prev.length && common < next.length && prev[common] === next[common]) common++;
    const backspaces = [...prev.slice(common)].length;
    const add = next.slice(common);
    sent.current = next;
    if (!backspaces && !add) return;
    queue.current = queue.current
      .then(() => api.typeText(add, backspaces))
      .then(() => undefined)
      .catch((e) => {
        toast.error((e as Error).message);
      });
  };

  return (
    <section className="rounded-2xl border border-line bg-panel p-4">
      <h2 className="flex items-center gap-2 font-semibold">
        <Mic className="size-4.5" /> Dicter sur le PC
      </h2>
      <p className="mt-1 text-xs text-muted-foreground">
        Place le curseur où écrire sur le PC (mail, Word, chat…), puis tape ici ou touche le micro du clavier de l'iPhone et parle : le texte
        s'écrit en direct sur le PC.
      </p>
      <textarea
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          sync(e.target.value);
        }}
        rows={5}
        placeholder="Parle ou écris…"
        className="mt-3 w-full resize-y rounded-xl border border-line bg-card px-3 py-2.5 text-base outline-none focus-visible:border-brand md:text-sm"
      />
      <div className="mt-2 flex justify-end">
        <Button
          onClick={() => {
            // Start a new text: what was written on the PC stays there.
            sent.current = "";
            setText("");
          }}
        >
          Nouveau texte
        </Button>
      </div>
    </section>
  );
}
