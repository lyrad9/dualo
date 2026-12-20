import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  ChevronLeft, ChevronRight, Minus, Monitor, Music2, Pause, Play, Plus, Presentation, Square, SkipBack, SkipForward, Volume1, Volume2, VolumeX, X,
} from "lucide-react";
import { toast } from "sonner";
import { api, type PlayerState } from "./api";
import { LaserPad } from "./LaserPad";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

const fmt = (s: number) => {
  if (!Number.isFinite(s) || s < 0) return "0:00";
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = Math.floor(s % 60).toString().padStart(2, "0");
  return h ? `${h}:${m.toString().padStart(2, "0")}:${sec}` : `${m}:${sec}`;
};

const TAB_KEY = "dualo.remoteTab";
const savedTab = () => {
  try {
    return localStorage.getItem(TAB_KEY) === "slides" ? "slides" : "media";
  } catch {
    return "media";
  }
};

/** Round transport button (previous / play / next). */
function Round({ label, onClick, big, children }: { label: string; onClick: () => void; big?: boolean; children: ReactNode }) {
  return (
    <button
      aria-label={label}
      title={label}
      onClick={onClick}
      className={`inline-flex items-center justify-center rounded-full transition active:scale-95 ${
        big ? "size-18 bg-primary text-primary-foreground shadow-lg shadow-primary/25" : "size-13 bg-card text-fg ring-1 ring-line hover:bg-accent"
      }`}
    >
      {children}
    </button>
  );
}

/** Big labelled button for the presentation clicker. */
function Tile({ label, onClick, children, tall, tone = "default" }: { label: string; onClick: () => void; children: ReactNode; tall?: boolean; tone?: "default" | "primary" }) {
  return (
    <button
      onClick={onClick}
      className={`flex flex-col items-center justify-center gap-1.5 rounded-2xl px-3 text-sm font-medium transition active:scale-[0.98] ${tall ? "py-12" : "py-4"} ${
        tone === "primary" ? "bg-primary text-primary-foreground shadow-lg shadow-primary/20" : "border border-line bg-card hover:bg-accent"
      }`}
    >
      {children}
      <span>{label}</span>
    </button>
  );
}

function Intro({ children }: { children: ReactNode }) {
  return <p className="mb-4 text-sm text-muted-foreground">{children}</p>;
}

/** Remote control for the PC: what plays on it (music, video) and a presentation clicker. */
export function Player() {
  const [s, setS] = useState<PlayerState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pos, setPos] = useState(0);
  const [vol, setVol] = useState<number | null>(null); // while dragging
  const [seeking, setSeeking] = useState<number | null>(null);
  const [thumbV, setThumbV] = useState("");
  const [tab, setTab] = useState<string>(savedTab);
  const base = useRef({ at: 0, pos: 0 });
  const volTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const volLast = useRef(0);

  const apply = (n: PlayerState) => {
    setS(n);
    setError(null);
    base.current = { at: Date.now(), pos: n.position };
    setPos(n.position);
    if (n.thumb) setThumbV(n.thumb);
  };

  useEffect(() => {
    let stop = false;
    const load = () => api.player().then((n) => !stop && apply(n)).catch((e) => !stop && setError((e as Error).message));
    load();
    const t = setInterval(() => document.visibilityState === "visible" && load(), 2000);
    return () => {
      stop = true;
      clearInterval(t);
    };
  }, []);

  // Progress moves on its own between two reads.
  useEffect(() => {
    if (!s?.playing) return;
    const t = setInterval(() => setPos(Math.min(s.duration || Infinity, base.current.pos + (Date.now() - base.current.at) / 1000)), 250);
    return () => clearInterval(t);
  }, [s]);

  const act = async (action: string, value?: number) => {
    try {
      const n = await api.playerAction(action, value);
      // Windows reports the new position a little later: trust the one we asked for.
      apply(action === "seek" && value !== undefined ? { ...n, position: value } : n);
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  // iPhone Safari does not always report the end of a slider drag: send the volume while it moves
  // (at most every 150 ms), then once more when the finger lifts.
  const sendVolume = (v: number, final = false) => {
    if (volTimer.current) clearTimeout(volTimer.current);
    const wait = final ? 0 : Math.max(0, 150 - (Date.now() - volLast.current));
    volTimer.current = setTimeout(() => {
      volLast.current = Date.now();
      void api
        .playerAction("volume", v)
        .then((n) => {
          setS(n);
          if (final) setVol(null);
        })
        .catch((e) => toast.error((e as Error).message));
    }, wait);
  };
  const commitSeek = () => {
    if (seeking !== null) void act("seek", seeking);
    setSeeking(null);
  };

  const volume = vol ?? s?.volume ?? 0;
  const VolIcon = s?.muted || volume === 0 ? VolumeX : volume < 50 ? Volume1 : Volume2;
  const hasMedia = !!(s && (s.title || s.app));

  return (
    <div className="mx-auto max-w-xl px-4 py-5">
      <Tabs
        value={tab}
        onValueChange={(v) => {
          setTab(v);
          try {
            localStorage.setItem(TAB_KEY, v);
          } catch {
            /* private mode */
          }
        }}
      >
        <TabsList className="mb-5 grid h-11 w-full grid-cols-2">
          <TabsTrigger value="media" className="gap-2">
            <Music2 className="size-4" /> Musique et vidéo
          </TabsTrigger>
          <TabsTrigger value="slides" className="gap-2">
            <Presentation className="size-4" /> Présentation
          </TabsTrigger>
        </TabsList>

        {/* ---------- music & video ---------- */}
        <TabsContent value="media" className="space-y-4">
          <Intro>Contrôle ce qui joue sur le PC (Spotify, YouTube, VLC, Films et TV…) et son volume.</Intro>

          <section className="rounded-3xl border border-line bg-panel p-5">
            <p className="mb-3 text-xs font-semibold tracking-wide text-muted-foreground uppercase">En cours sur le PC</p>
            <div className="flex items-center gap-4">
              <div className="flex size-20 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-brand/10 text-brand">
                {s?.thumb && thumbV ? (
                  <img src={`/api/player/thumb?v=${encodeURIComponent(thumbV)}`} alt="" className="size-full object-cover" />
                ) : (
                  <Music2 className="size-8" />
                )}
              </div>
              <div className="min-w-0 flex-1">
                {error ? (
                  <p className="text-sm text-muted-foreground">{error}</p>
                ) : hasMedia ? (
                  <>
                    <p className="truncate font-semibold">{s!.title || "Lecture en cours"}</p>
                    <p className="truncate text-sm text-muted-foreground">{[s!.artist, s!.album].filter(Boolean).join(" · ") || " "}</p>
                    {s!.app ? <p className="mt-1 text-xs text-faint">dans {s!.app}</p> : null}
                  </>
                ) : (
                  <>
                    <p className="font-semibold">Rien ne joue</p>
                    <p className="text-sm text-muted-foreground">Lance une musique ou une vidéo sur le PC, elle s'affichera ici.</p>
                  </>
                )}
              </div>
            </div>

            {s && s.duration > 0 ? (
              <div className="mt-5">
                <input
                  type="range"
                  aria-label="Avancer dans le morceau"
                  min={0}
                  max={s.duration}
                  step={1}
                  value={seeking ?? pos}
                  disabled={!s.canSeek}
                  onChange={(e) => setSeeking(Number(e.target.value))}
                  onPointerUp={commitSeek}
                  onTouchEnd={commitSeek}
                  onKeyUp={commitSeek}
                  className="w-full accent-[var(--color-primary)]"
                />
                <div className="flex justify-between text-xs text-muted-foreground tabular-nums">
                  <span>{fmt(seeking ?? pos)}</span>
                  <span>{fmt(s.duration)}</span>
                </div>
              </div>
            ) : null}

            <div className="mt-5 flex items-center justify-center gap-6">
              <Round label="Précédent" onClick={() => act("prev")}>
                <SkipBack className="size-5" />
              </Round>
              <Round label={s?.stateKnown === false ? "Lecture / pause" : s?.playing ? "Pause" : "Lecture"} onClick={() => act("playpause")} big>
                {s?.stateKnown === false ? (
                  <span className="flex items-center">
                    <Play className="size-6" />
                    <Pause className="-ml-1 size-6" />
                  </span>
                ) : s?.playing ? (
                  <Pause className="size-8" />
                ) : (
                  <Play className="ml-1 size-8" />
                )}
              </Round>
              <Round label="Suivant" onClick={() => act("next")}>
                <SkipForward className="size-5" />
              </Round>
            </div>
          </section>

          <section className="rounded-3xl border border-line bg-panel p-5">
            <div className="mb-3 flex items-center justify-between">
              <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Volume du PC</p>
              <span className="text-sm font-semibold tabular-nums">{s?.muted ? "Coupé" : `${volume} %`}</span>
            </div>
            <div className="flex items-center gap-3">
              <button
                aria-label="Baisser le volume"
                onClick={() => act("volume-down")}
                className="inline-flex size-11 shrink-0 items-center justify-center rounded-xl bg-card ring-1 ring-line active:scale-95"
              >
                <Minus className="size-5" />
              </button>
              <input
                type="range"
                aria-label="Volume du PC"
                min={0}
                max={100}
                value={volume}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  setVol(v);
                  sendVolume(v);
                }}
                onPointerUp={() => vol !== null && sendVolume(vol, true)}
                onTouchEnd={() => vol !== null && sendVolume(vol, true)}
                onKeyUp={() => vol !== null && sendVolume(vol, true)}
                className="min-w-0 flex-1 accent-[var(--color-primary)]"
              />
              <button
                aria-label="Monter le volume"
                onClick={() => act("volume-up")}
                className="inline-flex size-11 shrink-0 items-center justify-center rounded-xl bg-card ring-1 ring-line active:scale-95"
              >
                <Plus className="size-5" />
              </button>
            </div>
            <button
              onClick={() => act("mute")}
              className={`mt-3 flex w-full items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-medium ring-1 active:scale-[0.99] ${
                s?.muted ? "bg-primary text-primary-foreground ring-primary" : "bg-card ring-line"
              }`}
            >
              <VolIcon className="size-4" /> {s?.muted ? "Remettre le son" : "Couper le son"}
            </button>
          </section>
        </TabsContent>

        {/* ---------- presentation ---------- */}
        <TabsContent value="slides">
          <Intro>
            Ton téléphone devient une télécommande de diaporama (PowerPoint, PDF, Google Slides…). Ouvre la présentation sur le PC, puis touche
            « Démarrer ».
          </Intro>
          <div className="grid grid-cols-2 gap-3">
            <Tile label="Démarrer" onClick={() => act("slide-start")} tone="primary">
              <Play className="size-5" />
            </Tile>
            <Tile label="Depuis cette diapo" onClick={() => act("slide-here")}>
              <Monitor className="size-5" />
            </Tile>
            <Tile label="Diapo précédente" onClick={() => act("slide-prev")} tall>
              <ChevronLeft className="size-10" />
            </Tile>
            <Tile label="Diapo suivante" onClick={() => act("slide-next")} tall>
              <ChevronRight className="size-10" />
            </Tile>
            <Tile label="Écran noir" onClick={() => act("slide-black")}>
              <Square className="size-5 fill-current" />
            </Tile>
            <Tile label="Quitter" onClick={() => act("slide-end")}>
              <X className="size-5" />
            </Tile>
          </div>
          <LaserPad />
          <p className="mt-4 text-xs text-faint">La fenêtre de la présentation doit être au premier plan sur le PC.</p>
        </TabsContent>
      </Tabs>
    </div>
  );
}
