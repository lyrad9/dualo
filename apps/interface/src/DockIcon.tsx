import type { ReactNode } from "react";

/**
 * The icons of the bottom bar, drawn for Dualo: full shapes in the two colours of the logo.
 * a: main shape, s: the part behind it, h: the highlight. White and aqua on the selected tab.
 */
export type DockIconName = "screen" | "photos" | "files" | "webcam" | "actions" | "notifs" | "ring" | "settings" | "pilot" | "share";

const BELL = "M12 2.6c-3.9 0-6.7 2.9-6.7 6.7v3.1c0 .9-.3 1.7-.8 2.4l-.9 1.3c-.8 1.2 0 2.7 1.4 2.7h14c1.4 0 2.2-1.5 1.4-2.7l-.9-1.3c-.5-.7-.8-1.5-.8-2.4V9.3c0-3.8-2.8-6.7-6.7-6.7z";

function shape(name: DockIconName, a: string, s: string, h: string): ReactNode {
  switch (name) {
    case "screen":
      return (
        <>
          <rect x="9.5" y="3" width="13" height="10" rx="2.8" fill={s} />
          <rect x="3" y="2" width="11.5" height="20" rx="3.6" fill={a} />
          <rect x="5" y="5" width="7.5" height="11.6" rx="1.6" fill={h} />
          <rect x="6.9" y="18.6" width="3.7" height="1.4" rx=".7" fill={s} />
        </>
      );
    case "photos":
      return (
        <>
          <rect x="7.2" y="2" width="14.4" height="14.4" rx="4" fill={s} transform="rotate(9 14.4 9.2)" />
          <rect x="2" y="6" width="16" height="16" rx="4.4" fill={a} />
          <circle cx="7.2" cy="11" r="2" fill={h} />
          <path d="M4.4 19.2 8.6 15a1.6 1.6 0 0 1 2.2 0l1 1 1.4-1.5a1.6 1.6 0 0 1 2.3 0l1.3 1.4v1.3c0 1.3-1 2.4-2.4 2.4H5.6c-.6 0-1-.2-1.2-.4z" fill={s} />
        </>
      );
    case "files":
      return (
        <>
          <path d="M2 7.4A3.4 3.4 0 0 1 5.4 4h3.2c1 0 1.9.4 2.5 1.1L12.4 6.6h6.2A3.4 3.4 0 0 1 22 10v6H2z" fill={s} />
          <rect x="6" y="7.6" width="12" height="7" rx="1.6" fill={h} />
          <path d="M2 13c0-1.7 1.4-3 3-3h14c1.7 0 3 1.4 3 3v4.4c0 2-1.6 3.6-3.6 3.6H5.6A3.6 3.6 0 0 1 2 17.4z" fill={a} />
        </>
      );
    case "webcam":
      return (
        <>
          <path d="M14.5 11.2 20 7.6c.9-.6 2.1 0 2.1 1.1v6.6c0 1.1-1.2 1.7-2.1 1.1l-5.5-3.6z" fill={s} />
          <rect x="1.9" y="5" width="15" height="14" rx="4.6" fill={a} />
          <circle cx="9.4" cy="12" r="3.7" fill={h} />
          <circle cx="8.3" cy="10.9" r="1.1" fill="#fff" />
        </>
      );
    case "actions":
      return (
        <>
          <rect x="2.4" y="3" width="4.8" height="18" rx="2.4" fill={s} />
          <rect x="9.6" y="3" width="4.8" height="18" rx="2.4" fill={s} />
          <rect x="16.8" y="3" width="4.8" height="18" rx="2.4" fill={s} />
          <circle cx="4.8" cy="15.4" r="3.3" fill={a} />
          <circle cx="12" cy="8" r="3.3" fill={h} />
          <circle cx="19.2" cy="13" r="3.3" fill={a} />
        </>
      );
    case "notifs":
      return (
        <>
          <path d="M8.6 18.4h6.8a3.4 3.4 0 0 1-6.8 0z" fill={h} />
          <path d={BELL} fill={a} />
          <path d="M8.2 10V9.2c0-1.8 1-3.2 2.6-3.7" fill="none" stroke={s} strokeWidth="1.8" strokeLinecap="round" />
        </>
      );
    case "ring":
      return (
        <>
          <path d="M3.2 9.4c.2-2.4 1.3-4.5 3-5.9M20.8 9.4c-.2-2.4-1.3-4.5-3-5.9" fill="none" stroke={h} strokeWidth="2.2" strokeLinecap="round" />
          <g transform="translate(2.4 3.4) scale(.8) rotate(-10 12 12)">
            <path d="M8.6 18.4h6.8a3.4 3.4 0 0 1-6.8 0z" fill={s} />
            <path d={BELL} fill={a} />
          </g>
        </>
      );
    case "settings":
      return (
        <>
          <g fill={s}>
            {[0, 45, 90, 135].map((r) => (
              <rect key={r} x="9.7" y="1.7" width="4.6" height="20.6" rx="2" transform={`rotate(${r} 12 12)`} />
            ))}
          </g>
          <circle cx="12" cy="12" r="7.5" fill={a} />
          <circle cx="12" cy="12" r="3.2" fill={h} />
        </>
      );
    case "pilot":
      return (
        <>
          <rect x="2" y="3" width="17" height="14" rx="4.2" fill={s} />
          <path d="M8.7 8.3c-.4-1.2.8-2.3 1.9-1.8l10.5 4.6c1.3.6 1.2 2.4-.1 2.8l-3.9 1.3c-.4.1-.7.4-.9.8l-1.7 3.7c-.6 1.3-2.4 1.2-2.9-.1z" fill={a} />
          <circle cx="6" cy="7" r="1.5" fill={h} />
        </>
      );
    case "share":
      return (
        <>
          <path d="M6 5.3 2.3 9c-.9.9-.3 2.4 1 2.4h1.9V19a2.3 2.3 0 0 0 4.6 0v-7.6h1.9c1.3 0 1.9-1.5 1-2.4L9 5.3a2.1 2.1 0 0 0-3 0z" fill={a} />
          <path d="m18 18.7 3.7-3.7c.9-.9.3-2.4-1-2.4h-1.9V5a2.3 2.3 0 0 0-4.6 0v7.6h-.4c-.6 1.2-.2 2 .3 2.4l3.9 3.7z" fill={h} />
        </>
      );
  }
}

export function DockIcon({ name, on, className }: { name: DockIconName; on: boolean; className?: string }) {
  const [a, s, h] = on ? ["#fff", "rgb(255 255 255 / 0.45)", "#5ff0de"] : ["#2e5bff", "#b4c5ff", "#14d9c4"];
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      {shape(name, a, s, h)}
    </svg>
  );
}
