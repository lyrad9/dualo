import type { ReactNode } from "react";

/*
 * Icônes 3D dessinées à la main en SVG : une tuile en relief (tranche, face en dégradé,
 * liseré de lumière, reflet) et un pictogramme en volume (épaisseur, ombre, dégradé).
 * Chaque pictogramme est un masque sur une grille de 24 : blanc = plein, noir = creux, gris = vitre.
 */

const S = { fill: "none", stroke: "#fff", strokeLinecap: "round", strokeLinejoin: "round" } as const;

const GLYPHS: Record<string, ReactNode> = {
  gauge: (
    <>
      <path d="M3.5 16a8.5 8.5 0 0 1 17 0h-3a5.5 5.5 0 0 0-11 0z" />
      <path d="M12 18a2 2 0 0 1-1.4-3.4l6-5.6-3.4 7.8A2 2 0 0 1 12 18z" />
    </>
  ),
  cursor: <path d="M5 3.2 19.2 10l-6.1 1.9-2.6 6.4z" {...S} fill="#fff" strokeWidth={1.6} />,
  zoom: (
    <>
      <path fillRule="evenodd" d="M10.5 3a7.5 7.5 0 1 1 0 15 7.5 7.5 0 0 1 0-15zm0 3a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9z" />
      <path d="m15.6 17.7 2.1-2.1 4 4a1.5 1.5 0 0 1-2.1 2.1z" />
      <path d="M10.5 8.3v4.4M8.3 10.5h4.4" {...S} strokeWidth={1.6} />
    </>
  ),
  download: (
    <>
      <path d="M10.5 2.5h3v7.5H17l-5 5.5-5-5.5h3.5z" />
      <path d="M3 14h3v4h12v-4h3v5.5a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 19.5z" />
    </>
  ),
  upload: (
    <>
      <path d="M10.5 16h3V8.5H17L12 3 7 8.5h3.5z" />
      <path d="M3 14h3v4h12v-4h3v5.5a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 19.5z" />
    </>
  ),
  files: (
    <>
      <path fill="#8a8a8a" d="M9.5 2h6.5l4 4v10.5a1.5 1.5 0 0 1-1.5 1.5h-9a1.5 1.5 0 0 1-1.5-1.5v-13A1.5 1.5 0 0 1 9.5 2z" />
      <path d="M5.5 6H12l4 4v10.5a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 4 20.5v-13A1.5 1.5 0 0 1 5.5 6z" />
      <path fill="#000" d="M12 6v3a1 1 0 0 0 1 1h3z" />
    </>
  ),
  trash: (
    <>
      <path d="M9.5 2.5h5a1 1 0 0 1 1 1V5h-7V3.5a1 1 0 0 1 1-1z" />
      <rect x="3.5" y="5" width="17" height="2.8" rx="1.4" />
      <path d="M5.3 9.2h13.4l-1.1 10.9a2 2 0 0 1-2 1.8H8.4a2 2 0 0 1-2-1.8z" />
      <path d="M10 12.5v6M14 12.5v6" {...S} stroke="#000" strokeWidth={1.4} />
    </>
  ),
  tv: (
    <>
      <rect x="2" y="3.5" width="20" height="14" rx="2.2" />
      <rect x="3.8" y="5.3" width="16.4" height="10.4" rx="1" fill="#7a7a7a" />
      <path fill="#a8a8a8" d="M3.8 5.3h8l-5 10.4h-3z" />
      <rect x="7.5" y="19.3" width="9" height="2.2" rx="1.1" />
    </>
  ),
  maximize: <path d="M4 9.5V4h5.5M14.5 4H20v5.5M20 14.5V20h-5.5M9.5 20H4v-5.5" {...S} strokeWidth={2.8} />,
  eye: (
    <>
      <path d="M12 5c5 0 8.6 3.6 10 7-1.4 3.4-5 7-10 7S3.4 15.4 2 12c1.4-3.4 5-7 10-7z" />
      <circle cx="12" cy="12" r="4.4" fill="#000" />
      <circle cx="12" cy="12" r="2.6" />
    </>
  ),
  camera: (
    <>
      <path d="M8.5 4h7l1.5 2.5H20a2 2 0 0 1 2 2V18a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8.5a2 2 0 0 1 2-2h3z" />
      <circle cx="12" cy="13" r="4.8" fill="#000" />
      <circle cx="12" cy="13" r="3.2" fill="#9a9a9a" />
      <circle cx="11" cy="12" r="1" />
      <circle cx="18.4" cy="9.2" r="1" fill="#000" />
    </>
  ),
  click: (
    <>
      <path d="M9.5 8.5 20 13.8l-4.5 1.4-1.9 4.6z" {...S} fill="#fff" strokeWidth={1.4} />
      <path d="M6.2 3.2l1 2.2M2.8 7l2.3.6M3.4 11.8l2-1.1" {...S} strokeWidth={2} />
    </>
  ),
  switchcam: (
    <>
      <path d="M8.5 4h7l1.5 2.5H20a2 2 0 0 1 2 2V18a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8.5a2 2 0 0 1 2-2h3z" />
      <path d="M15.6 13a3.6 3.6 0 1 1-1.2-2.7" {...S} stroke="#000" strokeWidth={1.8} />
      <path fill="#000" d="M16.4 8.6v3.6h-3.6z" />
    </>
  ),
  zap: <path d="M13.5 2 4.5 13.5h6L9.5 22l9-12h-6z" {...S} fill="#fff" strokeWidth={1.2} />,
  music: <path d="M9 18a3 3 0 1 1-2-2.8V5.2L19 3v12a3 3 0 1 1-2-2.8V6.4l-8 1.5z" />,
  link: (
    <g transform="rotate(-45 12 12)">
      <rect x="1.5" y="8.6" width="11.5" height="6.8" rx="3.4" {...S} strokeWidth={2.6} />
      <rect x="11" y="8.6" width="11.5" height="6.8" rx="3.4" {...S} strokeWidth={2.6} />
    </g>
  ),
  mic: (
    <>
      <rect x="8.5" y="2" width="7" height="12.5" rx="3.5" />
      <path d="M5.2 11a6.8 6.8 0 0 0 13.6 0" {...S} strokeWidth={2.3} />
      <rect x="10.8" y="17.4" width="2.4" height="3.4" />
      <rect x="7.5" y="20" width="9" height="2.2" rx="1.1" />
    </>
  ),
  laser: (
    <>
      <rect x="11.2" y="6.5" width="5" height="16" rx="2.5" transform="rotate(-45 13.7 14.5)" />
      <circle cx="5.5" cy="5.5" r="2.6" />
      <path d="M5.5 0.8v1M10.2 5.5h-1M1 5.5h.8M2.2 2.2l.7.7M8.8 2.2l-.7.7" {...S} strokeWidth={1.4} />
    </>
  ),
  battery: (
    <>
      <path fillRule="evenodd" d="M4 7h13a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2zm.4 2.2v5.6h12.2V9.2z" />
      <rect x="19.8" y="10" width="2.2" height="4" rx="1" />
      <rect x="5.6" y="10.3" width="6.5" height="3.4" rx=".8" />
    </>
  ),
  clipboard: (
    <>
      <rect x="4.5" y="4" width="15" height="18" rx="2.5" />
      <rect x="7.4" y="2.2" width="9.2" height="5.6" rx="2" fill="#000" />
      <rect x="8.7" y="1.5" width="6.6" height="4.8" rx="1.5" />
      <rect x="8" y="11" width="8" height="1.8" rx=".9" fill="#000" />
      <rect x="8" y="15" width="5.5" height="1.8" rx=".9" fill="#000" />
    </>
  ),
  bell: (
    <>
      <path d="M12 2.5a1.5 1.5 0 0 1 1.5 1.5v.6a6.5 6.5 0 0 1 5 6.4v3.5l2 3v1h-17v-1l2-3V11a6.5 6.5 0 0 1 5-6.4V4A1.5 1.5 0 0 1 12 2.5z" />
      <path d="M9.5 20h5a2.5 2.5 0 0 1-5 0z" />
    </>
  ),
  ring: (
    <>
      <path d="M12 4.5a1.3 1.3 0 0 1 1.3 1.3v.5a5.4 5.4 0 0 1 4.2 5.3v2.9l1.7 2.5v.9H4.8v-.9l1.7-2.5v-2.9a5.4 5.4 0 0 1 4.2-5.3v-.5A1.3 1.3 0 0 1 12 4.5z" />
      <path d="M10 19.3h4a2 2 0 0 1-4 0z" />
      <path d="M2.8 8.5a9.5 9.5 0 0 1 2.6-4.3M21.2 8.5a9.5 9.5 0 0 0-2.6-4.3" {...S} strokeWidth={2.2} />
    </>
  ),
  globe: (
    <>
      <circle cx="12" cy="12" r="10" />
      <ellipse cx="12" cy="12" rx="4.2" ry="10" {...S} stroke="#000" strokeWidth={1.4} />
      <path d="M2 12h20M3.6 7h16.8M3.6 17h16.8" {...S} stroke="#000" strokeWidth={1.4} />
    </>
  ),
  phone: (
    <>
      <rect x="6" y="1.5" width="12" height="21" rx="3" />
      <rect x="7.6" y="3.2" width="8.8" height="17.6" rx="1.8" fill="#7a7a7a" />
      <path fill="#a6a6a6" d="M7.6 5v-1a.8.8 0 0 1 .8-.8h4.8L7.6 14z" />
      <rect x="10.4" y="4" width="3.2" height="1" rx=".5" fill="#000" />
    </>
  ),
  laptop: (
    <>
      <rect x="4" y="4" width="16" height="11.5" rx="1.6" />
      <rect x="5.6" y="5.6" width="12.8" height="8.3" rx=".6" fill="#7a7a7a" />
      <path fill="#a6a6a6" d="M5.6 5.6h6.5l-4.5 8.3h-2z" />
      <path d="M1.5 16.8h21l-.9 2a1.6 1.6 0 0 1-1.5 1H3.9a1.6 1.6 0 0 1-1.5-1z" />
    </>
  ),
  wifi: (
    <>
      <path d="M2.5 9a13.5 13.5 0 0 1 19 0M5.8 12.5a8.8 8.8 0 0 1 12.4 0M9.1 16a4.2 4.2 0 0 1 5.8 0" {...S} strokeWidth={2.6} />
      <circle cx="12" cy="19.3" r="1.8" />
    </>
  ),
  key: (
    <>
      <path fillRule="evenodd" d="M8 6.5a5.5 5.5 0 1 1 0 11 5.5 5.5 0 0 1 0-11zm0 3.4a2.1 2.1 0 1 0 0 4.2 2.1 2.1 0 0 0 0-4.2z" />
      <path d="M12.5 10.6H22v2.9h-1.6v2.7h-2.8v-2.7h-5.1z" />
    </>
  ),
  lock: (
    <>
      <path d="M8 10.5V7.5a4 4 0 0 1 8 0v3" {...S} strokeWidth={2.6} />
      <rect x="4.5" y="10" width="15" height="12" rx="2.6" />
      <circle cx="12" cy="15.2" r="1.7" fill="#000" />
      <rect x="11.2" y="15.5" width="1.6" height="3.4" rx=".8" fill="#000" />
    </>
  ),
  moon: <path d="M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5z" />,
  restart: (
    <>
      <path d="M19 12a7 7 0 1 1-2.2-5.1" {...S} strokeWidth={2.8} />
      <path d="M14.2 3.2h6v6z" />
    </>
  ),
  power: <path d="M12 2.8v8M7 5.8a8 8 0 1 0 10 0" {...S} strokeWidth={2.8} />,
  image: (
    <>
      <rect x="2.5" y="4" width="19" height="16" rx="2.5" />
      <path fill="#000" d="M5 18l5-6.2 3.5 4.2 2.5-3 3 5z" />
      <circle cx="16" cy="8.5" r="1.9" fill="#000" />
    </>
  ),
};

export const GLYPH_NAMES = Object.keys(GLYPHS);

export type Tone = "blue" | "red" | "aqua" | "ink" | "glass";
export const TONES: Record<Tone, { face: [string, string, string]; base: string; glyph: [string, string]; deep: string; glow: string }> = {
  blue: { face: ["#7d9bff", "#3563ff", "#1d3ccc"], base: "#13289a", glyph: ["#ffffff", "#d3deff"], deep: "#1a34b8", glow: "rgb(46 91 255 / 0.55)" },
  red: { face: ["#ff8a80", "#ff453a", "#d1271d"], base: "#9e140c", glyph: ["#ffffff", "#ffd9d6"], deep: "#b3170e", glow: "rgb(255 69 58 / 0.5)" },
  aqua: { face: ["#7ff2e5", "#14d9c4", "#0aa898"], base: "#067a6e", glyph: ["#ffffff", "#d4fbf6"], deep: "#08907f", glow: "rgb(20 217 196 / 0.5)" },
  ink: { face: ["#3a4160", "#1a1f38", "#0b1020"], base: "#05070f", glyph: ["#ffffff", "#9fb4ff"], deep: "#000", glow: "rgb(11 16 32 / 0.5)" },
  glass: { face: ["rgb(255 255 255/0.32)", "rgb(255 255 255/0.14)", "rgb(255 255 255/0.08)"], base: "rgb(255 255 255/0.06)", glyph: ["#ffffff", "#bff6ee"], deep: "rgb(0 0 0/0.45)", glow: "rgb(0 0 0 / 0.4)" },
};

/** Le dessin seul, servi en fichier par app/icones : répété dans chaque page, il pesait plus lourd que le texte. */
export function IconArt({ name, tone }: { name: string; tone: Tone }) {
  const id = "";
  const t = TONES[tone];
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 64 64"
      width="64"
      height="64"
    >
      <defs>
        <linearGradient id={`f${id}`} x1="0.2" y1="0" x2="0.8" y2="1">
          <stop offset="0" stopColor={t.face[0]} />
          <stop offset="0.55" stopColor={t.face[1]} />
          <stop offset="1" stopColor={t.face[2]} />
        </linearGradient>
        <linearGradient id={`r${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity="0.75" />
          <stop offset="0.35" stopColor="#fff" stopOpacity="0.08" />
          <stop offset="1" stopColor="#fff" stopOpacity="0.18" />
        </linearGradient>
        <radialGradient id={`g${id}`} cx="0.35" cy="0" r="0.75">
          <stop offset="0" stopColor="#fff" stopOpacity="0.45" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`y${id}`} x1="0" y1="0" x2="0.3" y2="1">
          <stop offset="0" stopColor={t.glyph[0]} />
          <stop offset="1" stopColor={t.glyph[1]} />
        </linearGradient>
        <filter id={`b${id}`} x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation="1.6" />
        </filter>
        <mask id={`m${id}`} maskUnits="userSpaceOnUse" x="0" y="0" width="64" height="64">
          <g transform="translate(13 12) scale(1.58)" fill="#fff">
            {GLYPHS[name] ?? GLYPHS.zap}
          </g>
        </mask>
      </defs>
      {/* tranche de la tuile */}
      <rect x="4" y="7.5" width="56" height="54" rx="17" fill={t.base} />
      {/* face */}
      <rect x="4" y="3" width="56" height="55" rx="17" fill={`url(#f${id})`} />
      <rect x="4.7" y="3.7" width="54.6" height="53.6" rx="16.3" fill="none" stroke={`url(#r${id})`} strokeWidth="1.4" />
      <ellipse cx="26" cy="8" rx="30" ry="16" fill={`url(#g${id})`} />
      {/* pictogramme : ombre portée, épaisseur, face éclairée */}
      <g filter={`url(#b${id})`} opacity="0.55" transform="translate(0 3.2)">
        <rect width="64" height="64" fill={t.deep} mask={`url(#m${id})`} />
      </g>
      <rect width="64" height="64" fill={t.deep} mask={`url(#m${id})`} transform="translate(0 1.7)" />
      <rect width="64" height="64" fill={`url(#y${id})`} mask={`url(#m${id})`} />
    </svg>
  );
}
