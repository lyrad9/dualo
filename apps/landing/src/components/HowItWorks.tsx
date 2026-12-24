"use client";

import { useEffect, useRef, useState } from "react";
import { Pause, Play } from "lucide-react";
import type { Dict } from "@/content/types";
import { AndroidPhone, Laptop, Phone, Screen } from "./devices";
import { Reveal } from "./Reveal";

/**
 * Les vidéos (sans son sur la page), et l'instant où commence chacune des trois étapes.
 * `null` tant qu'une vidéo n'est pas prête : la scène dessinée prend sa place.
 */
const VIDEOS: Record<"android" | "iphone", { src: string; poster: string; at: [number, number, number] } | null> = {
  android: { src: "/video/android.mp4", poster: "/video/android.webp", at: [0, 6.2, 10.4] },
  iphone: { src: "/video/iphone.mp4", poster: "/video/iphone.webp", at: [0, 6.2, 11.4] },
};

/** « Comment ça marche ? » : on choisit son téléphone, la vidéo montre, les étapes suivent. */
export function HowItWorks({ d }: { d: Dict }) {
  const h = d.how;
  const [id, setId] = useState<"android" | "iphone">("android");
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(false);
  const video = useRef<HTMLVideoElement>(null);
  const phone = h.phones.find((p) => p.id === id)!;
  const film = VIDEOS[id];

  // Se lit seule quand elle est à l'écran, et s'arrête dès qu'elle en sort.
  useEffect(() => {
    const v = video.current;
    if (!v || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const io = new IntersectionObserver(([e]) => (e.isIntersecting ? void v.play().catch(() => {}) : v.pause()), { threshold: 0.5 });
    io.observe(v);
    return () => io.disconnect();
  }, [id]);

  const jump = (i: number) => {
    setStep(i);
    if (video.current && film) {
      video.current.currentTime = film.at[i] + 0.05;
      void video.current.play().catch(() => {});
    }
  };

  return (
    <section id="comment" className="bg-white px-4 py-24 sm:py-36">
      <div className="mx-auto max-w-[1100px]">
        <Reveal className="mx-auto max-w-[720px] text-center">
          <p className="text-[15px] font-semibold text-brand">{h.eyebrow}</p>
          <h2 className="t-h2 mt-3">{h.title}</h2>
          <p className="t-lead mx-auto mt-5 max-w-[600px] text-muted">{h.lead}</p>
        </Reveal>

        <Reveal className="mt-10 flex justify-center">
          <div role="tablist" aria-label={h.choose} className="flex gap-1 rounded-[18px] bg-sunken p-1.5">
            {h.phones.map((p) => (
              <button
                key={p.id}
                role="tab"
                aria-selected={p.id === id}
                onClick={() => {
                  setId(p.id);
                  setStep(0);
                }}
                className={`rounded-[13px] px-5 py-2.5 text-left transition-colors duration-200 sm:px-7 ${p.id === id ? "bg-white shadow-[0_2px_8px_-2px_rgb(11_16_32/0.18)]" : "hover:bg-white/60"}`}
              >
                <span className="block text-[16px] font-semibold tracking-[-0.01em]">{p.name}</span>
                <span className="block text-[13px] text-muted">{p.how}</span>
              </button>
            ))}
          </div>
        </Reveal>

        <Reveal className="mt-8">
          <div className="relative isolate aspect-video overflow-hidden rounded-[28px] bg-[url(/bg/hero.webp)] bg-cover bg-center ring-1 ring-line">
            {film ? (
              <>
                <video
                  key={id}
                  ref={video}
                  src={film.src}
                  poster={film.poster}
                  aria-label={phone.video}
                  muted
                  loop
                  playsInline
                  preload="metadata"
                  className="absolute inset-0 size-full object-cover"
                  onPlay={() => setPlaying(true)}
                  onPause={() => setPlaying(false)}
                  onTimeUpdate={(e) => {
                    const t = e.currentTarget.currentTime;
                    setStep(film.at.reduce((n, a, i) => (t >= a ? i : n), 0));
                  }}
                />
                <button
                  type="button"
                  aria-label={playing ? h.pause : h.play}
                  onClick={() => (playing ? video.current?.pause() : void video.current?.play())}
                  className="absolute bottom-4 right-4 flex size-11 items-center justify-center rounded-full bg-ink/55 text-white backdrop-blur-md transition-colors hover:bg-ink/75"
                >
                  {playing ? <Pause className="size-5" fill="currentColor" /> : <Play className="ml-0.5 size-5" fill="currentColor" />}
                </button>
              </>
            ) : (
              <div className="absolute inset-0" style={{ containerType: "inline-size" }}>
                <Laptop className="absolute bottom-[8%] left-[8%] w-[62%]">
                  <Screen src="/screens/mac-home.webp" alt={d.shots.pcHome} />
                </Laptop>
                {id === "android" ? (
                  <AndroidPhone className="absolute bottom-[7%] right-[10%] w-[19%]">
                    <Screen src="/screens/iphone-home.webp" alt={d.shots.home} pos="top" />
                  </AndroidPhone>
                ) : (
                  <Phone className="absolute bottom-[7%] right-[10%] w-[19.5%]">
                    <Screen src="/screens/iphone-home.webp" alt={d.shots.home} pos="top" />
                  </Phone>
                )}
              </div>
            )}
          </div>
        </Reveal>

        <ol className="mt-8 grid gap-3 md:grid-cols-3">
          {phone.steps.map((s, i) => (
            <li key={s.b}>
              <button
                type="button"
                onClick={() => jump(i)}
                disabled={!film}
                aria-current={film && step === i ? "step" : undefined}
                className={`flex size-full gap-4 rounded-[20px] p-5 text-left transition-colors duration-300 ${film && step === i ? "bg-brand-50" : film ? "hover:bg-canvas" : ""}`}
              >
                <span className={`flex size-9 shrink-0 items-center justify-center rounded-full text-[15px] font-semibold transition-colors duration-300 ${!film || step === i ? "bg-brand text-white" : "bg-sunken text-muted"}`}>{i + 1}</span>
                <span className="pt-0.5 text-[16px] leading-relaxed text-muted">
                  <span className="block font-semibold text-fg">{s.b}</span>
                  {s.t}
                </span>
              </button>
            </li>
          ))}
        </ol>
        <p className="mt-6 text-center text-[15px] text-muted">{phone.note}</p>
      </div>
    </section>
  );
}
