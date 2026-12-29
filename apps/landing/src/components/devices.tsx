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

/** iPhone 17 Pro, argent. Écran 1206 × 2622 dans une image de 1350 × 2760. */
export function Phone({ children, landscape = false, className = "" }: { children: ReactNode; landscape?: boolean; className?: string }) {
  const screen = landscape
    ? { left: "2.5%", top: "5.333%", width: "95%", height: "89.333%", borderRadius: "7.25% / 15.75%" }
    : { left: "5.333%", top: "2.5%", width: "89.333%", height: "95%", borderRadius: "15.75% / 7.25%" };
  return (
    <div className={`${pos(className)} ${className}`} style={{ containerType: "inline-size" }}>
      <div className={`relative [filter:drop-shadow(0_3cqw_4cqw_rgb(11_16_32/0.32))] ${landscape ? "aspect-[2760/1350]" : "aspect-[1350/2760]"}`}>
        <div className="absolute overflow-hidden bg-canvas" style={screen}>
          {children}
        </div>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={landscape ? "/devices/iphone-land.webp" : "/devices/iphone.webp"} alt="" draggable={false} className="pointer-events-none absolute inset-0 size-full select-none" />
      </div>
    </div>
  );
}

/**
 * PC et téléphone posés sur la même ligne : le téléphone passe devant et recouvre le bord de l'écran du PC.
 * `side` : le côté du téléphone. Les mesures sont en % de la largeur du duo.
 */
export function Duo({ laptop, phone, side = "right", className = "" }: { laptop: ReactNode; phone: ReactNode; side?: "left" | "right"; className?: string }) {
  return (
    <div className={`${pos(className)} ${className}`}>
      <div className="relative aspect-[1000/613]">
        <Laptop className={`absolute bottom-0 w-[88%] ${side === "right" ? "left-0" : "right-0"}`}>{laptop}</Laptop>
        <Phone className={`absolute bottom-0 w-[30%] ${side === "right" ? "right-0" : "left-0"}`}>{phone}</Phone>
      </div>
    </div>
  );
}

/** Téléphone Android : bords droits et fins, caméra ronde au milieu, boutons à droite. Dessiné, sans marque. */
export function AndroidPhone({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <div className={`${pos(className)} ${className}`} style={{ containerType: "inline-size" }}>
      <div className="relative aspect-[1000/2130] [filter:drop-shadow(0_3cqw_4cqw_rgb(11_16_32/0.32))]">
        <span className="absolute -right-[0.9%] top-[19%] h-[11%] w-[1.8%] rounded-r-[0.6cqw] bg-[linear-gradient(90deg,#5d626d,#a3a8b3)]" />
        <span className="absolute -right-[0.9%] top-[34%] h-[6%] w-[1.8%] rounded-r-[0.6cqw] bg-[linear-gradient(90deg,#5d626d,#a3a8b3)]" />
        <div className="absolute inset-0 rounded-[12.5cqw] bg-[linear-gradient(135deg,#c9ced8,#6d727d_22%,#b4b9c4_50%,#5f646f_78%,#c3c8d2)]" />
        <div className="absolute inset-[1.1cqw] rounded-[11.6cqw] bg-[#05070d]" />
        <div className="absolute inset-[3.2cqw] overflow-hidden rounded-[9.6cqw] bg-black">{children}</div>
        <span className="absolute left-1/2 top-[5.6cqw] size-[4.6cqw] -translate-x-1/2 rounded-full bg-black shadow-[inset_0_0_0.8cqw_rgb(70_90_140/0.7)]" />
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
