import { Battery, Bell, BellRing, ClipboardList, Globe, Link2, Lock, Mic, Music2, Pointer, Wifi, Zap, Check, Minus } from "lucide-react";
import type { Dict } from "@/content/types";
import { Nav } from "./Nav";
import { DownloadButtons } from "./Download";
import { HeroShowcase } from "./HeroShowcase";
import { FeatureSection } from "./FeatureSection";
import { Reveal } from "./Reveal";
import { Laptop, Phone, Screen } from "./devices";
import { MoreVisual, SpecArt } from "./bento";
import { Icon3D } from "./Icon3D";
import { Footer } from "./Footer";
import { GITHUB_URL } from "@/lib/links";

const ICON3D: Record<string, string> = { zap: "zap", music: "music", bell: "bell", ring: "ring", link: "link", mic: "mic", laser: "laser", battery: "battery", globe: "globe", clipboard: "clipboard" };
const icons = { zap: Zap, music: Music2, bell: Bell, ring: BellRing, link: Link2, mic: Mic, laser: Pointer, battery: Battery, globe: Globe, clipboard: ClipboardList };

/* Fonds des cartes « Et encore », façon CleanShot X : on alterne clair et sombre. */
const CARD_BG = [
  { bg: "/bg/files.webp", dark: false },
  { bg: "/bg/pilot.webp", dark: true },
  { bg: "/bg/webcam.webp", dark: false },
  { bg: "/bg/screen.webp", dark: true },
  { bg: "/bg/glow.webp", dark: true },
  { bg: "/bg/files.webp", dark: false },
  { bg: "/bg/hero.webp", dark: false },
  { bg: "/bg/pilot.webp", dark: true },
  { bg: "/bg/webcam.webp", dark: false },
  { bg: "/bg/screen.webp", dark: true },
];

const darkCard = "radial-gradient(90% 90% at 100% 0%, rgb(46 91 255 / 0.45), transparent 60%), radial-gradient(70% 70% at 0% 100%, rgb(20 217 196 / 0.25), transparent 60%), #0b1020";

type Card = { icon: string; title: string; text: string; shot?: string; wide?: boolean };

/** Carte illustrée, façon CleanShot X (sections « Contrôle à distance » et « Et encore »). */
function MoreCard({ d, c, look }: { d: Dict; c: Card; look: { bg: string; dark: boolean } }) {
  return (
    <Reveal
      className={`relative isolate flex min-h-[440px] flex-col overflow-hidden rounded-[24px] bg-cover bg-center p-7 sm:p-8 ${c.wide ? "sm:col-span-2" : ""} ${
        look.dark ? "text-white ring-1 ring-white/10" : "ring-1 ring-black/5"
      }`}
      style={{ backgroundImage: `url(${look.bg})` }}
    >
      <Icon3D name={ICON3D[c.icon] ?? "zap"} size={50} tone={look.dark ? "aqua" : "blue"} />
      <h3 className="mt-5 text-[20px] font-semibold tracking-[-0.02em]">{c.title}</h3>
      <p className={`mt-1.5 text-[15px] leading-relaxed ${look.dark ? "text-white/70" : "text-ink/65"}`}>{c.text}</p>
      <div className="mt-7 flex flex-1 flex-col justify-end">
        <MoreVisual shot={c.shot} d={d} dark={look.dark} wide={c.wide} />
      </div>
    </Reveal>
  );
}

const REMOTE_BG = [
  { bg: "/bg/files.webp", dark: false },
  { bg: "/bg/pilot.webp", dark: true },
  { bg: "/bg/webcam.webp", dark: false },
];

function SectionHead({ eyebrow, title, lead }: { eyebrow: string; title: string; lead: string }) {
  return (
    <Reveal className="max-w-[640px]">
      <p className="text-[15px] font-semibold text-brand">{eyebrow}</p>
      <h2 className="t-h2-left mt-3">{title}</h2>
      <p className="t-lead mt-4 text-muted">{lead}</p>
    </Reveal>
  );
}

export function Landing({ d }: { d: Dict }) {
  return (
    <>
      <Nav d={d} />
      <main>
        {/* Hero */}
        <section className="relative overflow-hidden bg-canvas px-4 pt-28 sm:pt-32">
          <div className="pointer-events-none absolute inset-0 bg-[url(/bg/hero.webp)] bg-cover bg-bottom" />
          <div className="pointer-events-none absolute inset-x-0 top-0 h-[45%] bg-[linear-gradient(180deg,#f6f7fb_30%,transparent)]" />
          <div className="relative mx-auto max-w-[1040px] text-center">
            <h1 className="t-display whitespace-pre-line">{d.hero.title}</h1>
            <p className="t-hero-lead mx-auto mt-7 max-w-[680px] text-muted">{d.hero.lead}</p>
            <div className="mt-10">
              <DownloadButtons d={d} />
            </div>
          </div>
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[10%] bg-[linear-gradient(180deg,transparent,#fff)]" />
          <div className="relative mt-12 sm:mt-16">
            <HeroShowcase d={d} />
          </div>
        </section>

        {d.features
          .filter((f) => f.id !== "remote")
          .flatMap((f, i) => {
            const pos = i >= 2 ? i + 1 : i; // « Contrôle à distance » prend la 3e place
            const section = <FeatureSection key={f.id} d={d} f={f} tone={pos % 2 === 0 ? "white" : "canvas"} />;
            if (f.id !== "files") return [section];
            const r = d.features.find((x) => x.id === "remote")!;
            // Contrôle à distance : juste après « Fichiers », en cartes.
            return [
              section,
              <section key="remote" id="remote" className="bg-white px-4 py-24 sm:py-36">
                <div className="mx-auto max-w-[1100px]">
                  <Reveal className="mx-auto max-w-[720px] text-center">
                    <p className="text-[15px] font-semibold text-brand">{r.eyebrow}</p>
                    <h2 className="t-h2 mt-3 whitespace-pre-line">{r.title}</h2>
                    <p className="t-lead mx-auto mt-5 max-w-[600px] text-muted">{r.lead}</p>
                  </Reveal>
                  <div className="mt-12 grid gap-4 sm:mt-16 md:grid-cols-3">
                    {d.remoteCards.map((c, k) => (
                      <MoreCard key={c.title} d={d} c={c} look={REMOTE_BG[k]} />
                    ))}
                  </div>
                </div>
              </section>,
            ];
          })}

        {/* Tout reste chez toi (à la Screen Studio : deux cartes) */}
        <section className="bg-canvas px-4 py-24 sm:py-36">
          <div className="mx-auto max-w-[1100px]">
            <Reveal className="mx-auto max-w-[680px] text-center">
              <h2 className="t-h2">{d.privacy.title}</h2>
              <p className="t-lead mt-5 text-muted">{d.privacy.lead}</p>
            </Reveal>
            <div className="mt-14 grid gap-5 md:grid-cols-2">
              <Reveal className="rounded-[24px] bg-canvas p-8 ring-1 ring-line sm:p-10">
                <h3 className="flex items-center gap-3 text-[22px] font-semibold tracking-[-0.02em]">
                  <Icon3D name="wifi" size={44} />
                  {d.privacy.localTitle}
                </h3>
                <ul className="mt-7 space-y-4">
                  {d.privacy.local.map((p) => (
                    <li key={p.b} className="flex gap-3 text-[15px] leading-relaxed text-muted">
                      <Check className="mt-1 size-4 shrink-0 text-brand" strokeWidth={2.5} />
                      <span><span className="font-semibold text-fg">{p.b}</span> {p.t}</span>
                    </li>
                  ))}
                </ul>
              </Reveal>
              <Reveal className="flex flex-col rounded-[24px] bg-canvas p-8 ring-1 ring-line sm:p-10">
                <h3 className="flex items-center gap-3 text-[22px] font-semibold tracking-[-0.02em]">
                  <Icon3D name="lock" size={44} tone="ink" />
                  {d.privacy.choiceTitle}
                </h3>
                <ul className="mt-7 space-y-4">
                  {d.privacy.choice.map((p) => (
                    <li key={p.b} className="flex gap-3 text-[15px] leading-relaxed text-muted">
                      <Check className="mt-1 size-4 shrink-0 text-brand" strokeWidth={2.5} />
                      <span><span className="font-semibold text-fg">{p.b}</span> {p.t}</span>
                    </li>
                  ))}
                </ul>
                <p className="mt-auto pt-8 text-[14px] text-faint">{d.privacy.note}</p>
              </Reveal>
            </div>
          </div>
        </section>

        {/* Sous le capot (bento, cartes sombres pour les specs les plus techniques) */}
        <section className="bg-white px-4 py-24 sm:py-36">
          <div className="mx-auto max-w-[1100px]">
            <SectionHead eyebrow={d.specs.eyebrow} title={d.specs.title} lead={d.specs.lead} />
            <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {d.specs.items.map((s) => (
                <Reveal
                  key={s.k}
                  className={`relative isolate flex min-h-[260px] flex-col overflow-hidden rounded-[22px] p-7 ${s.wide ? "lg:col-span-2" : ""} ${
                    s.dark ? "text-white" : "bg-white ring-1 ring-line"
                  }`}
                >
                  {s.dark && <div className="absolute inset-0 -z-10" style={{ background: darkCard }} />}
                  <div className="mb-7 flex flex-1 flex-col justify-center">
                    <SpecArt art={s.art} d={d} />
                  </div>
                  <h3 className={`font-[family-name:var(--font-display)] font-semibold tracking-[-0.025em] ${s.wide ? "text-[30px]" : "text-[22px]"}`}>{s.k}</h3>
                  <p className={`mt-2 text-[15px] leading-relaxed ${s.dark ? "text-white/65" : "text-muted"}`}>{s.v}</p>
                </Reveal>
              ))}
            </div>
          </div>
        </section>

        {/* Et encore (bento à la CleanShot X) */}
        <section className="bg-canvas px-4 py-24 sm:py-36">
          <div className="mx-auto max-w-[1100px]">
            <SectionHead eyebrow={d.more.eyebrow} title={d.more.title} lead={d.more.lead} />
            <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {d.more.cards.map((c, i) => (
                <MoreCard key={c.title} d={d} c={c} look={CARD_BG[i % CARD_BG.length]} />
              ))}
            </div>
          </div>
        </section>

        {/* Sur iPhone, sans app */}
        <section id="iphone" className="bg-white px-4 py-24 sm:py-36">
          <div className="mx-auto max-w-[1100px]">
            <Reveal className="mx-auto max-w-[680px] text-center">
              <p className="text-[15px] font-semibold text-brand">{d.iphone.eyebrow}</p>
              <h2 className="t-h2 mt-3">{d.iphone.title}</h2>
              <p className="t-lead mt-5 text-muted">{d.iphone.lead}</p>
            </Reveal>
            <div className="mt-14 grid gap-5 lg:grid-cols-[1fr_1.35fr]">
              <Reveal className="rounded-[24px] bg-white p-8 ring-1 ring-line sm:p-10">
                <h3 className="text-[20px] font-semibold tracking-[-0.02em]">{d.iphone.stepsTitle}</h3>
                <ol className="mt-6 space-y-5">
                  {d.iphone.steps.map((s, i) => (
                    <li key={s.b} className="flex gap-4">
                      <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-brand text-[14px] font-semibold text-white">{i + 1}</span>
                      <p className="pt-1 text-[15px] leading-relaxed text-muted"><span className="font-semibold text-fg">{s.b}</span> {s.t}</p>
                    </li>
                  ))}
                </ol>
                <div className="mt-9 border-t border-line pt-7">
                  <h3 className="text-[16px] font-semibold">{d.iphone.plusTitle}</h3>
                  <ul className="mt-4 space-y-3">
                    {d.iphone.plus.map((p) => (
                      <li key={p.b} className="flex gap-3 text-[15px] leading-relaxed text-muted">
                        <Check className="mt-1 size-4 shrink-0 text-brand" strokeWidth={2.5} />
                        <span><span className="font-semibold text-fg">{p.b}</span> {p.t}</span>
                      </li>
                    ))}
                  </ul>
                  <h3 className="mt-7 text-[16px] font-semibold">{d.iphone.minusTitle}</h3>
                  <p className="mt-3 flex gap-3 text-[15px] leading-relaxed text-muted">
                    <Minus className="mt-1 size-4 shrink-0 text-faint" strokeWidth={2.5} />
                    {d.iphone.minus}
                  </p>
                </div>
              </Reveal>
              <Reveal className="relative min-h-[360px] overflow-hidden rounded-[24px] bg-[linear-gradient(180deg,#eef1f7_0%,#e2e7f0_100%)] ring-1 ring-line">
                <Laptop className="absolute bottom-[10%] left-[5%] w-[78%]">
                  <Screen src="/screens/mac-home.webp" alt={d.iphone.shotAlt} />
                </Laptop>
                <Phone className="absolute bottom-[6%] right-[6%] w-[24%]">
                  <Screen src="/screens/iphone-home.webp" alt={d.shots.home} pos="top" />
                </Phone>
              </Reveal>
            </div>
          </div>
        </section>

        {/* FAQ */}
        <section id="faq" className="bg-canvas px-4 py-24 sm:py-36">
          <div className="mx-auto grid max-w-[1100px] gap-12 lg:grid-cols-[minmax(0,380px)_1fr] lg:gap-20">
            <Reveal className="lg:sticky lg:top-28 lg:self-start">
              <h2 className="t-h2-left">{d.faq.title}</h2>
              <p className="t-lead mt-4 text-muted">{d.faq.lead}</p>
              <a href={`${GITHUB_URL}/issues`} rel="noopener" className="btn-secondary mt-8 inline-flex h-12 items-center gap-2 rounded-[14px] px-5 text-[15px] font-semibold">
                {d.faq.contact}
                <svg viewBox="0 0 12 12" className="size-3" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><path d="M3.5 8.5 8.5 3.5M4.5 3.5h4v4" /></svg>
              </a>
            </Reveal>
            <div className="flex flex-col gap-3">
              {d.faq.items.map((f) => (
                <details key={f.q} name="faq" className="faq group rounded-[20px] bg-white ring-1 ring-line transition-[background-color,box-shadow] duration-200 open:bg-white open:shadow-[0_24px_50px_-30px_rgb(11_16_32/0.35)] hover:ring-[#cfd6e6]">
                  <summary className="flex cursor-pointer list-none items-center gap-5 px-6 py-5 sm:px-7 [&::-webkit-details-marker]:hidden">
                    <span className="flex-1 text-[17px] font-semibold tracking-[-0.01em]">{f.q}</span>
                    <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-white ring-1 ring-line transition-[transform,background-color,color] duration-300 [transition-timing-function:var(--ease-out-soft)] group-open:rotate-45 group-open:bg-brand group-open:text-white group-open:ring-brand">
                      <svg viewBox="0 0 12 12" className="size-3" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><path d="M6 1.5v9M1.5 6h9" /></svg>
                    </span>
                  </summary>
                  <p className="max-w-[62ch] px-6 pb-6 text-[15px] leading-relaxed text-muted sm:px-7">{f.a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        {/* Dernier appel (à la Raycast) */}
        <section className="bg-white px-4 py-24 sm:py-36">
          <Reveal className="relative mx-auto max-w-[1100px] overflow-hidden rounded-[32px] bg-ink px-6 py-20 text-center text-white sm:py-28">
            <div className="absolute inset-0 bg-[radial-gradient(60%_80%_at_50%_0%,rgb(46_91_255/0.55),transparent_65%),radial-gradient(50%_60%_at_50%_110%,rgb(20_217_196/0.3),transparent_60%)]" />
            <div className="relative">
              <h2 className="t-h2">{d.final.title}</h2>
              <p className="t-lead mx-auto mt-5 max-w-[520px] text-white/70">{d.final.lead}</p>
              <div className="mt-10 [&_p]:text-white/55">
                <DownloadButtons d={d} />
              </div>
            </div>
          </Reveal>
        </section>
      </main>
      <Footer d={d} />
    </>
  );
}
