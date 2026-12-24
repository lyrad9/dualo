import { BellRing, Globe, Image as ImageIcon, Laptop as LaptopIcon, Link2, Lock, Mic, Moon, MousePointer2, Pause, Power, RotateCcw, Share, SkipBack, SkipForward, Smartphone, Trash2, Wifi } from "lucide-react";
import type * as React from "react";
import type { Dict } from "@/content/types";
import { Laptop, Screen } from "./devices";
import { Icon3D } from "./Icon3D";
import { Keycap } from "./Keycap";
import { Laser, Tour } from "./scenes";

/* Surface en verre, claire ou sombre selon le fond de la carte (à la CleanShot X). */
const glass = (dark: boolean) =>
  dark
    ? "bg-white/10 text-white ring-1 ring-white/15 backdrop-blur-md shadow-[0_20px_40px_-20px_rgb(0_0_0/0.6)]"
    : "bg-white/75 text-ink ring-1 ring-white backdrop-blur-md shadow-[0_20px_40px_-18px_rgb(11_16_32/0.35)]";
const tile = "bg-[linear-gradient(140deg,#4b74ff,#2e5bff_55%,#1f3fd1)] text-white shadow-[0_10px_24px_-8px_rgb(46_91_255/0.7),inset_0_1px_0_rgb(255_255_255/0.3)]";

/** Main qui touche (pointe du doigt), pour montrer l'action. */
function Tap({ className = "", style }: { className?: string; style?: React.CSSProperties }) {
  return (
    <span aria-hidden="true" className={`pointer-events-none absolute z-40 size-9 -translate-x-1/2 -translate-y-1/2 ${className}`} style={style}>
      <span className="block size-full rounded-full bg-white/85 ring-[6px] ring-white/35 shadow-[0_6px_16px_rgb(11_16_32/0.35)]" />
    </span>
  );
}


/** Illustration d'une carte « Et encore » : dessinée, parfois animée. */
export function MoreVisual({ shot, d, dark = false, wide = false }: { shot?: string; d: Dict; dark?: boolean; wide?: boolean }) {
  const a = d.more.art;
  switch (shot) {
    case "actions": {
      const items = ["lock", "moon", "restart", "power"];
      return (
        <div className={`relative mt-10 grid grid-cols-4 place-items-center gap-2 rounded-[22px] px-2 py-4 ${glass(dark)}`}>
          {items.map((n, i) => (
            <span key={n} className="relative">
              {/* bulle qui annonce l'action pendant que le bouton est touché */}
              <span
                className="absolute -top-11 left-1/2 z-10 whitespace-nowrap rounded-full bg-ink px-2.5 py-1 text-[12px] font-semibold text-white opacity-0 shadow-[0_8px_18px_-6px_rgb(11_16_32/0.5)] [animation:tip_2.8s_ease-in-out_infinite] after:absolute after:left-1/2 after:top-full after:-translate-x-1/2 after:border-[5px] after:border-transparent after:border-t-ink after:content-['']"
                style={{ animationDelay: `${i * 0.7}s` }}
              >
                {a.actions[i]}
              </span>
              <span className="block [animation:btnpress_2.8s_ease-in-out_infinite]" style={{ animationDelay: `${i * 0.7}s` }}>
                <Icon3D name={n} size={56} tone={n === "power" ? "red" : "blue"} />
              </span>
              <Tap className="left-1/2 top-[55%] opacity-0 [animation:tapfx_2.8s_ease-out_infinite]" style={{ animationDelay: `${i * 0.7}s` }} />
            </span>
          ))}
        </div>
      );
    }
    case "player":
      return (
        <div className={`rounded-[20px] p-4 ${glass(dark)}`}>
          <div className="flex items-center gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/photos/concert.jpg" alt="" className="size-14 rounded-xl object-cover shadow-lg" loading="lazy" />
            <div className="min-w-0">
              <p className="truncate text-[15px] font-semibold">{a.song}</p>
              <p className="text-[13px] opacity-60">{a.artist}</p>
            </div>
            <span className="ml-auto flex h-6 items-end gap-[3px]">
              {[0, 1, 2, 3].map((i) => <span key={i} className="h-full w-[3px] origin-bottom rounded-full bg-aqua [animation:wave_0.9s_ease-in-out_infinite]" style={{ animationDelay: `${i * 0.15}s` }} />)}
            </span>
          </div>
          <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-current/15"><div className="h-full w-[38%] rounded-full bg-current" /></div>
          <div className="mt-3 flex items-center justify-center gap-7">
            <SkipBack className="size-5" fill="currentColor" />
            <span className="flex size-11 items-center justify-center rounded-full bg-current/90"><Pause className={`size-5 ${dark ? "text-[#11143a]" : "text-white"}`} fill="currentColor" /></span>
            <SkipForward className="size-5" fill="currentColor" />
          </div>
        </div>
      );
    case "link":
      // 1. le doigt touche « Ouvrir sur le PC », 2. le lien part vers le PC, 3. la page s'ouvre dans le navigateur.
      return (
        <div className="relative h-[250px]">
          <div className={`absolute left-0 top-0 z-10 w-[72%] rounded-[18px] p-4 ${glass(dark)}`}>
            <p className="truncate text-[13px] opacity-60">youtube.com/watch…</p>
            <span className="relative mt-3 block">
              <span className={`flex items-center gap-2 whitespace-nowrap rounded-[12px] px-4 py-2.5 text-[14px] font-semibold ${tile} [animation:btnpress_4s_ease-in-out_infinite]`}>
                <Share className="size-3.5" /> {a.share}
              </span>
              <Tap className="left-[62%] top-1/2 opacity-0 [animation:tapfx_4s_ease-out_infinite]" />
            </span>
          </div>
          <div className={`absolute bottom-0 right-0 w-[70%] overflow-hidden rounded-[16px] ${glass(dark)}`}>
            <div className="flex items-center gap-1.5 border-b border-current/10 px-3 py-2.5">
              {["#ff5f57", "#febc2e", "#28c840"].map((c) => <span key={c} className="size-2 rounded-full" style={{ background: c }} />)}
              <span className="ml-2 flex-1 truncate rounded-md bg-current/10 px-2 py-0.5 text-[10px]">
                {/* l'adresse ne s'écrit qu'une fois le lien arrivé */}
                <span className="[animation:arrived_4s_ease-out_infinite]">youtube.com/watch…</span>
              </span>
            </div>
            <div className="relative h-[110px] bg-current/5">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/photos/stage.jpg" alt="" className="absolute inset-0 size-full object-cover opacity-0 [animation:load_4s_ease-out_infinite]" loading="lazy" />
            </div>
          </div>
          <span className="absolute z-30 -translate-x-1/2 -translate-y-1/2 opacity-0 [animation:hop2_4s_ease-in-out_infinite]"><Icon3D name="link" size={40} tone="aqua" /></span>
        </div>
      );
    case "dictate":
      return (
        <div className={`rounded-[20px] p-4 ${glass(dark)}`}>
          <div className="flex items-center gap-3">
            <Icon3D name="mic" size={46} />
            <span className="flex h-8 flex-1 items-center gap-[3px]">
              {Array.from({ length: 22 }, (_, i) => <span key={i} className="h-full flex-1 origin-center rounded-full bg-aqua/80 [animation:wave_1.1s_ease-in-out_infinite]" style={{ animationDelay: `${(i * 0.13) % 1.1}s` }} />)}
            </span>
          </div>
          <p className="mt-4 overflow-hidden rounded-[12px] bg-current/5 px-3 py-2.5 text-[13px] ring-1 ring-current/10">
            <span className="inline-block max-w-full overflow-hidden whitespace-nowrap align-bottom [animation:typing_5s_steps(40)_infinite]">{a.dictation}</span>
            <span className="ml-px inline-block h-4 w-0.5 bg-brand align-middle [animation:blink_1s_steps(1)_infinite]" />
          </p>
        </div>
      );
    case "laser":
      return (
        <Laptop className="mx-auto w-[92%]">
          <Screen src="/screens/mac-slides.webp" alt={d.shots.slides} />
          <Tour points={[[8, 62], [21, 62], [33, 62], [14, 38]]} duration={6500}>
            <Laser />
          </Tour>
        </Laptop>
      );
    case "battery":
      return (
        <div className={`flex flex-col items-center justify-center gap-6 ${wide ? "min-h-[300px] sm:flex-row sm:gap-10" : ""}`}>
          <div className="relative flex items-center">
            <div className="relative flex h-[96px] w-[200px] items-center rounded-[30px] bg-white/40 p-3 ring-[4px] ring-ink/20 backdrop-blur-md shadow-[0_24px_50px_-24px_rgb(11_16_32/0.45)]">
              <div className="h-full rounded-[24px] [animation:drain_7s_linear_infinite]" />
            </div>
            <span className="ml-1.5 h-10 w-2.5 rounded-r-full bg-ink/20" />
          </div>
          <div className={`w-full max-w-[300px] rounded-[18px] p-5 ${glass(dark)} [animation:low_7s_var(--ease-out-soft)_infinite]`}>
            <p className="flex items-center gap-2 text-[13px] opacity-60">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/logo.svg" alt="" className="size-4" /> Dualo
            </p>
            <p className="mt-2 text-[17px] font-semibold">{d.more.battery.title}</p>
            <p className="text-[15px] opacity-70">{d.more.battery.body}</p>
            <div className="mt-3 h-1.5 rounded-full bg-current/10"><div className="h-full w-[15%] rounded-full bg-[#ff453a]" /></div>
          </div>
        </div>
      );
    case "clipboard":
      // Copier sur le PC (Ctrl + C), l'image passe au téléphone, on la colle.
      return (
        <div className="relative h-[250px]">
          <div className={`absolute left-0 top-0 w-[74%] rounded-[16px] p-3.5 ${glass(dark)}`}>
            <p className="flex items-center gap-1.5 text-[11px] font-medium opacity-60"><LaptopIcon className="size-3.5" /> {a.onPc}</p>
            <div className="mt-2 flex items-center gap-2.5">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/photos/beach.jpg" alt="" className="size-12 rounded-[10px] object-cover ring-2 ring-brand ring-offset-2 ring-offset-white/60" loading="lazy" />
              <span className="flex items-center gap-1.5">
                <Keycap className="[animation:keyp_6s_ease-in-out_infinite]">⌘</Keycap>
                <Keycap dark className="[animation:keyp_6s_ease-in-out_infinite] [animation-delay:120ms]">C</Keycap>
              </span>
            </div>
          </div>
          <div className={`absolute bottom-0 right-0 w-[74%] rounded-[16px] p-3.5 ${glass(dark)}`}>
            <p className="flex items-center gap-1.5 text-[11px] font-medium opacity-60"><Smartphone className="size-3.5" /> {a.onPhone}</p>
            <div className="mt-2 flex items-center gap-2">
              <span className="relative flex h-14 flex-1 items-center rounded-[12px] bg-current/5 px-2 ring-1 ring-current/10">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/photos/beach.jpg" alt="" className="size-10 rounded-[8px] object-cover opacity-0 [animation:pasted_6s_ease-out_infinite]" loading="lazy" />
              </span>
              <span className="relative">
                <span className={`block rounded-full px-3 py-2 text-[12px] font-semibold ${tile} [animation:btnpress_6s_ease-in-out_infinite] [animation-delay:2.9s]`}>{a.paste}</span>
                <Tap className="left-1/2 top-1/2 opacity-0 [animation:tapfx_6s_ease-out_infinite] [animation-delay:2.9s]" />
              </span>
            </div>
          </div>
          {/* l'image copiée voyage du PC au téléphone */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/photos/beach.jpg" alt="" className="absolute z-30 size-12 -translate-x-1/2 -translate-y-1/2 rounded-[10px] object-cover opacity-0 shadow-[0_14px_30px_-10px_rgb(11_16_32/0.6)] ring-2 ring-white [animation:fly_6s_ease-in-out_infinite]" loading="lazy" />
        </div>
      );
    case "notifs":
      return (
        <div className="mb-auto space-y-3">
          {a.notifs.map((t, i) => {
            const n = ["image", "phone", "cursor"][i];
            return (
              <div key={t} className={`flex items-center gap-3.5 rounded-[16px] px-3.5 py-3.5 ${glass(dark)} [animation:rise_6s_ease-in-out_infinite]`} style={{ animationDelay: `${i * 0.5}s`, animationFillMode: "both" }}>
                <Icon3D name={n} size={40} />
                <p className="truncate text-[14px] font-medium">{t}</p>
              </div>
            );
          })}
        </div>
      );
    case "ring":
      return (
        <div className="relative flex h-[150px] items-center justify-center">
          {[0, 1, 2].map((i) => (
            <span key={i} className="absolute size-20 rounded-[26px] border-2 border-brand/40 [animation:ring_2.4s_var(--ease-out-soft)_infinite]" style={{ animationDelay: `${i * 0.8}s` }} />
          ))}
          <span className="relative [animation:shake_2.4s_ease-in-out_infinite]"><Icon3D name="ring" size={84} /></span>
        </div>
      );
    case "away": {
      // Le point suit exactement la courbe : il est animé dans le même SVG que les pointillés.
      const path = "M40 112 Q150 -12 260 112";
      return (
        <div className="relative mx-auto aspect-[2/1] w-full max-w-[560px]">
          <svg viewBox="0 0 300 150" className="absolute inset-0 size-full" aria-hidden="true">
            <defs>
              <filter id="awayGlow" x="-200%" y="-200%" width="500%" height="500%"><feGaussianBlur stdDeviation="3" /></filter>
            </defs>
            <path d={path} fill="none" stroke="rgb(20 217 196 / 0.6)" strokeWidth="2" strokeDasharray="5 6" />
            <g>
              <circle r="9" fill="#14d9c4" opacity="0.55" filter="url(#awayGlow)" />
              <circle r="4.5" fill="#14d9c4" />
              <animateMotion dur="3.2s" repeatCount="indefinite" path={path} keyPoints="0;1" keyTimes="0;1" calcMode="spline" keySplines="0.45 0 0.55 1" />
            </g>
          </svg>
          <span className="absolute left-[13.3%] top-[74.7%] -translate-x-1/2 -translate-y-1/2"><Icon3D name="phone" size={72} tone={dark ? "glass" : "blue"} /></span>
          <span className="absolute left-[86.7%] top-[74.7%] -translate-x-1/2 -translate-y-1/2"><Icon3D name="laptop" size={72} tone={dark ? "glass" : "blue"} /></span>
          <span className="absolute left-1/2 top-[33%] -translate-x-1/2 -translate-y-1/2"><Icon3D name="globe" size={84} tone="aqua" /></span>
        </div>
      );
    }
    default:
      return null;
  }
}

/* Code tapé chiffre par chiffre : une seule case active à la fois, puis tout s'efface ensemble. */
const TYPED = Array.from({ length: 6 }, (_, i) => {
  const at = 6 + i * 7; // début de la case i, en % de la boucle
  return `@keyframes slot${i}{0%,${at - 0.1}%{opacity:0}${at}%,${at + 6.9}%{opacity:1}${at + 7}%,100%{opacity:0}}@keyframes digit${i}{0%,${at + 4}%{opacity:0;scale:.6}${at + 6}%,92%{opacity:1;scale:1}96%,100%{opacity:0;scale:1}}`;
}).join("");

/** Illustration d'une carte « Sous le capot ». */
export function SpecArt({ art, d }: { art: string; d: Dict }) {
  switch (art) {
    case "video":
      return (
        <div className="relative">
          <div className="flex gap-2">
            {["beach", "concert", "dinner", "island", "city", "stage"].map((p, i) => (
              <div key={p} className="relative aspect-[16/10] flex-1 overflow-hidden rounded-md ring-1 ring-white/15" style={{ opacity: 1 - i * 0.12 }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`/photos/${p}.jpg`} alt="" className="absolute inset-0 size-full object-cover" loading="lazy" />
              </div>
            ))}
          </div>
          <div className="mt-4 flex items-center gap-3 font-mono text-[13px] text-white/70">
            <span className="rounded-md bg-aqua/15 px-2 py-0.5 text-aqua">H.264</span>
            <span className="h-px flex-1 bg-gradient-to-r from-aqua/60 to-transparent" />
            <span>33 ms / image</span>
          </div>
        </div>
      );
    case "wifi":
      return (
        <div className="flex items-center justify-between text-ink">
          <Icon3D name="phone" size={52} />
          <span className="h-px flex-1 border-t-2 border-dashed border-brand/40" />
          <Icon3D name="wifi" size={64} tone="aqua" />
          <span className="h-px flex-1 border-t-2 border-dashed border-brand/40" />
          <Icon3D name="laptop" size={52} />
        </div>
      );
    case "code":
      return (
        <div className="flex justify-between gap-1.5">
          <style href="code-tape" precedence="default">{TYPED}</style>
          {"482913".split("").map((c, i) => (
            <span key={i} className="relative flex h-14 flex-1 items-center justify-center rounded-xl bg-canvas font-mono text-[24px] font-semibold text-ink ring-1 ring-line">
              {/* la case où l'on écrit, puis le chiffre qui s'y pose */}
              <span aria-hidden="true" className="absolute inset-0 rounded-xl opacity-0 ring-2 ring-brand " style={{ animation: `slot${i} 6s linear infinite` }} />
              <span style={{ animation: `digit${i} 6s linear infinite` }}>{c}</span>
            </span>
          ))}
        </div>
      );
    case "devices":
      // Trois appareils, trois clés : celle de la TV est retirée, les autres ne bougent pas.
      return (
        <div className="grid grid-cols-3 gap-3">
          {["phone", "tv", "laptop"].map((n) => {
            const cut = n === "tv";
            return (
              <div key={n} className="flex flex-col items-center">
                <span className={cut ? "[animation:unpaired_6s_ease-in-out_infinite]" : ""}><Icon3D name={n} size={64} /></span>
                <span className={`my-1.5 h-6 border-l-2 border-dashed border-brand/40 ${cut ? "[animation:cut_6s_ease-in-out_infinite]" : ""}`} />
                <span className={cut ? "[animation:keyout_6s_ease-in-out_infinite]" : ""}><Icon3D name="key" size={42} tone="aqua" /></span>
              </div>
            );
          })}
        </div>
      );
    case "tunnel":
      return (
        <div className="relative flex h-[110px] items-center justify-center">
          <span className="absolute h-px w-full border-t-2 border-dashed border-aqua/50" />
          <span className="relative"><Icon3D name="lock" size={70} tone="aqua" /></span>
        </div>
      );
    case "trash":
      return (
        <div className="flex items-center gap-4">
          <Icon3D name="trash" size={58} />
          <Icon3D name="restart" size={40} tone="aqua" />
          <span className="flex items-center gap-2 rounded-xl bg-canvas px-3 py-2 text-[13px] font-medium text-ink ring-1 ring-line">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/photos/beach.jpg" alt="" className="size-7 rounded-md object-cover" /> Plage.jpg
          </span>
        </div>
      );
    default:
      return null;
  }
}
