import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

export type Tone = "light" | "blue" | "aqua" | "ink" | "red" | "add";

type Props = {
  icon?: LucideIcon;
  label: string;
  hint?: ReactNode;
  tone?: Tone;
  /** Only the icon on the key; the label is read by screen readers. */
  bare?: boolean;
  href?: string;
  onClick?: () => void;
  disabled?: boolean;
  pressed?: boolean;
  iconSize?: number;
  className?: string;
};

/** A keyboard key in 3D: it goes down under the finger. A link when `href` is given. */
export function Key({ icon: Icon, label, hint, tone = "light", bare, href, onClick, disabled, pressed, iconSize = 24, className }: Props) {
  const cls = cn("key", tone !== "light" && tone, className ?? "aspect-[1/1.02]");
  const face = (
    <span className={cn("face", bare && "center")}>
      {Icon && <Icon size={iconSize} strokeWidth={2} aria-hidden="true" className="shrink-0" />}
      {!bare && (
        <span className="min-w-0">
          <span className="label line-clamp-2 break-words">{label}</span>
          {hint && <span className="hint truncate">{hint}</span>}
        </span>
      )}
    </span>
  );
  if (href) {
    return (
      <a href={href} className={cls} aria-label={bare ? label : undefined}>
        {face}
      </a>
    );
  }
  return (
    <button
      type="button"
      className={cls}
      disabled={disabled}
      aria-pressed={pressed}
      aria-label={bare ? label : undefined}
      onClick={() => {
        navigator.vibrate?.(8);
        onClick?.();
      }}
    >
      {face}
    </button>
  );
}
