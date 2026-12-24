import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ChevronLeft, Copy, Maximize, MonitorUp, MonitorX, Settings2 } from "lucide-react";
import { openStream, pickCodec, type Codec, type Quality, type ScreenInfo } from "./stream";
import { can } from "./os";
import { Spinner } from "./ui";

/**
 * The PC's screen on a TV or an iPhone, display only.
 * - Recopie: shows one of the PC's real monitors.
 * - Second écran: shows the virtual monitor (Windows extends the desktop onto it).
 */

type Mode = "mirror" | "extend";
const toApp = (m: object) => (window as unknown as { ReactNativeWebView?: { postMessage: (s: string) => void } }).ReactNativeWebView?.postMessage(JSON.stringify(m));
const pref = <T extends string>(k: string, d: T): T => {
  try {
    return (localStorage.getItem(k) as T) || d;
  } catch {
    return d;
  }
};
const store = (k: string, v: string) => {
  try {
    localStorage.setItem(k, v);
  } catch {
    /* private mode */
  }
};

export function Screen({ onExit }: { onExit: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const cursorEl = useRef<HTMLDivElement>(null);
  const [codec, setCodec] = useState<Codec>(pickCodec);
  const [quality, setQuality] = useState<Quality>(() => pref("dualo.screen.quality", "high"));
  const [mode, setMode] = useState<Mode>(() => (can().secondScreen ? pref("dualo.screen.mode", "mirror") : "mirror"));
  const [mirrorScreen, setMirrorScreen] = useState(0);
  const [screens, setScreens] = useState<ScreenInfo | null>(null);
  const [video, setVideo] = useState({ w: 16, h: 9 });
  const [box, setBox] = useState({ w: window.innerWidth, h: window.innerHeight });
  const [live, setLive] = useState(false);
  const [closed, setClosed] = useState<null | "closed" | "refused">(null);
  const [ui, setUi] = useState(true);
  const [settings, setSettings] = useState(false);
  const [retry, setRetry] = useState(0);
  const [extendError, setExtendError] = useState<string | null>(null);
  const [connected, setConnected] = useState(0);
  const sendRef = useRef<(m: object) => void>(() => {});

  const physical = screens?.list.filter((s) => !s.virtual) ?? [];

  useLayoutEffect(() => {
    const el = stage.current!;
    const ro = new ResizeObserver(() => setBox({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Full screen inside the iPhone app (no tab bar, no status bar).
  useEffect(() => {
    toApp({ type: "remote", active: true, immersive: true });
    return () => toApp({ type: "remote", active: false, immersive: false });
  }, []);

  useEffect(() => {
    setLive(false);
    setClosed(null);
    setConnected(0);
    const s = openStream(
      canvas.current!,
      { codec, quality, role: "display" },
      {
        onLive: () => setLive(true),
        onSize: (w, h) => setVideo({ w, h }),
        onScreens: (sc) => {
          setScreens(sc);
          setConnected((c) => (c === 0 ? 1 : c));
        },
        onMessage: (m) => {
          if (m.t === "extend") setExtendError(m.ok ? null : String(m.reason ?? "Second écran indisponible"));
        },
        onCursor: (x, y, k) => {
          const el = cursorEl.current;
          if (!el) return;
          el.style.left = `${x * 100}%`;
          el.style.top = `${y * 100}%`;
          el.style.display = k === "none" ? "none" : "block";
        },
        onClose: (refused) => setClosed(refused ? "refused" : "closed"),
        onCodecFailed: () => setCodec("mjpeg"),
      },
    );
    sendRef.current = s.send;
    return () => s.close();
  }, [codec, quality, retry]);

  // Second screen: the PC turns its virtual monitor on, at this device's shape (1080p for a TV).
  const physW = Math.round(Math.max(window.screen.width, window.screen.height) * (window.devicePixelRatio || 1));
  const physH = Math.round(Math.min(window.screen.width, window.screen.height) * (window.devicePixelRatio || 1));
  useEffect(() => {
    if (!connected) return;
    if (mode === "extend") {
      setExtendError(null);
      sendRef.current({ t: "extend", w: physW, h: physH });
    } else {
      sendRef.current({ t: "mirror" });
      sendRef.current({ t: "screen", screen: mirrorScreen });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, connected, mirrorScreen, retry, codec, quality]);

  // Controls fade out; any touch, click or remote-control key brings them back.
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const poke = () => {
    setUi(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setUi(false), 4000);
  };
  useEffect(() => {
    poke();
    const on = (e: KeyboardEvent) => {
      if (e.key === "Escape" || e.key === "Backspace" || e.key === "BrowserBack" || e.key === "GoBack") {
        if (settings) setSettings(false);
        else exit();
        e.preventDefault();
        return;
      }
      poke();
    };
    window.addEventListener("keydown", on);
    return () => {
      window.removeEventListener("keydown", on);
      clearTimeout(timer.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settings]);

  const exit = () => {
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    onExit();
  };
  const fullscreen = () => {
    const el = document.documentElement;
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    else el.requestFullscreen?.().catch(() => {});
  };

  const ar = video.w / video.h;
  const fitW = box.w / box.h > ar ? box.h * ar : box.w;
  const fitH = fitW / ar;
  const noVirtual = mode === "extend" && extendError !== null;

  const btn = "inline-flex h-12 items-center gap-2 rounded-xl px-4 text-base font-medium text-white/85 outline-none hover:bg-white/10 focus-visible:bg-white/15 focus-visible:ring-2 focus-visible:ring-primary";

  return (
    <div className="fixed inset-0 z-50 bg-black text-white" onPointerDown={poke} onMouseMove={poke}>
      <div ref={stage} className="absolute inset-0 flex items-center justify-center overflow-hidden">
        <div className="relative" style={{ width: fitW, height: fitH, display: noVirtual ? "none" : undefined }}>
          <canvas key={codec} ref={canvas} className="size-full" />
          <div ref={cursorEl} className="pointer-events-none absolute" style={{ display: "none" }} aria-hidden="true">
            <svg width="20" height="22" viewBox="0 0 20 22" className="-translate-x-[2px] -translate-y-[1px] drop-shadow">
              <path d="M2 1.5 L2 17.5 L6.3 13.6 L9.1 20 L12 18.8 L9.3 12.6 L15 12.4 Z" fill="#fff" stroke="#000" strokeWidth="1.4" strokeLinejoin="round" />
            </svg>
          </div>
        </div>
      </div>

      {noVirtual ? (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 px-8 text-center">
          <MonitorX className="size-12 text-white/50" />
          <p className="max-w-lg text-lg font-semibold">Second écran indisponible</p>
          <p className="max-w-lg text-white/65">{extendError} En attendant, la recopie fonctionne.</p>
          <button className={`${btn} bg-white/10`} onClick={() => { setMode("mirror"); store("dualo.screen.mode", "mirror"); }}>
            <Copy className="size-5" /> Passer en recopie
          </button>
        </div>
      ) : (
        !live && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-black/80 px-8 text-center">
            {closed ? (
              <>
                <p className="max-w-md text-white/80">
                  {closed === "refused" ? "Le PC ne montre pas son écran. Sur le PC, ouvre Dualo, puis Réglages, et active « Piloter ce PC depuis le téléphone »." : "La connexion avec le PC s'est interrompue."}
                </p>
                <button className={`${btn} bg-primary`} onClick={() => setRetry((r) => r + 1)}>Réessayer</button>
              </>
            ) : (
              <>
                <Spinner className="size-8 text-white/70" />
                <p className="text-white/70">Connexion à l'écran du PC…</p>
              </>
            )}
          </div>
        )
      )}

      {/* controls (big, reachable with a TV remote) */}
      <div className={`pt-safe absolute inset-x-0 top-0 transition-opacity duration-300 ${ui || settings ? "opacity-100" : "pointer-events-none opacity-0"}`}>
        <div className="m-3 flex flex-wrap items-center gap-1 rounded-2xl bg-neutral-900/90 p-1.5 ring-1 ring-white/10 backdrop-blur-xl">
          <button className={btn} onClick={exit} aria-label="Quitter">
            <ChevronLeft className="size-5" />
          </button>
          <div className="mx-1 flex rounded-xl bg-white/5 p-1" role="radiogroup" aria-label="Mode d'affichage">
            {([
              ["mirror", "Recopie", Copy],
              ["extend", "Second écran", MonitorUp],
            ] as const).filter(([m]) => m === "mirror" || can().secondScreen).map(([m, label, Icon]) => (
              <button
                key={m}
                role="radio"
                aria-checked={mode === m}
                onClick={() => {
                  setMode(m);
                  store("dualo.screen.mode", m);
                }}
                className={`${btn} h-10 ${mode === m ? "bg-primary text-white" : ""}`}
              >
                <Icon className="size-4.5" /> {label}
              </button>
            ))}
          </div>
          {mode === "mirror" && physical.length > 1 && (
            <div className="flex gap-1">
              {physical.map((s) => (
                <button key={s.i} onClick={() => setMirrorScreen(s.i)} className={`${btn} h-10 ${mirrorScreen === s.i ? "bg-white/15" : ""}`}>
                  {s.name}
                </button>
              ))}
            </div>
          )}
          <div className="flex-1" />
          <button className={btn} onClick={() => setSettings((v) => !v)} aria-label="Qualité">
            <Settings2 className="size-5" />
          </button>
          {document.fullscreenEnabled && (
            <button className={btn} onClick={fullscreen} aria-label="Plein écran">
              <Maximize className="size-5" />
            </button>
          )}
        </div>
        {settings && (
          <div className="mx-3 ml-auto w-72 rounded-2xl bg-neutral-900/95 p-3 ring-1 ring-white/10" style={{ marginLeft: "auto" }}>
            <p className="mb-2 text-sm text-white/60">Qualité de l'image</p>
            {([
              ["low", "Économe"],
              ["medium", "Équilibrée"],
              ["high", "Nette (TV)"],
            ] as const).map(([q, name]) => (
              <button
                key={q}
                onClick={() => {
                  setQuality(q);
                  store("dualo.screen.quality", q);
                }}
                className={`${btn} mb-1 h-11 w-full justify-between ${quality === q ? "bg-primary/30 ring-1 ring-primary" : ""}`}
              >
                {name}
              </button>
            ))}
            <p className="mt-2 text-xs text-white/40">Vidéo : {codec === "h264" ? "H.264 matériel" : codec === "h264b" ? "H.264 (décodeur intégré)" : "images JPEG"}</p>
          </div>
        )}
      </div>
    </div>
  );
}
