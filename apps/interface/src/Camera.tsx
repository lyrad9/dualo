import { useEffect, useRef, useState } from "react";
import { Camera as CameraIcon, RefreshCw, Square, Video } from "lucide-react";
import { toast } from "sonner";
import { api } from "./api";
import { Button, Spinner } from "./ui";

const FPS = 20;
const QUALITY = 0.72;

/**
 * Phone side: film with the camera and send the frames to the PC (webcam).
 * Browsers only give the camera to https pages: from the app or over the Wi-Fi (http), this
 * page sends to the PC's https address (access from outside home).
 */
export function CameraSend() {
  const video = useRef<HTMLVideoElement>(null);
  const canvas = useRef<HTMLCanvasElement | null>(null);
  const ws = useRef<WebSocket | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const [facing, setFacing] = useState<"user" | "environment">("environment");
  const [on, setOn] = useState(false);
  const [remote, setRemote] = useState<string | null>(null);
  const secure = window.isSecureContext && !!navigator.mediaDevices?.getUserMedia;

  useEffect(() => {
    if (!secure) api.me().then((m) => setRemote(m.remoteUrl || "")).catch(() => setRemote(""));
  }, [secure]);

  const stop = () => {
    if (timer.current) clearInterval(timer.current);
    timer.current = null;
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
    ws.current?.close();
    ws.current = null;
    setOn(false);
  };
  useEffect(() => stop, []);

  const start = async (face = facing) => {
    stop();
    try {
      const s = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: face, width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } },
        audio: false,
      });
      stream.current = s;
      const v = video.current!;
      v.srcObject = s;
      await v.play();
      const sock = new WebSocket(`${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/ws/camera?role=send`);
      sock.binaryType = "arraybuffer";
      ws.current = sock;
      sock.onopen = () => {
        sock.send(JSON.stringify({ t: "info", w: v.videoWidth, h: v.videoHeight, facing: face }));
        canvas.current ??= document.createElement("canvas");
        const c = canvas.current;
        c.width = v.videoWidth;
        c.height = v.videoHeight;
        const ctx = c.getContext("2d")!;
        let busy = false;
        timer.current = setInterval(() => {
          // Skip a frame rather than piling them up when the network is slow.
          if (busy || sock.readyState !== 1 || sock.bufferedAmount > 600_000) return;
          busy = true;
          ctx.drawImage(v, 0, 0, c.width, c.height);
          c.toBlob(
            (b) => {
              busy = false;
              if (b && sock.readyState === 1) void b.arrayBuffer().then((a) => sock.send(a));
            },
            "image/jpeg",
            QUALITY,
          );
        }, 1000 / FPS);
        setOn(true);
      };
      sock.onclose = (e) => {
        if (e.code === 4000) toast.info("Une autre caméra a pris le relais sur le PC.");
        setOn(false);
      };
    } catch (e) {
      toast.error((e as Error).name === "NotAllowedError" ? "Autorise l'accès à la caméra pour cette page." : (e as Error).message);
      stop();
    }
  };

  if (!secure) {
    return (
      <div className="mx-auto max-w-md px-4 py-8 text-center">
        <Video className="mx-auto size-10 text-brand" />
        <h1 className="mt-3 text-lg font-semibold">Webcam pour le PC</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Pour filmer, le navigateur du téléphone a besoin d'une adresse sécurisée (https). Dualo en a une : celle de l'accès hors domicile.
        </p>
        {remote === null ? (
          <Spinner className="mx-auto mt-6 size-5 text-faint" />
        ) : remote ? (
          <p className="mt-4 text-sm">
            Dans l'app Dualo : onglet Partager › <b>Utiliser comme webcam</b>. Ou ouvre <span className="font-mono text-xs break-all">{remote}</span> dans
            Safari ou Chrome.
          </p>
        ) : (
          <p className="mt-4 text-sm">Sur le PC : Réglages de Dualo › active « Accès hors domicile », puis reviens ici.</p>
        )}
      </div>
    );
  }

  return (
    <div className="mx-auto flex max-w-xl flex-col gap-4 px-4 py-5">
      <div className="relative overflow-hidden rounded-3xl bg-black" style={{ aspectRatio: "16 / 9" }}>
        <video ref={video} playsInline muted className={`size-full object-contain ${facing === "user" ? "-scale-x-100" : ""}`} />
        {!on && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-white/80">
            <CameraIcon className="size-8" />
            <p className="text-sm">Caméra arrêtée</p>
          </div>
        )}
        {on && <span className="absolute top-3 left-3 rounded-full bg-red-600 px-2.5 py-1 text-xs font-semibold text-white">● En direct vers le PC</span>}
      </div>
      <div className="flex gap-2">
        {on ? (
          <Button variant="danger" icon={<Square className="size-4" />} onClick={stop} className="flex-1">
            Arrêter
          </Button>
        ) : (
          <Button variant="primary" icon={<Video className="size-4" />} onClick={() => void start()} className="flex-1">
            Envoyer au PC
          </Button>
        )}
        <Button
          icon={<RefreshCw className="size-4" />}
          onClick={() => {
            const f = facing === "user" ? "environment" : "user";
            setFacing(f);
            if (on) void start(f);
          }}
        >
          {facing === "user" ? "Caméra avant" : "Caméra arrière"}
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">
        Garde cette page ouverte et l'écran allumé. Sur le PC, choisis la caméra « Dualo » dans Teams, Meet ou Zoom, ou regarde l'image dans Dualo
        › Webcam.
      </p>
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
              Sur le téléphone : app Dualo › Partager › <b>Utiliser comme webcam</b>, puis « Envoyer au PC ».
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
    return <p className="mx-4 mt-3 text-sm text-muted-foreground">L'image s'affiche ici. La webcam « Dualo » pour Meet, Teams et Zoom n'existe pour l'instant que sur Windows 11.</p>;
  }
  if (!w.installed) {
    return (
      <div className="mx-4 mt-4 flex flex-col gap-3 rounded-2xl bg-panel p-4 shadow-[0_18px_34px_-22px_rgb(11_16_32/0.45)] sm:flex-row sm:items-center">
        <div className="flex-1 text-sm">
          <p className="font-semibold">Webcam « Dualo » pour Meet, Teams, Zoom</p>
          <p className="text-muted-foreground">Installe-la une fois : Windows va te demander une confirmation. Ensuite, choisis « Dualo » comme caméra dans tes visios.</p>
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
              else toast.error("Installation refusée ou incomplète : réessaie et accepte la demande de Windows.");
            } catch (e) {
              toast.error((e as Error).message);
            } finally {
              setBusy(false);
            }
          }}
        >
          {busy ? "En attente de Windows…" : "Installer la webcam"}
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
