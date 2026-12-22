import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Download, ExternalLink, X } from "lucide-react";
import { api, fileUrl, formatDate, formatSize, phoneUrl, type Entry } from "./api";

/** Where the viewer gets bytes from: a PC folder or the iPhone. */
export type MediaSource = {
  view: (e: Entry) => string;
  download: (e: Entry) => string;
  direct: (e: Entry) => string;
  video: (e: Entry) => Promise<{ direct: boolean; hevc: boolean }>;
  hls: (e: Entry) => Promise<{ url: string }>;
};

export const pcSource = (root: string): MediaSource => ({
  view: (e) => fileUrl(root, e.path),
  download: (e) => fileUrl(root, e.path, true),
  direct: (e) => fileUrl(root, e.path),
  video: async (e) => {
    const v = await api.video(root, e.path);
    return { direct: v.direct, hevc: v.info.vcodec === "hevc" };
  },
  hls: (e) => api.hls(root, e.path),
});

export const phoneSource: MediaSource = {
  // Photos go through a JPEG made on the iPhone: HEIC doesn't display in Chrome, and it's lighter on Wi-Fi.
  view: (e) => (e.kind === "image" ? phoneUrl.jpeg(e.path) : phoneUrl.raw(e.path)),
  download: (e) => phoneUrl.raw(e.path, true),
  direct: (e) => phoneUrl.raw(e.path),
  // iPhone videos are MOV/MP4 (H.264 or HEVC): try them directly, convert only if the browser refuses.
  video: async (e) => ({ direct: /\.(mov|mp4|m4v)$/i.test(e.name), hevc: false }),
  hls: (e) => api.phoneHls(e.path),
};
import { KindIcon, Spinner } from "./ui";

type Props = { source: MediaSource; entries: Entry[]; index: number; onIndex: (i: number) => void; onClose: () => void };

export function Viewer({ source, entries, index, onIndex, onClose }: Props) {
  const entry = entries[index];
  const prev = index > 0 ? () => onIndex(index - 1) : undefined;
  const next = index < entries.length - 1 ? () => onIndex(index + 1) : undefined;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if ((e.target as HTMLElement).tagName === "VIDEO") return;
      if (e.key === "ArrowLeft") prev?.();
      if (e.key === "ArrowRight") next?.();
    };
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  });

  // Swipe left/right on touch screens (images and other files).
  const touch = useRef<{ x: number; y: number } | null>(null);
  const onTouchStart = (e: React.TouchEvent) => (touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY });
  const onTouchEnd = (e: React.TouchEvent) => {
    if (!touch.current || entry.kind === "video") return;
    const dx = e.changedTouches[0].clientX - touch.current.x;
    const dy = e.changedTouches[0].clientY - touch.current.y;
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) (dx > 0 ? prev : next)?.();
    else if (dy > 110 && Math.abs(dy) > Math.abs(dx) * 1.5) onClose();
    touch.current = null;
  };

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-[#05070d]/96 text-white backdrop-blur-xl animate-rise" role="dialog" aria-modal="true" aria-label={entry.name}>
      <header className="pt-safe flex items-center gap-2 px-3 py-2 sm:px-5">
        <button onClick={onClose} className="inline-flex size-10 items-center justify-center rounded-xl text-white/80 hover:bg-white/10 hover:text-white" aria-label="Fermer">
          <X className="size-5" />
        </button>
        <div className="min-w-0 flex-1 px-1">
          <p className="truncate text-sm font-semibold">{entry.name}</p>
          <p className="text-xs text-white/50">
            {entry.meta ?? formatSize(entry.size)} · {formatDate(entry.mtime)} · {index + 1} / {entries.length}
          </p>
        </div>
        <a href={source.download(entry)} className="inline-flex h-10 items-center gap-2 rounded-xl px-3 text-sm text-white/80 hover:bg-white/10 hover:text-white" download>
          <Download className="size-4.5" />
          <span className="hidden sm:inline">Télécharger</span>
        </a>
      </header>

      <div className="relative flex min-h-0 flex-1 items-center justify-center px-2 pb-4 sm:px-16" onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
        {entry.kind === "image" ? (
          <ImageView key={entry.path} src={source.view(entry)} alt={entry.name} />
        ) : entry.kind === "video" ? (
          <VideoView key={entry.path} source={source} entry={entry} onEnded={next} />
        ) : entry.kind === "audio" ? (
          <div className="flex w-full max-w-md flex-col items-center gap-6">
            <div className="flex size-40 items-center justify-center rounded-3xl bg-white/5">
              <KindIcon kind="audio" className="size-16" />
            </div>
            <audio key={entry.path} src={source.view(entry)} controls autoPlay className="w-full" />
          </div>
        ) : (
          <div className="flex flex-col items-center gap-5 text-center">
            <div className="flex size-28 items-center justify-center rounded-3xl bg-white/5">
              <KindIcon kind={entry.kind} className="size-12" />
            </div>
            <div>
              <p className="max-w-xs break-words text-lg font-semibold">{entry.name}</p>
              <p className="mt-1 text-sm text-white/50">{entry.meta ?? formatSize(entry.size)}</p>
            </div>
            <div className="flex gap-2">
              <a href={source.view(entry)} target="_blank" rel="noreferrer" className="inline-flex h-10 items-center gap-2 rounded-xl bg-white/10 px-4 text-sm font-medium hover:bg-white/15">
                <ExternalLink className="size-4" /> Ouvrir
              </a>
              <a href={source.download(entry)} download className="inline-flex h-10 items-center gap-2 rounded-xl bg-brand px-4 text-sm font-medium hover:bg-brand-600">
                <Download className="size-4" /> Télécharger
              </a>
            </div>
          </div>
        )}

        {prev && (
          <button onClick={prev} className="absolute left-3 top-1/2 hidden size-11 -translate-y-1/2 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20 sm:inline-flex" aria-label="Précédent">
            <ChevronLeft className="size-5" />
          </button>
        )}
        {next && (
          <button onClick={next} className="absolute right-3 top-1/2 hidden size-11 -translate-y-1/2 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20 sm:inline-flex" aria-label="Suivant">
            <ChevronRight className="size-5" />
          </button>
        )}
      </div>
    </div>
  );
}

function ImageView({ src, alt }: { src: string; alt: string }) {
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  if (failed) {
    return <p className="text-sm text-white/60">Ce navigateur ne sait pas afficher ce format d'image. Télécharge-la pour l'ouvrir.</p>;
  }
  return (
    <>
      {!loaded && <Spinner className="absolute size-7 text-white/60" />}
      <img
        src={src}
        alt={alt}
        onLoad={() => setLoaded(true)}
        onError={() => setFailed(true)}
        className={`max-h-full max-w-full rounded-lg object-contain shadow-2xl transition-opacity duration-300 ${loaded ? "opacity-100" : "opacity-0"}`}
        draggable={false}
      />
    </>
  );
}

function canPlayHevc(): boolean {
  const v = document.createElement("video");
  return v.canPlayType('video/mp4; codecs="hvc1.1.6.L93.B0"') !== "" || v.canPlayType('video/mp4; codecs="hev1.1.6.L93.B0"') !== "";
}

function VideoView({ source, entry, onEnded }: { source: MediaSource; entry: Entry; onEnded?: () => void }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [state, setState] = useState<"probing" | "converting" | "ready" | "error">("probing");
  const [message, setMessage] = useState("");
  const triedHls = useRef(false);
  const hlsRef = useRef<{ destroy: () => void } | null>(null);

  async function playHls() {
    if (triedHls.current) {
      setState("error");
      setMessage("Impossible de lire cette vidéo, même après conversion.");
      return;
    }
    triedHls.current = true;
    setState("converting");
    try {
      const { url } = await source.hls(entry);
      const video = ref.current!;
      if (video.canPlayType("application/vnd.apple.mpegurl")) {
        video.src = url; // Safari / iPhone: HLS natif
      } else {
        const { default: Hls } = await import("hls.js");
        if (!Hls.isSupported()) throw new Error("HLS non pris en charge par ce navigateur");
        const hls = new Hls({ maxBufferLength: 30 });
        hlsRef.current = hls;
        hls.loadSource(url);
        hls.attachMedia(video);
        hls.on(Hls.Events.ERROR, (_e, data) => {
          if (data.fatal) {
            setState("error");
            setMessage("La lecture s'est interrompue.");
          }
        });
      }
      setState("ready");
      video.play().catch(() => {});
    } catch (e) {
      setState("error");
      setMessage((e as Error).message);
    }
  }

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const v = await source.video(entry);
        if (cancelled) return;
        const hevcBlocked = v.hevc && !canPlayHevc();
        if (v.direct && !hevcBlocked) {
          ref.current!.src = source.direct(entry);
          setState("ready");
          ref.current!.play().catch(() => {});
        } else {
          await playHls();
        }
      } catch {
        if (cancelled) return;
        // Pas d'analyse possible (ffmpeg absent ?) : on tente quand même la lecture directe.
        ref.current!.src = source.direct(entry);
        setState("ready");
      }
    })();
    return () => {
      cancelled = true;
      hlsRef.current?.destroy();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [source, entry.path]);

  return (
    <div className="relative flex h-full w-full items-center justify-center">
      <video
        ref={ref}
        controls
        playsInline
        preload="metadata"
        onEnded={onEnded}
        onError={() => state === "ready" && void playHls()}
        className={`max-h-full max-w-full rounded-lg bg-black shadow-2xl ${state === "ready" ? "" : "invisible"}`}
      />
      {state !== "ready" && (
        <div className="absolute flex flex-col items-center gap-3 text-center">
          {state === "error" ? (
            <p className="max-w-sm text-sm text-white/70">{message}</p>
          ) : (
            <>
              <Spinner className="size-7 text-white/70" />
              <p className="text-sm text-white/60">{state === "converting" ? "Préparation de la vidéo pour ce navigateur (copie depuis le téléphone si besoin)…" : "Chargement…"}</p>
            </>
          )}
        </div>
      )}
    </div>
  );
}
