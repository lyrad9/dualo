import { useEffect, useRef, useState } from "react";
import { Camera, Circle, Maximize, Square } from "lucide-react";
import { toast } from "sonner";
import { PhoneFrame, phoneStyle } from "./PhoneFrame";
import { Button, Spinner } from "./ui";

type Status = { installed: boolean; running: boolean; streaming: boolean; width: number; height: number; recording: boolean; device?: { name: string; model: string } | null };

/** The iPhone's screen, received by AirPlay on the PC: its state, its picture (drawn in `canvas`) and what to do with it. */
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
    let decoder: VideoDecoder | null = null;
    const ws = new WebSocket(`${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/ws/airplay`);
    ws.binaryType = "arraybuffer";
    ws.onmessage = (e) => {
      if (typeof e.data === "string") {
        const m = JSON.parse(e.data);
        if (m.t === "config") {
          try {
            decoder?.close();
          } catch {
            /* closed */
          }
          decoder = new VideoDecoder({
            output: (f) => {
              const c = canvas.current;
              if (c) {
                if (c.width !== f.displayWidth || c.height !== f.displayHeight) {
                  c.width = f.displayWidth;
                  c.height = f.displayHeight;
                  setSize({ w: f.displayWidth, h: f.displayHeight });
                }
                c.getContext("2d")!.drawImage(f, 0, 0);
              }
              f.close();
              frames++;
              setLive(true);
            },
            error: () => {},
          });
          decoder.configure({ codec: m.codec, optimizeForLatency: true });
        }
        return;
      }
      const buf = new Uint8Array(e.data as ArrayBuffer);
      if (!decoder || decoder.state !== "configured") return;
      decoder.decode(new EncodedVideoChunk({ type: buf[0] === 1 ? "key" : "delta", timestamp: performance.now() * 1000, data: buf.subarray(1) }));
    };
    const t = setInterval(() => {
      setFps(frames);
      frames = 0;
    }, 1000);
    return () => {
      clearInterval(t);
      ws.close();
      try {
        decoder?.close();
      } catch {
        /* closed */
      }
    };
  }, [supported, enabled]);

  const screenshot = () => {
    canvas.current?.toBlob((b) => {
      if (!b) return;
      const a = document.createElement("a");
      a.href = URL.createObjectURL(b);
      a.download = `iPhone ${new Date().toLocaleString("fr-FR").replace(/[/:]/g, "-")}.png`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
      toast.success("Capture enregistrée", { description: "Dans tes Téléchargements." });
    }, "image/png");
  };
  const record = async () => {
    const r = await fetch("/api/airplay/record", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ on: !recording }) }).then((x) => x.json());
    setRecording(r.recording);
    if (!r.recording && r.file) toast.success("Vidéo enregistrée", { description: r.file });
  };

  return { canvas, status, live, size, recording, fps, supported, screenshot, record };
}

/**
 * The iPhone's screen in full size.
 * Open http://localhost:4747/#/iphone in any browser on the PC to look at it.
 */
export function IphoneScreen({ local }: { local: boolean }) {
  const { canvas, status, live, size, recording, fps, supported, screenshot, record } = useAirplay(local);
  const portrait = size.h > size.w;

  return (
    <div className="flex h-full flex-col">
      <div className="flex flex-wrap items-center gap-2 px-4 py-3 sm:px-7">
        <h1 className="display text-2xl">Écran de l'iPhone</h1>
        {live && (
          <span className="text-sm tabular-nums text-muted-foreground">
            {status?.device?.name ? `${status.device.name} · ` : ""}
            {size.w}×{size.h} · {fps} i/s
          </span>
        )}
        <div className="flex-1" />
        <Button variant="ghost" icon={<Camera className="size-4" />} onClick={screenshot} disabled={!live}>
          Capture
        </Button>
        {local && (
          <Button
            variant="ghost"
            className={recording ? "bg-red-600 text-white hover:bg-red-700 hover:text-white" : ""}
            icon={recording ? <Square className="size-4 fill-current" /> : <Circle className="size-4 fill-red-500 text-red-500" />}
            onClick={record}
            disabled={!live && !recording}
          >
            {recording ? "Arrêter" : "Enregistrer"}
          </Button>
        )}
        <Button variant="ghost" icon={<Maximize className="size-4" />} onClick={() => canvas.current?.requestFullscreen?.()} disabled={!live}>
          Plein écran
        </Button>
      </div>

      <div className="relative flex min-h-0 flex-1 items-center justify-center p-4 [container-type:size]">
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
            ) : status && !status.installed ? (
              <p className="text-muted-foreground">Le récepteur AirPlay (UxPlay) n'est pas installé : ajoute-le dans <a className="text-brand underline" href="#/settings">Réglages › Composants</a>.</p>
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
                  Si « Dualo » n'apparaît pas : sur l'accueil de Dualo (sur ce PC), touche « Autoriser » dans l'encart du pare-feu.
                </p>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
