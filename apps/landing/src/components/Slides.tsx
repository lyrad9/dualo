"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Dict } from "@/content/types";
import { Laptop, Phone } from "./devices";
import { Finger, Laser, Tour } from "./scenes";

type P = [number, number];

/** Pointeur laser : où il se promène sur chaque diapositive (en % de la diapositive 16:9). */
const PATHS: P[][] = [
  [[20, 62], [33, 80], [42, 44]],
  [[15, 62], [37, 55], [30, 14]],
  [[24, 72], [46, 72], [70, 40]],
  [[30, 52], [50, 58], [62, 48]],
];
/* La diapositive 16:9 est centrée en hauteur dans l'écran 1440 × 932 du Mac. */
const inMac = (pts: P[]): P[] => pts.map(([x, y]) => [x, (61 + y * 8.1) / 9.32]);

const big = "font-[family-name:var(--font-display)] font-bold leading-[1.02] tracking-[-0.03em]";

/** Les quatre diapositives d'une vraie présentation, côte à côte : la bande glisse d'un écran à chaque changement. */
function Deck({ d, at }: { d: Dict; at: number }) {
  const s = d.deck;
  const foot = (n: number, light = false) => <span className={`absolute bottom-[3.4%] right-[2.2%] text-[1.1cqw] ${light ? "text-white/70" : "text-[#9aa1b2]"}`}>{n} / 4</span>;
  const slide = "relative h-full w-full shrink-0 overflow-hidden";
  return (
    <div className="absolute inset-0 bg-black">
      <div className="absolute inset-x-0 top-1/2 aspect-video -translate-y-1/2 overflow-hidden bg-white" style={{ containerType: "inline-size" }}>
        <div className="flex h-full transition-transform duration-[650ms] ease-[cubic-bezier(.65,0,.15,1)] motion-reduce:transition-none" style={{ transform: `translateX(${-100 * at}%)` }}>
          <div className={`${slide} grid grid-cols-2 bg-white text-ink`}>
            <div className="flex flex-col justify-center px-[11.4%]">
              <p className="text-[1.35cqw] font-semibold text-brand">{s.eyebrow}</p>
              <p className={`${big} mt-[2.2%] whitespace-pre-line text-[4.8cqw]`}>{s.title}</p>
              <p className="mt-[5%] text-[1.56cqw] leading-[1.45] text-muted">{s.lead}</p>
              <div className="mt-[9%] flex gap-[3.6cqw]">
                {s.stats.map((x) => (
                  <div key={x.k}>
                    <p className="text-[3.3cqw] font-bold leading-tight tracking-[-0.02em]">{x.k}</p>
                    <p className="text-[1.15cqw] text-muted">{x.v}</p>
                  </div>
                ))}
              </div>
            </div>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/photos/city.jpg" alt="" className="size-full object-cover" />
            {foot(1, true)}
          </div>

          <div className={`${slide} bg-white px-[5.7%] pt-[5%] text-ink`}>
            <p className={`${big} text-[3.5cqw]`}>{s.growth}</p>
            <p className="mt-[1%] text-[1.5cqw] text-muted">{s.growthLead}</p>
            <div className="absolute inset-x-[5.7%] bottom-[9%] top-[33%] flex items-end gap-[4%] border-b-[0.12cqw] border-line">
              {[34, 46, 63, 92].map((h, i) => (
                <div key={h} className="flex h-full flex-1 flex-col justify-end text-center">
                  <span className={`mb-[4%] text-[1.9cqw] font-bold ${i === 3 ? "text-brand" : "text-muted"}`}>{["1,2", "1,6", "2,2", "3,2"][i].replace(",", s.comma)} M€</span>
                  <span
                    className={`block w-full origin-bottom rounded-t-[0.7cqw] transition-transform duration-700 ease-[cubic-bezier(.22,1,.36,1)] ${i === 3 ? "bg-brand" : "bg-[#dbe3ff]"} ${at === 1 ? "scale-y-100" : "scale-y-[0.12]"}`}
                    style={{ height: `${h * 0.78}%`, transitionDelay: `${250 + i * 90}ms` }}
                  />
                </div>
              ))}
            </div>
            <div className="absolute inset-x-[5.7%] bottom-[3.2%] flex gap-[4%] text-center text-[1.3cqw] text-muted">
              {["T1", "T2", "T3", "T4"].map((q) => <span key={q} className="flex-1">{q.replace("T", s.quarter)}</span>)}
            </div>
          </div>

          <div className={`${slide} text-white`}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/photos/wallpaper.jpg" alt="" className="absolute inset-0 size-full object-cover" />
            <div className="absolute inset-0 bg-[linear-gradient(90deg,rgb(8_20_30/0.82),rgb(8_20_30/0.15)_75%)]" />
            <div className="relative flex h-full flex-col justify-center pl-[5.7%]">
              <p className={`${big} whitespace-pre-line text-[4.8cqw]`}>{s.team}</p>
              <p className="mt-[2.2%] max-w-[36cqw] text-[1.6cqw] leading-[1.45] text-white/80">{s.teamLead}</p>
              <div className="mt-[4%] flex">
                {["lea", "thomas", "ines", "hugo", "mamie"].map((n, i) => (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img key={n} src={`/photos/call-${n}.jpg`} alt="" className="size-[5.6cqw] rounded-full object-cover ring-[0.3cqw] ring-white" style={{ marginLeft: i ? "-1.1cqw" : 0 }} />
                ))}
              </div>
            </div>
            {foot(3, true)}
          </div>

          <div className={`${slide} flex flex-col items-center justify-center bg-ink text-center text-white`}>
            <div className="absolute inset-0 bg-[radial-gradient(60%_80%_at_80%_10%,rgb(46_91_255/0.75),transparent_70%),radial-gradient(50%_70%_at_10%_100%,rgb(20_217_196/0.45),transparent_70%)]" />
            <p className={`${big} relative text-[7cqw]`}>{s.end}</p>
            <p className="relative mt-[2%] text-[1.9cqw] text-white/75">{s.endLead}</p>
            {foot(4, true)}
          </div>
        </div>
      </div>
    </div>
  );
}

const COUNT = 4;

/**
 * Présentation pilotée depuis le téléphone : les diapositives changent sur les deux écrans.
 * Elles avancent seules, et le visiteur peut prendre la main : flèches du téléphone, glisser sur un écran, clavier.
 */
export function SlidesDemo({ d }: { d: Dict }) {
  const [at, setAt] = useState(0);
  const [pressed, setPressed] = useState<"" | "prev" | "next">("");
  const [mine, setMine] = useState(false); // le visiteur a pris la main
  const from = useRef<number | null>(null);
  const root = useRef<HTMLDivElement>(null);

  const move = useCallback((to: (n: number) => number, key: "prev" | "next") => {
    setPressed(key);
    setTimeout(() => setPressed(""), 260);
    setAt((n) => (to(n) + COUNT) % COUNT);
  }, []);
  const go = (step: 1 | -1) => {
    setMine(true);
    move((n) => n + step, step === 1 ? "next" : "prev");
  };

  // Avance seule, seulement quand on la voit.
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const every = mine ? 9000 : 4200;
    let seen = false;
    const io = new IntersectionObserver(([e]) => (seen = e.isIntersecting), { threshold: 0.35 });
    if (root.current) io.observe(root.current);
    const t = setInterval(() => seen && document.visibilityState === "visible" && move((n) => n + 1, "next"), every);
    return () => {
      clearInterval(t);
      io.disconnect();
    };
  }, [at, mine, move]);

  const swipe = {
    onPointerDown: (e: React.PointerEvent) => void (from.current = e.clientX),
    onPointerUp: (e: React.PointerEvent) => {
      const dx = from.current === null ? 0 : e.clientX - from.current;
      from.current = null;
      if (Math.abs(dx) > 24) go(dx < 0 ? 1 : -1);
    },
    onPointerCancel: () => void (from.current = null),
  };
  const arrow = "absolute z-40 h-[11%] w-[5.2%] -translate-x-1/2 -translate-y-1/2 cursor-pointer rounded-[1cqw] outline-offset-2 transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-aqua";
  const path = inMac(PATHS[at]);

  return (
    <div
      ref={root}
      className="absolute inset-0"
      role="group"
      aria-roledescription={d.deck.deck}
      aria-label={d.shots.slides}
      onKeyDown={(e) => {
        if (e.key === "ArrowRight") go(1);
        if (e.key === "ArrowLeft") go(-1);
      }}
    >
      <Laptop className="absolute bottom-[26%] left-[6%] w-[50%]">
        <div className="absolute inset-0 cursor-grab touch-pan-y select-none active:cursor-grabbing" {...swipe}>
          <Deck d={d} at={at} />
          <Tour key={at} points={path} duration={7000}>
            <Laser />
          </Tour>
        </div>
      </Laptop>
      <Phone landscape className="absolute bottom-[10%] right-[6%] w-[58%] sm:bottom-[9%]">
        <div className="absolute inset-0 cursor-grab touch-pan-y select-none bg-black active:cursor-grabbing" {...swipe}>
          <div className="absolute inset-y-0 left-[14.46%] w-[71.06%] overflow-hidden">
            <Deck d={d} at={at} />
            <Tour key={at} points={path} duration={7000}>
              <Finger size="w-[4.4cqw]" />
            </Tour>
          </div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/screens/p-remote-chrome.webp" alt="" draggable={false} className="pointer-events-none absolute inset-0 size-full" />
        </div>
        <button type="button" aria-label={d.deck.prev} onClick={() => go(-1)} className={`${arrow} left-[58.1%] top-[92%] ${pressed === "prev" ? "bg-aqua/70" : "hover:bg-white/15"}`} />
        <button type="button" aria-label={d.deck.next} onClick={() => go(1)} className={`${arrow} left-[73.2%] top-[92%] ${pressed === "next" ? "bg-aqua/70" : "hover:bg-white/15"}`} />
      </Phone>
    </div>
  );
}
