import { useEffect, useState } from "react";
import { ArrowDownToLine, RefreshCw } from "lucide-react";
import { Button, Spinner } from "./ui";

/** What the desktop app says about updates (apps/desktop/src-tauri/src/update.rs). */
type Info = {
  phase: "idle" | "checking" | "current" | "available" | "downloading" | "installing";
  current: string; version: string | null; notes: string | null; size: number; done: number; error: string | null;
};
type Tauri = { __TAURI_INTERNALS__?: { invoke: <T>(cmd: string) => Promise<T> } };
const tauri = (window as unknown as Tauri).__TAURI_INTERNALS__;

/** Null outside the Dualo window (browser, phone), or with an app from before updates existed. */
function useUpdate() {
  const [info, setInfo] = useState<Info | null>(null);
  const busy = info?.phase === "checking" || info?.phase === "downloading" || info?.phase === "installing";
  const read = () => tauri?.invoke<Info>("update_state").then(setInfo).catch(() => {});
  useEffect(() => {
    void read();
    const t = setInterval(read, busy ? 300 : 5000);
    return () => clearInterval(t);
  }, [busy]);
  const run = (cmd: string) => {
    tauri?.invoke(cmd).then(read, read);
    setTimeout(read, 60);
  };
  return { info, check: () => run("update_check"), install: () => run("update_install") };
}

const mb = (n: number) => `${(n / 1e6).toLocaleString("fr-FR", { maximumFractionDigits: n < 1e7 ? 1 : 0 })} Mo`;
const working = (i: Info) => i.phase === "downloading" || i.phase === "installing";

function Progress({ info }: { info: Info }) {
  const part = info.phase === "installing" ? 1 : info.size ? Math.min(1, info.done / info.size) : 0;
  return (
    <div className="mt-3">
      <div role="progressbar" aria-label="Mise à jour" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(part * 100)} className="h-2 overflow-hidden rounded-full bg-sunken">
        <div className="h-full origin-left rounded-full bg-brand transition-transform duration-300" style={{ transform: `scaleX(${part})` }} />
      </div>
      <p className="mt-2 text-xs text-muted-foreground tabular-nums" aria-live="polite">
        {info.phase === "installing" ? "Installation… Dualo se rouvre tout seul dans quelques secondes." : `${mb(info.done)} sur ${mb(info.size)}`}
      </p>
    </div>
  );
}

/** On every page of the PC app: a new version is there, one button installs it. */
export function UpdateNotice() {
  const { info, install } = useUpdate();
  const [later, setLater] = useState<string | null>(() => sessionStorage.getItem("dualo.update.later"));
  if (!info?.version || !(info.phase === "available" || working(info))) return null;
  if (later === info.version && !working(info)) return null;
  return (
    <aside aria-label="Mise à jour" className="dock solid fixed right-5 bottom-28 z-40 w-[min(360px,calc(100vw-40px))] rounded-3xl p-5 animate-rise">
      <p className="text-[17px] font-semibold">{working(info) ? "Mise à jour de Dualo" : "Nouvelle mise à jour disponible"}</p>
      <p className="mt-1 text-sm text-muted-foreground">
        Version {info.version}
        {info.size > 0 && !working(info) ? `, ${mb(info.size)} à télécharger` : ""}
      </p>
      {info.notes && !working(info) && <p className="mt-3 line-clamp-4 text-sm whitespace-pre-line">{info.notes}</p>}
      {info.error && <p className="mt-3 text-sm text-destructive">{info.error}</p>}
      {working(info) ? (
        <Progress info={info} />
      ) : (
        <div className="mt-4 flex gap-2">
          <Button variant="primary" className="flex-1" icon={<ArrowDownToLine className="size-4" />} onClick={install}>
            {info.error ? "Réessayer" : "Mettre à jour"}
          </Button>
          <Button
            variant="ghost"
            onClick={() => {
              sessionStorage.setItem("dualo.update.later", info.version!);
              setLater(info.version);
            }}
          >
            Plus tard
          </Button>
        </div>
      )}
    </aside>
  );
}

/** Settings: the version in use, and the way to look for a new one. */
export function UpdateSettings() {
  const { info, check, install } = useUpdate();
  if (!info) return null;
  const there = info.phase === "available" || working(info);
  return (
    <section className="mt-10">
      <h2 className="font-semibold">Mise à jour</h2>
      <div className="mt-4 rounded-2xl border border-line bg-panel px-4 py-3.5">
        <div className="flex items-center gap-4">
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium">{there ? `Dualo ${info.version} est disponible` : `Dualo ${info.current}`}</p>
            <p className={`text-xs ${info.error ? "text-destructive" : "text-muted-foreground"}`} aria-live="polite">
              {info.error ?? (there ? `Tu as la version ${info.current}.` : info.phase === "current" ? "Tu as la dernière version." : "Dualo cherche les nouvelles versions tout seul.")}
            </p>
          </div>
          {info.phase === "available" ? (
            <Button variant="primary" icon={<ArrowDownToLine className="size-4" />} onClick={install}>Mettre à jour</Button>
          ) : (
            !working(info) && (
              <Button disabled={info.phase === "checking"} icon={info.phase === "checking" ? <Spinner className="size-4" /> : <RefreshCw className="size-4" />} onClick={check}>
                {info.phase === "checking" ? "Recherche…" : "Rechercher"}
              </Button>
            )
          )}
        </div>
        {working(info) && <Progress info={info} />}
      </div>
    </section>
  );
}
