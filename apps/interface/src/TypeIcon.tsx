import { useId, type ReactNode } from "react";

/** Small colour icons for the file-type filters: one shape and one colour per type. */
export type TypeIconName = "all" | "folder" | "image" | "video" | "audio" | "document" | "other" | "screenshot";

const COLORS: Record<TypeIconName, [string, string]> = {
  all: ["#6f8dff", "#2e5bff"],
  folder: ["#7cc4ff", "#2f8bf5"],
  image: ["#4fe0b5", "#0fae8c"],
  video: ["#ff8f9c", "#ee3f62"],
  audio: ["#c79bff", "#8a4bf0"],
  document: ["#ffc56b", "#f38a1f"],
  other: ["#a9b4cc", "#6b7794"],
  screenshot: ["#6fdcf2", "#1a9fc9"],
};

function shape(name: TypeIconName, fill: string): ReactNode {
  switch (name) {
    case "all":
      return (
        <>
          <rect x="2.5" y="2.5" width="8.5" height="8.5" rx="2.8" fill={fill} />
          <rect x="13" y="2.5" width="8.5" height="8.5" rx="4.25" fill="#14d9c4" />
          <rect x="2.5" y="13" width="8.5" height="8.5" rx="4.25" fill="#ffb03a" />
          <rect x="13" y="13" width="8.5" height="8.5" rx="2.8" fill="#ff6f86" />
        </>
      );
    case "folder":
      return (
        <>
          <path d="M2 7.2A3.2 3.2 0 0 1 5.2 4h3.5c.9 0 1.7.4 2.3 1l1.2 1.3h6.6A3.2 3.2 0 0 1 22 9.5V14H2z" fill="#1f6fd6" />
          <rect x="2" y="8.8" width="20" height="11.7" rx="3.2" fill={fill} />
          <rect x="5" y="16.6" width="6" height="1.5" rx=".75" fill="#fff" opacity=".75" />
        </>
      );
    case "image":
      return (
        <>
          <rect x="2" y="3" width="20" height="18" rx="4.6" fill={fill} />
          <circle cx="8" cy="8.7" r="2.1" fill="#fff4b8" />
          <path d="M2 17.2 7 12.8a1.7 1.7 0 0 1 2.3 0l2.6 2.5 3.4-3.9a1.7 1.7 0 0 1 2.5 0l4.2 4.5v.5A4.6 4.6 0 0 1 17.4 21H6.6A4.6 4.6 0 0 1 2 17.2z" fill="#fff" opacity=".92" />
        </>
      );
    case "video":
      return (
        <>
          <rect x="2" y="3.5" width="20" height="17" rx="4.8" fill={fill} />
          <path d="M9.6 8.9c0-.9 1-1.5 1.8-1l4.7 3.1c.7.5.7 1.5 0 2l-4.7 3.1c-.8.5-1.8-.1-1.8-1z" fill="#fff" />
        </>
      );
    case "audio":
      return (
        <>
          <circle cx="12" cy="12" r="10" fill={fill} />
          <path d="M10.2 15.6V8.4c0-.5.3-.9.8-1l4.4-1c.6-.1 1.2.3 1.2 1v6.8" fill="none" stroke="#fff" strokeWidth="1.7" strokeLinecap="round" />
          <circle cx="8.6" cy="15.7" r="2" fill="#fff" />
          <circle cx="15" cy="14.3" r="2" fill="#fff" />
        </>
      );
    case "document":
      return (
        <>
          <path d="M4 5.6A3.6 3.6 0 0 1 7.6 2H14l6 6v10.4a3.6 3.6 0 0 1-3.6 3.6H7.6A3.6 3.6 0 0 1 4 18.4z" fill={fill} />
          <path d="M14 2l6 6h-3.4A2.6 2.6 0 0 1 14 5.4z" fill="#fff" opacity=".65" />
          <path d="M8 12.2h8M8 15.2h8M8 18.2h4.6" stroke="#fff" strokeWidth="1.5" strokeLinecap="round" />
        </>
      );
    case "screenshot":
      return (
        <>
          <rect x="2" y="3" width="20" height="18" rx="4.6" fill={fill} />
          <path d="M6.5 10V8.6c0-.9.7-1.6 1.6-1.6h1.4M14.5 7h1.4c.9 0 1.6.7 1.6 1.6V10M17.5 14v1.4c0 .9-.7 1.6-1.6 1.6h-1.4M9.5 17H8.1c-.9 0-1.6-.7-1.6-1.6V14" fill="none" stroke="#fff" strokeWidth="1.7" strokeLinecap="round" />
        </>
      );
    case "other":
      return (
        <>
          <path d="M12 2.2 20.6 7 12 11.8 3.4 7z" fill="#c9d1e3" />
          <path d="M3 8.4l8.2 4.6v8.8l-6.7-3.7A3 3 0 0 1 3 15.5z" fill={fill} />
          <path d="M21 8.4 12.8 13v8.8l6.7-3.7a3 3 0 0 0 1.5-2.6z" fill="#7f8bab" />
        </>
      );
  }
}

export function TypeIcon({ name, className = "size-5" }: { name: TypeIconName; className?: string }) {
  const id = useId();
  const [from, to] = COLORS[name];
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={from} />
          <stop offset="1" stopColor={to} />
        </linearGradient>
      </defs>
      {shape(name, `url(#${id})`)}
    </svg>
  );
}
