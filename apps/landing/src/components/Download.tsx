"use client";

import { useEffect, useState } from "react";
import type { Dict } from "@/content/types";
import { PLAY_URL, WEB_URL, WINDOWS_URL } from "@/lib/links";

type Os = "pc" | "android" | "ios";

function detect(): Os {
  const ua = navigator.userAgent;
  if (/Android/i.test(ua)) return "android";
  if (/iPhone|iPad|iPod/i.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)) return "ios";
  return "pc";
}

export function useOs(): Os {
  const [os, setOs] = useState<Os>("pc");
  useEffect(() => setOs(detect()), []);
  return os;
}

/* Logos officiels (Apple et Linux : Simple Icons), affichés d'une seule couleur par masque. */
function MaskLogo({ src, className = "" }: { src: string; className?: string }) {
  return <span aria-hidden="true" className={`inline-block bg-current ${className}`} style={{ mask: `url(${src}) center / contain no-repeat`, WebkitMask: `url(${src}) center / contain no-repeat` }} />;
}
export const AppleIcon = ({ className = "size-[17px]" }: { className?: string }) => <MaskLogo src="/logos/apple.svg" className={className} />;
export const LinuxIcon = ({ className = "size-[17px]" }: { className?: string }) => <MaskLogo src="/logos/linux.svg" className={className} />;

export function WindowsIcon() {
  return (
    <svg viewBox="0 0 16 16" className="size-[15px]" fill="currentColor" aria-hidden="true">
      <path d="M0 2.2 6.5 1.3v6.2H0zM7.3 1.2 16 0v7.5H7.3zM0 8.3h6.5v6.3L0 13.7zM7.3 8.3H16V16l-8.7-1.2z" />
    </svg>
  );
}

/* Logo officiel de Google Play (2022), couleurs d'origine. */
export function PlayIcon({ className = "h-[22px] w-[20px]", mono = false }: { className?: string; mono?: boolean }) {
  return (
    <svg viewBox="0 0 28.99 31.99" className={className} aria-hidden="true" {...(mono ? { "data-mono": "" } : {})}>
      <path fill={mono ? "#fff" : "#ea4335"} fillOpacity={mono ? 0.78 : 1} stroke={mono ? "#2e5bff" : undefined} strokeWidth={mono ? 1.1 : undefined} strokeLinejoin="round" d="M13.54 15.28.12 29.34a3.66 3.66 0 0 0 5.33 2.16l15.1-8.6Z" />
      <path fill={mono ? "#fff" : "#fbbc04"} fillOpacity={mono ? 0.9 : 1} stroke={mono ? "#2e5bff" : undefined} strokeWidth={mono ? 1.1 : undefined} strokeLinejoin="round" d="m27.11 12.89-6.53-3.74-7.35 6.45 7.38 7.28 6.48-3.7a3.54 3.54 0 0 0 1.5-4.79 3.62 3.62 0 0 0-1.5-1.5z" />
      <path fill={mono ? "#fff" : "#4285f4"} fillOpacity={mono ? 1 : 1} stroke={mono ? "#2e5bff" : undefined} strokeWidth={mono ? 1.1 : undefined} strokeLinejoin="round" d="M.12 2.66a3.57 3.57 0 0 0-.12.92v24.84a3.57 3.57 0 0 0 .12.92L14 15.64Z" />
      <path fill={mono ? "#fff" : "#34a853"} fillOpacity={mono ? 0.86 : 1} stroke={mono ? "#2e5bff" : undefined} strokeWidth={mono ? 1.1 : undefined} strokeLinejoin="round" d="m13.64 16 6.94-6.85L5.5.51A3.73 3.73 0 0 0 3.63 0 3.64 3.64 0 0 0 .12 2.65Z" />
    </svg>
  );
}

const base = "inline-flex h-14 items-center justify-center gap-3 rounded-[16px] px-7 text-[16px] font-semibold tracking-[-0.01em]";

/** Libellé de bouton (l'effet au survol est le reflet de .btn-primary / .btn-secondary). */
export function Roll({ children }: { children: string }) {
  return <span>{children}</span>;
}

export function WindowsButton({ d, primary }: { d: Dict; primary: boolean }) {
  return (
    <a href={WINDOWS_URL} className={`${base} ${primary ? "btn-primary" : "btn-secondary"}`}>
      <WindowsIcon />
      <Roll>{d.download.windows}</Roll>
    </a>
  );
}

export function PlayButton({ d, primary }: { d: Dict; primary: boolean }) {
  return (
    <a href={PLAY_URL} className={`${base} ${primary ? "btn-primary" : "btn-secondary"} gap-2.5`} rel="noopener">
      <span className={primary ? "rounded-[8px] bg-white p-1.5" : ""}>
        <PlayIcon />
      </span>
      <span className="flex flex-col items-start leading-none">
        <span className={`text-[10px] font-medium ${primary ? "text-white/75" : "text-muted"}`}>{d.download.playTop}</span>
        <span className="mt-0.5"><Roll>{d.download.play}</Roll></span>
      </span>
    </a>
  );
}

/** Les deux boutons du hero : « Télécharger » (vers la page de choix) et « Version web ». */
export function DownloadButtons({ d, align = "center", note = true }: { d: Dict; align?: "center" | "start"; note?: boolean }) {
  const justify = align === "center" ? "justify-center" : "justify-start";
  return (
    <div className={`flex flex-col ${align === "center" ? "items-center" : "items-start"} gap-4`}>
      <div className={`flex w-full max-w-[360px] flex-col gap-3 sm:w-auto sm:max-w-none sm:flex-row ${justify}`}>
        <a href={d.download.href} className={`${base} btn-primary w-full sm:w-auto`}>
          <span className="flex items-center gap-2.5 border-r border-white/25 pr-3.5">
            <WindowsIcon />
            <AppleIcon />
            <LinuxIcon className="size-[18px]" />
            <PlayIcon mono className="h-[19px] w-[17px] drop-shadow-[0_1px_1px_rgb(11_30_110/0.45)]" />
          </span>
          <Roll>{d.download.get}</Roll>
        </a>
        <a href={WEB_URL} className={`${base} btn-secondary !text-brand w-full sm:w-auto`} rel="noopener">
          <svg viewBox="0 0 24 24" className="size-[19px]" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" aria-hidden="true">
            <circle cx="12" cy="12" r="9.2" />
            <path d="M2.8 12h18.4M12 2.8c2.6 2.7 3.9 5.7 3.9 9.2s-1.3 6.5-3.9 9.2c-2.6-2.7-3.9-5.7-3.9-9.2S9.4 5.5 12 2.8z" />
          </svg>
          <Roll>{d.download.web}</Roll>
        </a>
      </div>
      {note && <p className="text-[14px] text-muted">{d.download.webNote}</p>}
    </div>
  );
}
