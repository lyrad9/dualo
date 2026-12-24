import { useEffect, useRef, useState } from "react";
import { Video } from "lucide-react";
import { toast } from "sonner";
import { api } from "./api";
import { IN_APP, toApp } from "./host";
import { pcOs } from "./os";
import { Button, Spinner } from "./ui";

/**
 * Phone side. The camera page is a small file of its own (public/cam.html): the app shows it by
 * itself, and a browser needs the PC's https address for it.
 */
export function CameraSend() {
  const [remote, setRemote] = useState<string | null>(null);
  useEffect(() => {
    if (IN_APP) toApp({ type: "open", screen: "webcam" });
    else if (window.isSecureContext) location.replace("/cam.html");
    else api.me().then((m) => setRemote(m.remoteUrl || "")).catch(() => setRemote(""));
  }, []);

  return (
    <div className="mx-auto max-w-md px-4 py-8 text-center">
      <Video className="mx-auto size-10 text-brand" />
      <h1 className="mt-3 text-lg font-semibold">Webcam pour le PC</h1>
      {IN_APP ? (
        <Button variant="primary" className="mt-6 h-11 px-5" onClick={() => toApp({ type: "open", screen: "webcam" })}>Ouvrir la webcam</Button>
      ) : window.isSecureContext ? (
        <Spinner className="mx-auto mt-6 size-5 text-faint" />
      ) : (
        <>
          <p className="mt-2 text-sm text-muted-foreground">Le plus simple : dans l'app Dualo, onglet Partager, touche <b>Utiliser comme webcam</b>.</p>
          {remote === null ? (
            <Spinner className="mx-auto mt-6 size-5 text-faint" />
          ) : remote ? (
            <p className="mt-4 text-sm">
              Sans l'app, le navigateur a besoin d'une adresse sécurisée : ouvre <a className="font-mono text-xs break-all text-brand" href={`${remote}/cam.html`}>{remote}/cam.html</a>
            </p>
          ) : (
            <p className="mt-4 text-sm">Sans l'app : sur le PC, dans les réglages de Dualo, active « Accès hors domicile », puis reviens ici.</p>
          )}
        </>
      )}
    </div>
  );
}

/** PC side: what the phone films, live. */
export function WebcamView() {
  const img = useRef<HTMLImageElement>(null);
  const [state, setState] = useState<{ live: boolean; device?: string; w?: number; h?: number }>({ live: false });
  useEffect(() => {
    let url = "";
    let closed = false;
    let sock: WebSocket | null = null;
    const connect = () => {
      sock = new WebSocket(`${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/ws/camera?role=view`);
      sock.binaryType = "blob";
      sock.onmessage = (e) => {
        if (typeof e.data === "string") {
          const m = JSON.parse(e.data) as { t: string; device?: string; w?: number; h?: number };
          if (m.t === "info") setState({ live: true, device: m.device, w: m.w, h: m.h });
          if (m.t === "stopped") setState({ live: false });
          return;
        }
        const next = URL.createObjectURL(e.data as Blob);
        if (img.current) img.current.src = next;
        if (url) URL.revokeObjectURL(url);
        url = next;
        setState((s) => (s.live ? s : { ...s, live: true }));
      };
      sock.onclose = () => {
        if (!closed) setTimeout(connect, 2000);
      };
    };
    connect();
    return () => {
      closed = true;
      sock?.close();
      if (url) URL.revokeObjectURL(url);
    };
  }, []);

  return (
    <div className="flex h-full flex-col">
      <div className="hidden items-baseline gap-3 px-7 py-3 md:flex">
        <h1 className="display text-4xl">Webcam</h1>
        {state.live && state.device ? <span className="text-sm text-muted-foreground">{state.device}{state.w ? ` · ${state.w}×${state.h}` : ""}</span> : null}
      </div>
      <WebcamSetup />
      <div className="flex min-h-0 flex-1 items-center justify-center p-4">
        <img ref={img} alt="" className={state.live ? "max-h-full max-w-full rounded-3xl shadow-[0_30px_44px_-20px_rgb(11_16_32/0.5)]" : "hidden"} />
        {!state.live && (
          <div className="max-w-md text-center">
            <Spinner className="mx-auto size-7 text-brand" />
            <p className="mt-3 text-lg font-semibold">En attente du téléphone</p>
            <p className="mt-2 text-sm text-muted-foreground">
              Sur le téléphone : app Dualo › Partager › <b>Utiliser comme webcam</b>, puis « Filmer ».
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

/** The "Dualo" webcam for Meet, Teams, Zoom: install once (Windows asks to confirm), then its state. */
function WebcamSetup() {
  const [w, setW] = useState<{ available: boolean; installed: boolean; state: string; detail: string } | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let stop = false;
    const load = () => api.camera().then((c) => !stop && setW(c.webcam)).catch(() => {});
    load();
    const t = setInterval(load, 4000);
    return () => {
      stop = true;
      clearInterval(t);
    };
  }, []);
  if (!w) return null;
  if (!w.available) {
    return <p className="mx-4 mt-3 text-sm text-muted-foreground">L'image s'affiche ici. La webcam « Dualo » pour Meet, Teams et Zoom n'existe pour l'instant que sur Windows 11 et Linux.</p>;
  }
  if (!w.installed) {
    return (
      <div className="mx-4 mt-4 flex flex-col gap-3 rounded-2xl bg-panel p-4 shadow-[0_18px_34px_-22px_rgb(11_16_32/0.45)] sm:flex-row sm:items-center">
        <div className="flex-1 text-sm">
          <p className="font-semibold">Webcam « Dualo » pour Meet, Teams, Zoom</p>
          <p className="text-muted-foreground">Installe-la une fois : {pcOs() === "linux" ? "Linux va te demander ton mot de passe" : "Windows va te demander une confirmation"}. Ensuite, choisis « Dualo » comme caméra dans tes visios.</p>
        </div>
        <Button
          variant="primary"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            try {
              const r = await api.installWebcam();
              setW(r);
              if (r.installed) toast.success("Webcam « Dualo » installée");
              else toast.error((pcOs() === "linux" && r.detail) || "Installation refusée ou incomplète : réessaie et accepte la demande.");
            } catch (e) {
              toast.error((e as Error).message);
            } finally {
              setBusy(false);
            }
          }}
        >
          {busy ? "Installation en cours…" : "Installer la webcam"}
        </Button>
      </div>
    );
  }
  return (
    <p className="mx-4 mt-3 text-sm text-muted-foreground">
      {w.state === "on"
        ? "Webcam « Dualo » active : choisis-la comme caméra dans Meet, Teams ou Zoom."
        : w.state === "error"
          ? `Webcam « Dualo » : ${w.detail}`
          : "Webcam « Dualo » en cours de démarrage…"}
    </p>
  );
}
