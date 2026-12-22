import { useRef, useState } from "react";
import { ChevronRight, Clipboard, CloudUpload, Folder, History, Tv, Video } from "lucide-react";
import type { Root } from "./api";
import { Button } from "./ui";
import { useUploads } from "./Uploads";

const LAST = "dualo.share.root";

/** Phone in a browser: everything it can give to the PC. (The app has its own page for that.) */
export function SharePage({ name, roots }: { name: string; roots: Root[] | null }) {
  const { send } = useUploads();
  const input = useRef<HTMLInputElement>(null);
  const [picked, setPicked] = useState(() => {
    try {
      return localStorage.getItem(LAST) ?? "";
    } catch {
      return "";
    }
  });
  const root = roots?.find((r) => r.id === picked) ?? roots?.[0];

  return (
    <div className="mx-auto w-full max-w-xl px-5 pt-1 md:pt-8 animate-rise">
      <section className="rounded-[26px] bg-panel p-5 shadow-[0_18px_34px_-22px_rgb(11_16_32/0.45)]">
        <h2 className="text-xl font-semibold tracking-tight">Envoyer à {name}</h2>
        {root ? (
          <>
            <label className="mt-3 flex items-center gap-2 text-[15px] text-muted-foreground">
              <Folder className="size-5 shrink-0 text-brand" /> dans
              <select
                value={root.id}
                onChange={(e) => {
                  setPicked(e.target.value);
                  try {
                    localStorage.setItem(LAST, e.target.value);
                  } catch {
                    /* private mode */
                  }
                }}
                className="h-11 min-w-0 flex-1 truncate rounded-xl bg-sunken px-3 text-base font-semibold text-fg"
              >
                {roots!.map((r) => (
                  <option key={r.id} value={r.id}>{r.name}</option>
                ))}
              </select>
            </label>
            <Button variant="primary" className="mt-4 h-13 w-full rounded-2xl text-base" icon={<CloudUpload className="size-5" />} onClick={() => input.current?.click()}>
              Choisir des photos ou des fichiers
            </Button>
          </>
        ) : (
          <p className="mt-2 text-[15px] text-muted-foreground">Aucun dossier partagé pour l'instant. Sur le PC, ouvre Dualo, puis Réglages, pour en choisir un.</p>
        )}
        <input
          ref={input}
          type="file"
          multiple
          hidden
          onChange={(e) => {
            const files = Array.from(e.target.files ?? []);
            if (files.length && root) send({ root: root.id, path: "" }, files);
            e.target.value = "";
          }}
        />
      </section>

      <ul className="mt-6 divide-y divide-fg/10">
        {[
          { to: "#/camera", icon: Video, label: "Webcam", hint: "Ta caméra dans les visios du PC" },
          { to: "#/clipboard", icon: Clipboard, label: "Presse-papiers", hint: "Copie ici, colle là-bas" },
          { to: "#/screen", icon: Tv, label: "Second écran", hint: "Cet appareil affiche l'écran du PC" },
          { to: "#/history", icon: History, label: "Passé entre les deux", hint: "Tout ce qui a été envoyé" },
        ].map((i) => (
          <li key={i.to}>
            <a href={i.to} className="flex items-center gap-4 py-4">
              <i.icon className="size-6 text-brand" strokeWidth={1.9} aria-hidden="true" />
              <span className="min-w-0 flex-1">
                <span className="block text-base font-semibold">{i.label}</span>
                <span className="block text-sm text-muted-foreground">{i.hint}</span>
              </span>
              <ChevronRight className="size-5 text-faint" aria-hidden="true" />
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}
