import type { ReactNode } from "react";
import type { Dict } from "@/content/types";
import { LINUX_URL, MAC_URL, OTHER_FILES, PLAY_URL, WINDOWS_URL, webUrl } from "@/lib/links";
import { Nav } from "./Nav";
import { Footer } from "./Footer";
import { AppleIcon, LinuxIcon, PlayIcon, Roll, WindowsIcon } from "./Download";

/* Où mène chaque carte. Sans adresse dans lib/links.ts : mention « Bientôt ». */
const TARGET: Record<string, string | null> = { windows: WINDOWS_URL, macos: MAC_URL, linux: LINUX_URL, android: PLAY_URL };

const LOGO: Record<string, ReactNode> = {
  windows: (
    <span className="text-[#0078d4] [&_svg]:size-9">
      <WindowsIcon />
    </span>
  ),
  macos: <AppleIcon className="size-10 text-ink" />,
  linux: <LinuxIcon className="size-10 text-ink" />,
  android: <PlayIcon className="h-10 w-9" />,
};

function Check({ on }: { on: boolean }) {
  return on ? (
    <svg viewBox="0 0 20 20" className="mx-auto size-5" aria-label="Oui">
      <circle cx="10" cy="10" r="10" fill="#14d9c4" />
      <path d="m6 10.3 2.6 2.6L14.2 7.4" fill="none" stroke="#0b1020" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  ) : (
    <svg viewBox="0 0 20 20" className="mx-auto size-5" aria-label="Non">
      <circle cx="10" cy="10" r="10" fill="#e4e8f1" />
      <path d="M7 10h6" stroke="#8a93a8" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

/** Page « Télécharger » : une carte par système, la version web, et ce que chacune sait faire. */
export function DownloadPage({ d }: { d: Dict }) {
  const t = d.dl;
  return (
    <>
      <Nav d={{ ...d, nav: { ...d.nav, otherHref: d.lang === "fr" ? "/en/download" : "/telecharger" } }} />
      <main className="relative overflow-hidden bg-canvas px-4 pb-28 pt-36 sm:pt-44">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-[900px] bg-[url(/bg/hero.webp)] bg-cover bg-bottom opacity-80" />
        <div className="pointer-events-none absolute inset-x-0 top-0 h-[420px] bg-[linear-gradient(180deg,#f6f7fb_35%,transparent)]" />

        <div className="relative mx-auto max-w-[1100px]">
          <div className="mx-auto max-w-[720px] text-center">
            <p className="text-[15px] font-semibold text-brand">{t.eyebrow}</p>
            <h1 className="t-h2 mt-3">{t.title}</h1>
            <p className="t-lead mx-auto mt-5 max-w-[600px] text-muted">{t.lead}</p>
          </div>

          <div className="mt-14 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {t.platforms.map((p) => {
              const href = TARGET[p.id];
              return (
                <div key={p.id} className="flex flex-col rounded-[22px] bg-white/80 p-6 ring-1 ring-black/5 backdrop-blur-md shadow-[0_24px_50px_-30px_rgb(11_16_32/0.35)]">
                  <div className="flex h-12 items-center">{LOGO[p.id]}</div>
                  <h2 className="mt-5 flex items-center gap-2 text-[22px] font-semibold tracking-[-0.02em]">
                    {p.name}
                    {p.beta && <span className="rounded-full bg-brand/10 px-2.5 py-0.5 text-[12px] font-semibold tracking-normal text-brand">{p.beta}</span>}
                  </h2>
                  <p className="mt-1.5 flex-1 text-[14px] leading-relaxed text-muted">{p.detail}</p>
                  {href ? (
                    <a href={href} rel="nofollow" className="btn-primary mt-6 inline-flex h-12 items-center justify-center rounded-[14px] px-4 text-[15px] font-semibold">
                      <Roll>{p.cta}</Roll>
                    </a>
                  ) : (
                    <span className="mt-6 inline-flex h-12 items-center justify-center rounded-[14px] border-[3px] border-dashed border-line text-[15px] font-semibold text-muted">
                      {t.soon}
                    </span>
                  )}
                  {/* Ligne gardée sur chaque carte pour que les boutons restent alignés. */}
                  <p className="mt-3 flex min-h-5 justify-center gap-4 text-[13px] font-medium max-sm:empty:hidden">
                    {OTHER_FILES[p.id]?.map((f) => (
                      <a key={f.href} href={f.href} rel="nofollow" className="text-brand hover:underline">
                        {f.name}
                      </a>
                    ))}
                  </p>
                </div>
              );
            })}
          </div>

          {/* Version web */}
          <div id="web" className="relative mt-6 scroll-mt-28 overflow-hidden rounded-[24px] bg-[url(/bg/pilot.webp)] bg-cover bg-center p-8 text-white ring-1 ring-white/10 sm:flex sm:items-center sm:justify-between sm:gap-10 sm:p-10">
            <div className="max-w-[560px]">
              <h2 className="text-[26px] font-semibold tracking-[-0.02em]">{t.webTitle}</h2>
              <p className="mt-2 text-[16px] leading-relaxed text-white/70">{t.webLead}</p>
            </div>
            <a href={webUrl(d.lang)} className="btn-secondary !text-brand mt-6 inline-flex h-14 shrink-0 items-center gap-3 rounded-[16px] px-6 text-[16px] font-semibold sm:mt-0">
              <svg viewBox="0 0 24 24" className="size-[19px]" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" aria-hidden="true">
                <circle cx="12" cy="12" r="9.2" />
                <path d="M2.8 12h18.4M12 2.8c2.6 2.7 3.9 5.7 3.9 9.2s-1.3 6.5-3.9 9.2c-2.6-2.7-3.9-5.7-3.9-9.2S9.4 5.5 12 2.8z" />
              </svg>
              <Roll>{t.webCta}</Roll>
            </a>
          </div>

          {/* Web ou app */}
          <div className="mx-auto mt-24 max-w-[760px]">
            <h2 className="t-h2-left text-center">{t.compareTitle}</h2>
            <div className="mt-8 overflow-hidden rounded-[22px] bg-white ring-1 ring-line">
              <div className="grid grid-cols-[1fr_110px_110px] border-b border-line px-6 py-4 text-[14px] font-semibold sm:grid-cols-[1fr_140px_140px]">
                <span />
                <span className="text-center text-muted">{t.colWeb}</span>
                <span className="text-center text-brand">{t.colApp}</span>
              </div>
              {t.rows.map((r) => (
                <div key={r.label} className="grid grid-cols-[1fr_110px_110px] items-center border-b border-line px-6 py-3.5 text-[15px] last:border-0 sm:grid-cols-[1fr_140px_140px]">
                  <span>{r.label}</span>
                  <Check on={r.web} />
                  <Check on />
                </div>
              ))}
            </div>
          </div>

          <p className="mt-16 text-center">
            <a href={d.lang === "fr" ? "/" : "/en"} className="text-[15px] font-medium text-brand hover:underline">
              ← {t.back}
            </a>
          </p>
        </div>
      </main>
      <Footer d={d} other={d.lang === "fr" ? "/en/download" : "/telecharger"} />
    </>
  );
}
