"use client";

import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";
import { Mic, MonitorUp, Pause, PhoneOff, SkipBack, SkipForward, Video } from "lucide-react";

type P = [number, number];

/** Déplace son contenu le long de points (en % du parent), en boucle. Fixe si l'utilisateur réduit les animations. */
export function Tour({ points, duration = 6000, delay = 0, className = "", children, style }: { points: P[]; duration?: number; delay?: number; className?: string; children: ReactNode; style?: CSSProperties }) {
  const el = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const node = el.current;
    if (!node || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    // chaque point : un trajet puis une pause
    const frames: Keyframe[] = [];
    const n = points.length;
    points.forEach(([x, y], i) => {
      frames.push({ left: `${x}%`, top: `${y}%`, offset: i / n, easing: "cubic-bezier(.65,0,.35,1)" });
      frames.push({ left: `${x}%`, top: `${y}%`, offset: i / n + 0.55 / n, easing: "cubic-bezier(.65,0,.35,1)" });
    });
    frames.push({ left: `${points[0][0]}%`, top: `${points[0][1]}%`, offset: 1 });
    const a = node.animate(frames, { duration, delay, iterations: Infinity });
    return () => a.cancel();
  }, [points, duration, delay]);
  return (
    <div ref={el} className={`pointer-events-none absolute z-30 ${className}`} style={{ left: `${points[0][0]}%`, top: `${points[0][1]}%`, ...style }}>
      {children}
    </div>
  );
}

/** Un morceau d'une capture : x, y, w, h en fraction de l'image. */
export function Crop({ src, alt, ratio, x, y, w, h, className = "" }: { src: string; alt: string; ratio: number; x: number; y: number; w: number; h: number; className?: string }) {
  // ratio = largeur / hauteur de l'image entière
  return (
    <div className={`relative overflow-hidden ${className}`} style={{ aspectRatio: `${w * ratio} / ${h}` }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt={alt}
        loading="lazy"
        draggable={false}
        className="absolute max-w-none"
        style={{ width: `${100 / w}%`, height: `${100 / h}%`, left: `${(-x / w) * 100}%`, top: `${(-y / h) * 100}%` }}
      />
    </div>
  );
}

const people = [
  { src: "/photos/call-mamie.jpg", name: "Mamie" },
  { src: "/photos/call-lea.jpg", name: "Léa" },
  { src: "/photos/call-ines.jpg", name: "Inès" },
  { src: "/photos/call-hugo.jpg", name: "Hugo" },
];

/** Une application de visio sur le PC, avec la caméra Dualo. */
export function CallScreen({ title, camera }: { title: string; camera: string }) {
  return (
    <div className="absolute inset-0 flex flex-col bg-[#1c1d21] text-white">
      <div className="flex items-center justify-between px-[2%] py-[1.2%] text-[1.3cqw]">
        <span className="font-semibold">{title}</span>
        <span className="flex items-center gap-[0.6cqw] rounded-full bg-white/10 px-[1cqw] py-[0.3cqw] text-[1.1cqw] text-white/85">
          <Video className="size-[1.2cqw]" /> {camera}
        </span>
      </div>
      <div className="grid flex-1 grid-cols-[2.2fr_1fr] gap-[0.8%] px-[2%]">
        <div className="relative overflow-hidden rounded-[0.8cqw] ring-[0.25cqw] ring-[#14d9c4]">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/photos/call-thomas.jpg" alt="" className="absolute inset-0 size-full object-cover" />
          <span className="absolute bottom-[3%] left-[2.5%] rounded-[0.5cqw] bg-black/55 px-[0.8cqw] py-[0.25cqw] text-[1.1cqw]">Thomas · Dualo</span>
        </div>
        <div className="grid grid-rows-4 gap-[3%]">
          {people.map((p) => (
            <div key={p.name} className="relative overflow-hidden rounded-[0.8cqw]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={p.src} alt="" className="absolute inset-0 size-full object-cover" />
              <span className="absolute bottom-[6%] left-[5%] rounded-[0.4cqw] bg-black/55 px-[0.6cqw] text-[0.95cqw]">{p.name}</span>
            </div>
          ))}
        </div>
      </div>
      <div className="flex items-center justify-center gap-[1.2cqw] py-[1.6%]">
        {[Mic, Video, MonitorUp].map((I, i) => (
          <span key={i} className="flex size-[3.4cqw] items-center justify-center rounded-full bg-white/12">
            <I className="size-[1.5cqw]" />
          </span>
        ))}
        <span className="flex h-[3.4cqw] w-[5.4cqw] items-center justify-center rounded-full bg-[#e5484d]">
          <PhoneOff className="size-[1.5cqw]" />
        </span>
      </div>
    </div>
  );
}

/** Lecture d'une vidéo du PC sur le téléphone (lecteur plein écran). */
export function VideoPlayer({ src, title }: { src: string; title: string }) {
  return (
    <div className="absolute inset-0 bg-black text-white">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt="" className="absolute inset-0 size-full object-cover" />
      <div className="absolute inset-x-0 top-0 bg-gradient-to-b from-black/60 to-transparent px-[5%] pb-[6%] pt-[3.5%] text-[2.4cqw] font-semibold">{title}</div>
      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent px-[5%] pb-[4%] pt-[10%]">
        <div className="flex items-center justify-center gap-[6cqw]">
          <SkipBack className="size-[3.6cqw]" fill="currentColor" />
          <span className="flex size-[8cqw] items-center justify-center rounded-full bg-white/20 backdrop-blur">
            <Pause className="size-[4cqw]" fill="currentColor" />
          </span>
          <SkipForward className="size-[3.6cqw]" fill="currentColor" />
        </div>
        <div className="mt-[2.5%] flex items-center gap-[2cqw] text-[1.8cqw] tabular-nums">
          <span>45:11</span>
          <span className="relative h-[0.6cqw] flex-1 rounded-full bg-white/30">
            <span className="absolute inset-y-0 left-0 w-[44%] rounded-full bg-white" />
            <span className="absolute left-[44%] top-1/2 size-[1.8cqw] -translate-x-1/2 -translate-y-1/2 rounded-full bg-white" />
          </span>
          <span>1:42:10</span>
        </div>
      </div>
    </div>
  );
}

/** Doigt posé sur un écran tactile. */
export function Finger({ size = "w-[16cqw]" }: { size?: string }) {
  return <span className={`block aspect-square -translate-x-1/2 -translate-y-1/2 rounded-full bg-[rgb(70_80_110/0.45)] shadow-[0_2px_10px_rgb(11_16_32/0.4)] ring-2 ring-white/90 ${size}`} />;
}

/** Point rouge du pointeur laser. */
export function Laser() {
  return <span className="block size-[1.6cqw] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#ff2d2d] shadow-[0_0_1.2cqw_0.5cqw_rgb(255_45_45/0.7)]" />;
}
