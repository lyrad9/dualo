import { useEffect, useRef, useState } from "react";
import { Music2 } from "lucide-react";
import { toast } from "sonner";
import { api, type PlayerState } from "./api";

const fmt = (s: number) => {
  if (!Number.isFinite(s) || s < 0) return "0:00";
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = Math.floor(s % 60).toString().padStart(2, "0");
  return h ? `${h}:${m.toString().padStart(2, "0")}:${sec}` : `${m}:${sec}`;
};

/** What plays on the PC, read every 2 seconds, and the actions on it. */
export function usePlayer() {
  const [s, setS] = useState<PlayerState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pos, setPos] = useState(0);
  const [vol, setVol] = useState<number | null>(null); // while dragging
  const [thumbV, setThumbV] = useState("");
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

  return { s, error, pos, vol, setVol, thumbV, act, sendVolume };
}

/** The small screen of the keyboard: the music or the video of the PC, and its volume. */
export function NowPlaying({ player, className = "" }: { player: ReturnType<typeof usePlayer>; className?: string }) {
  const { s, error, pos, vol, setVol, thumbV, act, sendVolume } = player;
  const [seeking, setSeeking] = useState<number | null>(null);
  const commitSeek = () => {
    if (seeking !== null) void act("seek", seeking);
    setSeeking(null);
  };
  const volume = vol ?? s?.volume ?? 0;
  const has = !!(s && (s.title || s.app));
  const at = seeking ?? pos;

  return (
    <section className={`lcd flex flex-col justify-between gap-4 p-5 ${className}`} aria-label="En cours sur le PC">
      <div className="flex items-center gap-4">
        <div className="flex size-[72px] shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-white/8 text-aqua">
          {has && s?.thumb && thumbV ? <img src={`/api/player/thumb?v=${encodeURIComponent(thumbV)}`} alt="" className="size-full object-cover" /> : <Music2 className="size-8" strokeWidth={1.8} />}
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-lg font-semibold tracking-tight">{error ? "Musique du PC indisponible" : has ? s!.title || "Lecture en cours" : "Rien ne joue"}</p>
          <p className="line-clamp-2 text-sm text-[#b9c2de]">
            {error ?? (has ? [s!.artist || s!.album, s!.app].filter(Boolean).join(", ") : "Lance une musique ou une vidéo sur le PC.")}
          </p>
        </div>
      </div>
      {has && s!.duration > 0 && (
        <div>
          <Slider label="Avancer dans le morceau" max={s!.duration} value={at} disabled={!s!.canSeek} onChange={setSeeking} onEnd={commitSeek} />
          <div className="flex justify-between text-[13px] text-[#b9c2de] tabular-nums">
            <span>{fmt(at)}</span>
            <span>{fmt(s!.duration)}</span>
          </div>
        </div>
      )}
      <div className="flex items-center gap-3 text-sm">
        <span className="text-[#b9c2de]">Volume</span>
        <Slider
          label="Volume du PC"
          max={100}
          value={volume}
          onChange={(v) => {
            setVol(v);
            sendVolume(v);
          }}
          onEnd={() => vol !== null && sendVolume(vol, true)}
        />
        <span className="w-12 text-right font-semibold tabular-nums">{s?.muted ? "Coupé" : volume}</span>
      </div>
    </section>
  );
}

function Slider({ label, max, value, disabled, onChange, onEnd }: { label: string; max: number; value: number; disabled?: boolean; onChange: (v: number) => void; onEnd: () => void }) {
  return (
    <input
      type="range"
      aria-label={label}
      min={0}
      max={max}
      step={1}
      value={value}
      disabled={disabled}
      onChange={(e) => onChange(Number(e.target.value))}
      onPointerUp={onEnd}
      onTouchEnd={onEnd}
      onKeyUp={onEnd}
      className="lcd-range w-full min-w-0 flex-1"
      style={{ "--fill": `${max ? (value / max) * 100 : 0}%` } as React.CSSProperties}
    />
  );
}
