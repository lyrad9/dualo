import { useEffect, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from "react";
import { Camera, Circle, Maximize, Square, X } from "lucide-react";
import { toast } from "sonner";
import { AndroidGuide } from "./AndroidGuide";
import { api } from "./api";
import { Segmented } from "./controls";
import { pcOs } from "./os";
import { PhoneFrame, phoneStyle } from "./PhoneFrame";
import { watchPhone } from "./phoneStream";
import { Spinner } from "./ui";

type Status = { installed: boolean; missing?: boolean; running: boolean; streaming: boolean; width: number; height: number; recording: boolean; device?: { name: string; model: string } | null };

/** The phone's screen on the PC (iPhone: AirPlay, Android: scrcpy): its state, its picture (drawn in `canvas`) and what to do with it. */
export function useAirplay(local: boolean, enabled = true) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [status, setStatus] = useState<Status | null>(null);
  const [live, setLive] = useState(false);
  const [size, setSize] = useState({ w: 9, h: 19.5 });
  const [recording, setRecording] = useState(false);
  const [fps, setFps] = useState(0);
  const supported = typeof window !== "undefined" && window.isSecureContext && "VideoDecoder" in window;

  // Receiver state (started on demand by the agent).
  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    const tick = () =>
      fetch("/api/airplay/status")
        .then((r) => r.json())
        .then((s: Status) => {
          if (!alive) return;
          setStatus(s);
          setRecording(s.recording);
          if (!s.streaming) setLive(false);
        })
        .catch(() => {});
    if (local) fetch("/api/airplay/start", { method: "POST" }).catch(() => {});
    tick();
    const t = setInterval(tick, 2000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [local, enabled]);

  useEffect(() => {
    if (!supported || !enabled) return;
    let frames = 0;
    const stop = watchPhone({
      picture: (f) => {
        const c = canvas.current;
        if (c) {
          if (c.width !== f.displayWidth || c.height !== f.displayHeight) {
            c.width = f.displayWidth;
            c.height = f.displayHeight;
          }
          c.getContext("2d")!.drawImage(f, 0, 0);
        }
        setSize((s) => (s.w === f.displayWidth && s.h === f.displayHeight ? s : { w: f.displayWidth, h: f.displayHeight }));
        frames++;
        setLive(true);
      },
      ended: () => setLive(false),
      // Whose screen this is, without waiting for the next status.
      device: (d) => setStatus((s) => s && { ...s, device: d }),
    });
    const t = setInterval(() => {
      setFps(frames);
      frames = 0;
    }, 1000);
    return () => {
      clearInterval(t);
      stop();
    };
  }, [supported, enabled]);

  const screenshot = () => {
    canvas.current?.toBlob((b) => {
      if (!b) return;
      const a = document.createElement("a");
      a.href = URL.createObjectURL(b);
      a.download = `${status?.device?.name ?? "Téléphone"} ${new Date().toLocaleString("fr-FR").replace(/[/:]/g, "-")}.png`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
      toast.success("Capture enregistrée", { description: "Dans tes Téléchargements." });
    }, "image/png");
  };
  const record = async () => {
    const r = await fetch("/api/airplay/record", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ on: !recording }) }).then((x) => x.json());
    setRecording(r.recording);
    if (r.recording) return;
    if (!r.saving) return void toast.error("La vidéo n'a pas pu être créée");
    // The "Enregistrer sous" window is open: this answers when it closes.
    const s: { path?: string; chosen?: boolean; error?: string } = await fetch("/api/airplay/saved").then((x) => x.json()).catch(() => ({}));
    if (!s.path) toast.error("La vidéo n'a pas pu être enregistrée", { description: s.error });
    else if (s.error) toast.warning(`${s.error}. La vidéo est dans ton dossier Vidéos.`, { description: s.path });
    else toast.success(s.chosen ? "Vidéo enregistrée" : "Vidéo gardée dans ton dossier Vidéos", { description: s.path });
  };

  return { canvas, status, live, size, recording, fps, supported, screenshot, record };
}

/**
 * The phone's screen in full size.
 * Open http://localhost:4747/#/iphone in any browser on the PC to look at it.
 */
export function IphoneScreen({ local }: { local: boolean }) {
  const { canvas, status, live, size, recording, fps, supported, screenshot, record } = useAirplay(local);
  const portrait = size.h > size.w;
  const android = status?.device?.model === "android";
  const [kind, setKind] = useState<"iphone" | "android" | null>(null);
  // Opens on the kind of phone that was here last.
  useEffect(() => {
    api.devices()
      .then((d) => {
        const last = d.filter((x) => x.kind === "iphone" || x.kind === "ipad" || x.kind === "android").sort((a, b) => b.lastSeen - a.lastSeen)[0];
        setKind((k) => k ?? (last?.kind === "android" ? "android" : "iphone"));
      })
      .catch(() => setKind((k) => k ?? "iphone"));
  }, []);

  return (
    <div className="flex h-full flex-col">
      <div className="flex min-h-16 items-center gap-4 px-4 py-2 sm:px-7">
        <div className="min-w-0 flex-1">
          <h1 className="display truncate pb-1 text-2xl leading-tight">{live ? (status?.device?.name ?? "Téléphone") : "Écran du téléphone"}</h1>
          {live && (
            <p className="flex items-center gap-1.5 text-sm text-muted-foreground" title={`${size.w}×${size.h}, ${fps} images par seconde`}>
              <span className={`size-2 rounded-full ${recording ? "animate-pulse bg-red-600" : "bg-emerald-500"}`} aria-hidden="true" />
              {recording ? "Vidéo en cours" : "En direct"}
            </p>
          )}
        </div>
        {(live || recording) && (
          <div className="dock flex shrink-0 items-center gap-0.5 rounded-2xl p-1" role="toolbar" aria-label="Écran du téléphone">
            <Tool label="Capture" icon={<Camera />} onClick={screenshot} disabled={!live} />
            {local && (
              <Tool
                label={recording ? "Arrêter la vidéo" : "Filmer"}
                className={recording ? "bg-red-600 text-white hover:bg-red-700 hover:text-white" : ""}
                icon={recording ? <Square className="fill-current" /> : <Circle className="fill-red-500 text-red-500" />}
                onClick={record}
              />
            )}
            <Tool label="Plein écran" icon={<Maximize />} onClick={() => canvas.current?.requestFullscreen?.()} disabled={!live} />
            {local && android && <Tool label="Fermer" icon={<X />} onClick={() => api.stopAndroid().catch(() => {})} />}
          </div>
        )}
      </div>

      <div className="relative flex min-h-0 flex-1 justify-center overflow-y-auto p-4 [align-items:safe_center] scrollbar-thin [container-type:size]">
        <div className={live ? "flex max-h-full max-w-full items-center justify-center" : "hidden"}>
          <PhoneFrame
            width={size.w}
            height={size.h}
            style={phoneStyle(status?.device?.model)}
            fit={portrait ? { height: "min(100cqh, 200cqw)" } : { width: "min(100cqw, 200cqh)" }}
          >
            <canvas ref={canvas} className="block size-full bg-black" />
          </PhoneFrame>
        </div>
        {!live && (
          <div className="flex max-w-md flex-col items-center gap-4 text-center">
            {!supported ? (
              <p className="text-muted-foreground">Ouvre cette page sur le PC lui-même (http://localhost:4747/#/iphone) : le décodage vidéo n'est disponible que là.</p>
            ) : kind === null ? null : (
              <>
                {local && (
                  <Segmented
                    label="Téléphone"
                    value={kind}
                    onChange={setKind}
                    options={[
                      { value: "iphone", label: "iPhone" },
                      { value: "android", label: "Android" },
                    ]}
                  />
                )}
                {kind === "android" && local ? <AndroidGuide /> : <IphoneGuide installed={status?.installed !== false} missing={!!status?.missing} />}
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

/** A button of the bar: its name shows when there is room, and in a tooltip otherwise. */
function Tool({ label, icon, className = "", ...rest }: { label: string; icon: ReactNode } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      {...rest}
      type="button"
      title={label}
      aria-label={label}
      className={`flex h-10 min-w-10 items-center justify-center gap-2 rounded-xl px-2.5 text-sm font-medium transition-colors hover:bg-hover disabled:opacity-40 lg:px-3.5 [&_svg]:size-[18px] [&_svg]:shrink-0 ${className}`}
    >
      {icon}
      <span className="hidden whitespace-nowrap lg:inline">{label}</span>
    </button>
  );
}

function IphoneGuide({ installed, missing }: { installed: boolean; missing: boolean }) {
  if (missing) {
    return (
      <p className="text-muted-foreground">
        Il manque des paquets GStreamer à ton Linux. Sur Ubuntu ou Debian : <code className="select-all">sudo apt install gstreamer1.0-plugins-good gstreamer1.0-plugins-bad gstreamer1.0-libav</code>, puis relance Dualo.
      </p>
    );
  }
  if (!installed && pcOs() !== "windows") return <p className="text-muted-foreground">Le récepteur AirPlay (UxPlay) est absent de cette installation.</p>;
  return !installed ? (
    <p className="text-muted-foreground">Le récepteur AirPlay (UxPlay) n'est pas installé : ajoute-le dans <a className="text-brand underline" href="#/settings/composants">Réglages › Composants</a>.</p>
  ) : (
    <>
      <Spinner className="size-7 text-brand" />
      <p className="text-lg font-semibold">En attente de l'iPhone</p>
      <ol className="space-y-1 text-left text-sm text-muted-foreground">
        <li>1. iPhone sur le même Wi-Fi que ce PC.</li>
        <li>2. Ouvre le <b>Centre de contrôle</b> (glisse depuis le coin en haut à droite).</li>
        <li>3. Touche <b>Recopie de l'écran</b>, puis <b>Dualo</b>.</li>
      </ol>
      <p className="text-xs text-muted-foreground">
        {pcOs() === "windows"
          ? "Si « Dualo » n'apparaît pas : sur l'accueil de Dualo (sur ce PC), touche « Autoriser » dans l'encart du pare-feu."
          : "Si « Dualo » n'apparaît pas : vérifie que le pare-feu de cet ordinateur laisse passer Dualo sur le réseau local."}
      </p>
    </>
  );
}
