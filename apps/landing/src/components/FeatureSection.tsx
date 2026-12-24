"use client";

import { useState } from "react";
import { Icon3D } from "./Icon3D";
import { WithKeys } from "./Keycap";
import type { Dict, Feature } from "@/content/types";
import { FeatureDemo } from "./FeatureDemo";
import { MoreLink } from "./MoreLink";
import { Reveal } from "./Reveal";

/* Fond de chaque scène, façon CleanShot X : dégradé et rubans de lumière. */
const STAGE: Record<string, { bg: string; dark: boolean }> = {
  pilot: { bg: "/bg/pilot.webp", dark: true },
  files: { bg: "/bg/files.webp", dark: false },
  remote: { bg: "/bg/glow.webp", dark: true },
  screen: { bg: "/bg/hero.webp", dark: false },
  mirror: { bg: "/bg/screen.webp", dark: true },
  webcam: { bg: "/bg/webcam.webp", dark: false },
};
const POINT_ICONS: Record<string, string[]> = {
  pilot: ["gauge", "cursor", "zoom"],
  files: ["download", "files", "trash"],
  remote: ["power", "music", "ring"],
  screen: ["tv", "maximize", "eye"],
  mirror: ["camera", "switchcam", "maximize"],
  webcam: ["camera", "click", "switchcam"],
};

/** La scène d'une fonction, avec ses onglets : sur l'accueil et sur sa page. */
export function FeatureStage({ d, f }: { d: Dict; f: Feature }) {
  const [tab, setTab] = useState(f.tabs[0].key);
  const current = f.tabs.find((t) => t.key === tab) ?? f.tabs[0];
  const stage = STAGE[f.id] ?? STAGE.files;
  const dark = stage.dark;
  return (
    <div className={`relative isolate overflow-hidden rounded-[28px] bg-cover bg-center ${dark ? "ring-1 ring-white/10" : "ring-1 ring-line"}`} style={{ backgroundImage: `url(${stage.bg})` }}>
      {f.tabs.length > 1 && (
        <div className="relative flex justify-center px-3 pt-5">
          <div role="tablist" aria-label={f.eyebrow} className={`flex max-w-full gap-1 overflow-x-auto rounded-full p-1 backdrop-blur-md ${dark ? "bg-white/10 ring-1 ring-white/15" : "bg-white/70 shadow-[0_1px_2px_rgb(11_16_32/0.06)] ring-1 ring-white"}`}>
            {f.tabs.map((t) => (
              <button
                key={t.key}
                role="tab"
                aria-selected={t.key === tab}
                onClick={() => setTab(t.key)}
                className={`shrink-0 rounded-full px-3.5 py-1.5 text-[13px] font-medium transition-colors duration-200 sm:px-4 sm:text-[14px] ${
                  t.key === tab ? "bg-aqua text-ink shadow-[0_4px_14px_-4px_rgb(20_217_196/0.7)]" : dark ? "text-white/70 hover:text-white" : "text-muted hover:text-ink"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>
      )}
      <div className="relative aspect-[4/3.2] w-full sm:aspect-[16/8.6]" style={{ containerType: "inline-size" }}>
        <div key={tab} className="absolute inset-0 animate-[fadein_400ms_var(--ease-out-soft)]">
          <FeatureDemo d={d} id={f.id} tab={tab} />
        </div>
      </div>
      {/* Toujours là pour garder la même hauteur d'un onglet à l'autre, même sans texte. */}
      <p aria-live="polite" className={`relative px-6 pb-6 text-center text-[15px] sm:text-[16px] ${dark ? "text-white/75" : "text-ink/70"}`}>
        {current.caption ? <WithKeys text={current.caption} /> : <>&nbsp;</>}
      </p>
    </div>
  );
}

/** Une grande fonction, à la Screen Studio : sur-titre, titre centré, démo avec onglets, trois points. */
export function FeatureSection({ d, f, tone }: { d: Dict; f: Feature; tone: "canvas" | "white" }) {
  return (
    <section id={f.id === "pilot" ? "features" : f.id} className={`${tone === "white" ? "bg-white" : "bg-canvas"} px-4 py-24 sm:py-36`}>
      <div className="mx-auto max-w-[1100px]">
        <Reveal className="mx-auto max-w-[720px] text-center">
          <p className="text-[15px] font-semibold text-brand">{f.eyebrow}</p>
          <h2 className="t-h2 mt-3 whitespace-pre-line">{f.title}</h2>
          <p className="t-lead mx-auto mt-5 max-w-[600px] text-muted">{f.lead}</p>
          <MoreLink d={d} id={f.id} />
        </Reveal>

        <Reveal className="mt-12 sm:mt-16">
          <FeatureStage d={d} f={f} />
        </Reveal>

        <Reveal className="mt-12 grid gap-8 sm:grid-cols-3 sm:gap-10">
          {f.points.map((p, i) => {
            const icon = (POINT_ICONS[f.id] ?? POINT_ICONS.pilot)[i] ?? "zap";
            return (
              <div key={p.b}>
                <Icon3D name={icon} size={52} />
                <h3 className="mt-4 text-[18px] font-semibold tracking-[-0.015em] text-fg">{p.b.replace(/\.$/, "")}</h3>
                <p className="mt-1.5 text-[15px] leading-relaxed text-muted">{p.t}</p>
              </div>
            );
          })}
        </Reveal>
      </div>
    </section>
  );
}
