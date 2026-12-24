import type { CSSProperties } from "react";
import { GLYPH_NAMES, TONES, type Tone } from "./IconArt";

/** Icône 3D : le dessin est dans IconArt.tsx, servi en image par app/icones. */
export function Icon3D({ name, size = 48, tone = "blue", className = "", style }: { name: string; size?: number; tone?: Tone; className?: string; style?: CSSProperties }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- un SVG de 2 Ko : rien à optimiser
    <img
      src={`/icones/${GLYPH_NAMES.includes(name) ? name : "zap"}-${tone}.svg`}
      alt=""
      width={size}
      height={size}
      decoding="async"
      className={`shrink-0 ${className}`}
      style={{ filter: `drop-shadow(0 ${(size / 9).toFixed(1)}px ${(size / 7).toFixed(1)}px ${TONES[tone].glow})`, ...style }}
    />
  );
}
