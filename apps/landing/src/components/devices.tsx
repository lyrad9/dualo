import type { CSSProperties, ReactNode, Ref } from "react";

/* Appareils réalistes, dessinés en CSS : verre, bordure métal, ombres de contact.
   Le contenu des écrans vient de vraies captures de Dualo (public/screens). */

export function Screen({ src, alt, pos = "center", className = "" }: { src: string; alt: string; pos?: string; className?: string }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt={alt} draggable={false} className={`absolute inset-0 size-full object-cover ${className}`} style={{ objectPosition: pos }} />;
}

/* Une classe « absolute » passée par l'appelant remplace le « relative » par défaut. */
const pos = (c: string) => (/\b(absolute|fixed)\b/.test(c) ? "" : "relative");

/*
 * Les cadres viennent des maquettes officielles d'Apple (Apple Design Resources, « Product Bezels »).
 * L'écran y est transparent : on place la capture dessous, aux mesures exactes du trou.
 */

/** MacBook Air 15 pouces, argent. Écran 2880 × 1864 dans une image de 3540 × 2300. */
export function Laptop({ children, className = "", native = true }: { children: ReactNode; className?: string; native?: boolean }) {
  return (
    <div className={`${pos(className)} ${className}`} style={{ containerType: "inline-size" }}>
      <div className="relative aspect-[3540/2300] [filter:drop-shadow(0_2.4cqw_2.6cqw_rgb(11_16_32/0.28))]">
        <div className="absolute overflow-hidden bg-black" style={{ left: "9.294%", top: "9.478%", width: "81.356%", height: "81.043%", borderRadius: "1.2% / 1.9%" }}>
          {/* Les captures Windows sont en 16:9 : on les cadre sur la hauteur. Un bureau macOS (native) remplit l'écran tel quel. */}
          <div className="absolute inset-y-0" style={native ? { left: 0, width: "100%" } : { left: "-7.535%", width: "115.07%" }}>
            {children}
          </div>
        </div>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/devices/macbook.webp" alt="" draggable={false} className="pointer-events-none absolute inset-0 size-full select-none" />
      </div>
    </div>
  );
}

/* Barre d'état d'iPhone : heure à gauche, réseau, Wi-Fi et batterie à droite. */
const IosStatus = ({ dark }: { dark?: boolean }) => (
  <div className={`absolute inset-x-0 top-0 z-10 flex h-[6.3%] items-center justify-between pl-[11%] pr-[8.5%] pt-[0.6cqw] text-[4.1cqw] font-semibold tracking-[-0.02em] ${dark ? "bg-black text-white" : "bg-canvas text-ink"}`}>
    <span>9:41</span>
    <span className="flex items-center gap-[1.3cqw]">
      <svg viewBox="0 0 18 12" className="h-[2.9cqw]" fill="currentColor"><rect x="0" y="8" width="3" height="4" rx="1" /><rect x="5" y="5.5" width="3" height="6.5" rx="1" /><rect x="10" y="3" width="3" height="9" rx="1" /><rect x="15" y="0" width="3" height="12" rx="1" /></svg>
      <svg viewBox="0 0 16 12" className="h-[2.9cqw]" fill="currentColor"><path d="M8 2.4c2.3 0 4.4.9 6 2.4l1.3-1.3A10.3 10.3 0 0 0 8 .5 10.3 10.3 0 0 0 .7 3.5L2 4.8a8.5 8.5 0 0 1 6-2.4Zm0 3.7c1.3 0 2.5.5 3.4 1.3l1.3-1.3A6.7 6.7 0 0 0 8 4.2a6.7 6.7 0 0 0-4.7 1.9l1.3 1.3c.9-.8 2.1-1.3 3.4-1.3Zm0 3.6c-.5 0-1 .2-1.3.5L8 11.5l1.3-1.3c-.3-.3-.8-.5-1.3-.5Z" /></svg>
      <span className="relative flex h-[3.1cqw] w-[6.6cqw] items-center rounded-[1cqw] border-[0.3cqw] border-current/40 p-[0.35cqw]">
        <span className="h-full w-[80%] rounded-[0.45cqw] bg-current" />
        <span className="absolute -right-[0.9cqw] top-1/2 h-[1.1cqw] w-[0.45cqw] -translate-y-1/2 rounded-r-full bg-current/40" />
      </span>
    </span>
  </div>
);

/* Barre d'onglets native de l'app mobile Dualo (Mon PC, Notifications, Partager), flottante comme sur iOS 26. */
function IosTabs() {
  const item = "flex h-full flex-1 flex-col items-center justify-center gap-[0.6cqw] rounded-full text-[2.7cqw] font-semibold";
  const ic = "size-[6.2cqw] fill-none stroke-current [stroke-linecap:round] [stroke-linejoin:round]";
  return (
    <div className="absolute inset-x-[5.5%] bottom-[2.9%] z-10 flex h-[7.3%] items-center rounded-full bg-white/75 p-[1.3cqw] text-[#3b4150] shadow-[inset_0_0_0_0.25cqw_rgb(255_255_255/0.9),0_0_0_0.15cqw_rgb(0_0_0/0.06),0_2.5cqw_7cqw_-2cqw_rgb(11_16_32/0.3)] backdrop-blur-xl">
      <span className={`${item} bg-ink/[0.06] text-brand`}>
        <svg viewBox="0 0 24 24" className={ic} strokeWidth="1.8"><rect x="2.5" y="3.5" width="19" height="13" rx="2" /><path d="M8.5 20.5h7M12 16.5v4" /></svg>
        Mon PC
      </span>
      <span className={item}>
        <svg viewBox="0 0 24 24" className={ic} strokeWidth="1.8"><path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z" /><path d="M10 20.5a2 2 0 0 0 4 0" /></svg>
        Notifications
      </span>
      <span className={item}>
        <svg viewBox="0 0 24 24" className={ic} strokeWidth="1.8"><circle cx="12" cy="12" r="9.5" /><path d="M7.5 10h9l-2.5-2.5M16.5 14h-9l2.5 2.5" /></svg>
        Partager
      </span>
    </div>
  );
}

/** iPhone 17 Pro, argent. Écran 1206 × 2622 dans une image de 1350 × 2760. */
export function Phone({ children, landscape = false, status, tabs = false, className = "" }: { children: ReactNode; landscape?: boolean; status?: "light" | "dark"; tabs?: boolean; className?: string }) {
  const screen = landscape
    ? { left: "2.5%", top: "5.333%", width: "95%", height: "89.333%", borderRadius: "7.25% / 15.75%" }
    : { left: "5.333%", top: "2.5%", width: "89.333%", height: "95%", borderRadius: "15.75% / 7.25%" };
  return (
    <div className={`${pos(className)} ${className}`} style={{ containerType: "inline-size" }}>
      <div className={`relative [filter:drop-shadow(0_3cqw_4cqw_rgb(11_16_32/0.32))] ${landscape ? "aspect-[2760/1350]" : "aspect-[1350/2760]"}`}>
        <div className="absolute overflow-hidden bg-canvas" style={screen}>
          {status && !landscape && <IosStatus dark={status === "dark"} />}
          <div className={`absolute inset-x-0 bottom-0 ${status && !landscape ? "top-[6.3%]" : "top-0"}`}>{children}</div>
          {tabs && !landscape && <IosTabs />}
        </div>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={landscape ? "/devices/iphone-land.webp" : "/devices/iphone.webp"} alt="" draggable={false} className="pointer-events-none absolute inset-0 size-full select-none" />
      </div>
    </div>
  );
}

/** Téléviseur à bords fins sur pied central. */
export function Tv({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <div className={`${pos(className)} ${className}`} style={{ containerType: "inline-size" }}>
      <div className="relative rounded-[0.8cqw] bg-[linear-gradient(180deg,#26292f,#0e1014)] p-[0.7cqw] shadow-[0_3cqw_5cqw_-2cqw_rgb(11_16_32/0.5),0_0_0_0.15cqw_#3a3e47_inset]">
        <div className="relative aspect-[16/9] overflow-hidden rounded-[0.3cqw] bg-black">
          {children}
          <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(120deg,rgb(255_255_255/0.07)_0%,transparent_30%)]" />
        </div>
      </div>
      <div className="mx-auto h-[5cqw] w-[2.4cqw] bg-[linear-gradient(90deg,#9ca0a9,#d8dbe1,#9ca0a9)]" />
      <div className="mx-auto h-[1cqw] w-[26%] rounded-[0.6cqw] bg-[linear-gradient(180deg,#d8dbe1,#8f939c)] shadow-[0_1.5cqw_2cqw_-1cqw_rgb(11_16_32/0.5)]" />
    </div>
  );
}

/** Notification macOS (coin haut droit, sous la barre de menus). */
export function Toast({ title, body, img, className = "" }: { title: string; body: string; img?: string; className?: string }) {
  return (
    <div className={`absolute right-[1.2%] top-[5.2%] flex w-[29%] items-center gap-[3%] rounded-[1.4cqw] bg-white/80 p-[1.1%] shadow-[0_0.6cqw_1.8cqw_rgb(0_0_0/0.25)] ring-1 ring-black/10 backdrop-blur-xl ${className}`}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/logo.svg" alt="" className="size-[2.6cqw] shrink-0 rounded-[0.6cqw] bg-white p-[0.3cqw]" />
      <div className="min-w-0 flex-1 text-[1.05cqw] leading-snug text-[#1a1a1a]">
        <p className="font-semibold">Dualo · {title}</p>
        <p className="truncate text-[#444]">{body}</p>
      </div>
      {img && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={img} alt="" className="aspect-square w-[16%] shrink-0 rounded-[0.5cqw] object-cover" />
      )}
    </div>
  );
}

/** Pointeur de souris macOS. */
export function Cursor({ className = "", style, ref }: { className?: string; style?: CSSProperties; ref?: Ref<SVGSVGElement> }) {
  return (
    <svg ref={ref} viewBox="0 0 16 22" className={`pointer-events-none absolute z-30 w-[1.6cqw] min-w-[10px] drop-shadow-[0_1px_1.5px_rgb(0_0_0/0.45)] ${className}`} style={style} aria-hidden="true">
      <path d="M1 1v17.5l4.6-4.4 3 6.7 2.9-1.3-3-6.6H15z" fill="#000" stroke="#fff" strokeWidth="1.3" strokeLinejoin="round" />
    </svg>
  );
}
