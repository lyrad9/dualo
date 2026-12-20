import { toast } from "sonner";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { CheckCircle2, ChevronDown, CircleAlert, Upload as UploadIcon, X } from "lucide-react";
import { galleryCount, resetGalleryCount, upload, type UploadTarget } from "./api";
import { IconButton } from "./ui";

type Item = {
  id: number;
  name: string;
  size: number;
  progress: number;
  status: "sending" | "done" | "error" | "cancelled";
  error?: string;
  cancel?: () => void;
};
type Ctx = { send: (target: UploadTarget, files: File[]) => void };

const UploadCtx = createContext<Ctx>({ send: () => {} });
export const useUploads = () => useContext(UploadCtx);

/** Fires when uploads into a folder have finished, so the explorer can refresh. */
export const UPLOADED_EVENT = "dualo:uploaded";

export function UploadProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<Item[]>([]);
  const [collapsed, setCollapsed] = useState(false);
  const nextId = useRef(1);

  const patch = (id: number, p: Partial<Item>) => setItems((list) => list.map((i) => (i.id === id ? { ...i, ...p } : i)));

  const send = useCallback((target: UploadTarget, files: File[]) => {
    setCollapsed(false);
    // Two at a time: fast enough on Wi-Fi without starving the video stream.
    const queue = files.map((file) => ({ file, id: nextId.current++ }));
    setItems((list) => [
      ...list.filter((i) => i.status === "sending"),
      ...queue.map(({ file, id }) => ({ id, name: file.name, size: file.size, progress: 0, status: "sending" as const })),
    ]);
    let cursor = 0;
    let active = 0;
    const pump = () => {
      while (active < 2 && cursor < queue.length) {
        const { file, id } = queue[cursor++];
        active++;
        const job = upload(target, file, (f) => patch(id, { progress: f }));
        patch(id, { cancel: job.cancel });
        job.promise
          .then(() => patch(id, { status: "done", progress: 1 }))
          .catch((e: Error & { status?: number }) =>
            patch(id, { status: e.status === 499 ? "cancelled" : "error", error: e.message }),
          )
          .finally(() => {
            active--;
            if (cursor >= queue.length && active === 0) {
              window.dispatchEvent(new CustomEvent(UPLOADED_EVENT, { detail: target }));
              if (target === "phone" && galleryCount > 0) {
                toast.success(`${galleryCount} photo${galleryCount > 1 ? "s ou vidéos ajoutées" : " ou vidéo ajoutée"} à la galerie de l'iPhone`, {
                  description: "Album « Dualo » dans l'app Photos.",
                });
                resetGalleryCount();
              }
            }
            pump();
          });
      }
    };
    pump();
  }, []);

  const ctx = useMemo(() => ({ send }), [send]);
  const sending = items.filter((i) => i.status === "sending").length;
  const done = items.filter((i) => i.status === "done").length;
  const failed = items.some((i) => i.status === "error");

  // Everything sent without error: tidy the panel away after a few seconds.
  useEffect(() => {
    if (!items.length || sending || failed) return;
    const t = setTimeout(() => setItems([]), 5000);
    return () => clearTimeout(t);
  }, [items.length, sending, failed]);

  return (
    <UploadCtx.Provider value={ctx}>
      {children}
      {items.length > 0 && (
        <div className="fixed inset-x-3 bottom-3 z-40 mb-[env(safe-area-inset-bottom)] sm:inset-x-auto sm:right-5 sm:bottom-5 sm:w-96 animate-rise">
          <div className="overflow-hidden rounded-2xl border border-line bg-raised shadow-2xl shadow-black/10">
            <div className="flex items-center gap-3 px-4 py-3">
              <div className="flex size-8 items-center justify-center rounded-lg bg-brand/10 text-brand">
                <UploadIcon className="size-4" />
              </div>
              <p className="flex-1 text-sm font-semibold">
                {sending ? `Envoi de ${sending} fichier${sending > 1 ? "s" : ""}…` : `${done} fichier${done > 1 ? "s" : ""} envoyé${done > 1 ? "s" : ""}`}
              </p>
              <IconButton label={collapsed ? "Déplier" : "Replier"} onClick={() => setCollapsed((c) => !c)} className="size-8">
                <ChevronDown className={`size-4 transition-transform ${collapsed ? "rotate-180" : ""}`} />
              </IconButton>
              {!sending && (
                <IconButton label="Fermer" onClick={() => setItems([])} className="size-8">
                  <X className="size-4" />
                </IconButton>
              )}
            </div>
            {!collapsed && (
              <ul className="max-h-64 overflow-y-auto border-t border-line scrollbar-thin">
                {items.map((i) => (
                  <li key={i.id} className="flex items-center gap-3 px-4 py-2.5">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm">{i.name}</p>
                      {i.status === "sending" ? (
                        <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-sunken">
                          <div className="h-full rounded-full bg-brand transition-[width] duration-200" style={{ width: `${Math.round(i.progress * 100)}%` }} />
                        </div>
                      ) : i.status === "error" ? (
                        <p className="mt-0.5 truncate text-xs text-red-500">{i.error}</p>
                      ) : i.status === "cancelled" ? (
                        <p className="mt-0.5 text-xs text-faint">Annulé</p>
                      ) : null}
                    </div>
                    {i.status === "sending" ? (
                      <IconButton label="Annuler" onClick={() => i.cancel?.()} className="size-7">
                        <X className="size-3.5" />
                      </IconButton>
                    ) : i.status === "done" ? (
                      <CheckCircle2 className="size-4.5 text-emerald-500" />
                    ) : i.status === "error" ? (
                      <CircleAlert className="size-4.5 text-red-500" />
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </UploadCtx.Provider>
  );
}
