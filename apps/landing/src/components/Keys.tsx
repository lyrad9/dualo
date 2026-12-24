"use client";

import { useEffect, useRef, useState } from "react";
import type { Dict } from "@/content/types";
import { Laptop, Phone, Screen } from "./devices";
import { Keycap } from "./Keycap";
import { Finger } from "./scenes";

/* Les touches de la barre du téléphone : place dans la capture (1800 × 828) et texte. */
const KEY = {
  tab: { x: 536, w: 86, label: "Tab" },
  enter: { x: 849, w: 148, label: "Entrée" },
  esc: { x: 410, w: 117, label: "Échap" },
  right: { x: 1278, w: 82, label: "→" },
} as const;
type KeyName = keyof typeof KEY;

/* Les photos de l'explorateur : place dans la capture du Mac (2380 × 1540) et image en grand. */
const CARDS = [
  { x: 542, src: "/photos/birthday.jpg" },
  { x: 804, src: "/photos/concert.jpg" },
  { x: 1064, src: "/photos/dinner.jpg" },
  { x: 1326, src: "/photos/island.jpg" },
  { x: 1586, src: "/photos/wallpaper.jpg" },
];

type View = { at: number; open: boolean };
/* Ce que fait chaque touche dans la vraie app : Tab avance, Entrée ouvre, → passe à la suivante, Échap ferme. */
const STEPS: { key: KeyName; then: View }[] = [
  { key: "tab", then: { at: 1, open: false } },
  { key: "tab", then: { at: 2, open: false } },
  { key: "enter", then: { at: 2, open: true } },
  { key: "right", then: { at: 3, open: true } },
  { key: "right", then: { at: 4, open: true } },
  { key: "esc", then: { at: 0, open: false } },
];

/** L'écran du PC, le même sur l'ordinateur et sur le téléphone. */
function Pc({ alt, view }: { alt: string; view: View }) {
  return (
    <div className="absolute inset-0" style={{ containerType: "inline-size" }}>
      <Screen src="/screens/mac-photos.webp" alt={alt} />
      {/* la photo choisie */}
      <span
        className={`absolute rounded-[1.1cqw] ring-[0.35cqw] ring-brand transition-[left,opacity] duration-200 ease-out ${view.open ? "opacity-0" : "opacity-100"}`}
        style={{ left: `${CARDS[view.at].x / 23.8}%`, top: `${495 / 15.4}%`, width: `${237 / 23.8}%`, height: `${316 / 15.4}%` }}
      />
      {/* la photo en grand, dans la fenêtre de Dualo */}
      <div
        className={`absolute overflow-hidden rounded-b-[0.8cqw] bg-[#05070d] transition-[opacity,scale] duration-250 ease-out ${view.open ? "scale-100 opacity-100" : "scale-[0.97] opacity-0"}`}
        style={{ left: `${248 / 23.8}%`, top: `${151 / 15.4}%`, width: `${1883 / 23.8}%`, height: `${1180 / 15.4}%` }}
      >
        {CARDS.map((c, i) => (
          // eslint-disable-next-line @next/next/no-img-element
          <img key={c.src} src={c.src} alt="" draggable={false} className={`absolute inset-0 size-full object-cover transition-opacity duration-300 ${i === view.at ? "opacity-100" : "opacity-0"}`} />
        ))}
      </div>
    </div>
  );
}

/** Le doigt appuie sur les touches du téléphone, et le PC réagit à chaque appui. */
export function KeysDemo({ d }: { d: Dict }) {
  const root = useRef<HTMLDivElement>(null);
  const [view, setView] = useState<View>({ at: 0, open: false });
  const [key, setKey] = useState<KeyName>("tab");
  const [down, setDown] = useState(false);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let seen = false;
    const io = new IntersectionObserver(([e]) => (seen = e.isIntersecting), { threshold: 0.35 });
    if (root.current) io.observe(root.current);
    const wait: ReturnType<typeof setTimeout>[] = [];
    let i = 0;
    const t = setInterval(() => {
      if (!seen || document.visibilityState !== "visible") return;
      const s = STEPS[i++ % STEPS.length];
      wait.length = 0;
      setKey(s.key); // le doigt va sur la touche
      wait.push(
        setTimeout(() => setDown(true), 480), // il appuie
        setTimeout(() => setView(s.then), 560), // le PC réagit
        setTimeout(() => setDown(false), 1080), // il relâche
      );
    }, 1650);
    return () => {
      clearInterval(t);
      wait.forEach(clearTimeout);
      io.disconnect();
    };
  }, []);

  const k = KEY[key];
  const left = `${(k.x + k.w / 2) / 18}%`;
  const en = d.lang === "en";
  const label = en && key === "enter" ? "Enter" : en && key === "esc" ? "Esc" : k.label;
  return (
    <div ref={root} className="absolute inset-0">
      <Laptop className="absolute bottom-[26%] left-[6%] w-[50%]">
        <Pc alt={d.shots.mac} view={view} />
      </Laptop>
      <Phone landscape className="absolute bottom-[6%] right-[6%] w-[58%]">
        <div className="absolute inset-0 bg-black">
          <div className="absolute inset-y-0 left-[14.46%] w-[71.06%] overflow-hidden">
            <Pc alt="" view={view} />
          </div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/screens/p-remote-chrome.webp" alt={d.shots.remoteLand} draggable={false} className="absolute inset-0 size-full" />
          {/* la touche enfoncée */}
          <span
            className={`absolute z-20 flex -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-[1.5cqw] bg-aqua text-[1.45cqw] font-semibold text-ink shadow-[0_0_2.4cqw_rgb(20_217_196/0.75)] transition-[scale,opacity] duration-100 ${down ? "scale-[0.93] opacity-100" : "scale-100 opacity-0"}`}
            style={{ left, top: `${762 / 8.28}%`, width: `${k.w / 18}%`, height: `${82 / 8.28}%` }}
          >
            {label}
          </span>
          {/* la même touche, en grand, le temps de l'appui */}
          <span
            className={`absolute z-20 origin-bottom -translate-x-1/2 transition-[scale,opacity,translate] duration-150 ease-out ${down ? "translate-y-0 scale-100 opacity-100" : "translate-y-[1cqw] scale-75 opacity-0"}`}
            style={{ left, bottom: `${148 / 8.28}%` }}
          >
            <Keycap className="!h-[6.6cqw] !min-w-[6.6cqw] !rounded-[1.6cqw] !px-[1.8cqw] !text-[2.7cqw]">{label}</Keycap>
          </span>
          <span
            className={`pointer-events-none absolute z-30 transition-[left,top,scale] duration-[420ms] ease-[cubic-bezier(.65,0,.35,1)] ${down ? "scale-[0.82]" : "scale-100"}`}
            style={{ left, top: `${(down ? 794 : 806) / 8.28}%` }}
          >
            <Finger size="w-[4.4cqw]" />
          </span>
        </div>
      </Phone>
    </div>
  );
}
