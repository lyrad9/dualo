import type { ButtonHTMLAttributes, ReactNode } from "react";
import {
  Archive, File, FileCode2, FileText, Folder, Image as ImageIcon, Music, Video, type LucideIcon,
} from "lucide-react";
import type { Kind } from "./api";
import { cn } from "@/lib/utils";
import { Button as UiButton } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

export function Mark({ className = "size-7" }: { className?: string }) {
  return (
    <svg viewBox="0 0 256 256" className={className} aria-hidden="true">
      <path fill="#14D9C4" d="M101 36 H57 C44.9 36 35 45.9 35 58 V198 C35 210.1 44.9 220 57 220 H101 L69 188 V68 Z" />
      <path fill="#2E5BFF" d="M125 36 H129 A92 92 0 0 1 129 220 H125 L93 188 H129 A58 60 0 0 0 129 68 H93 Z" />
    </svg>
  );
}

export function Wordmark({ className = "h-[18px]" }: { className?: string }) {
  return (
    <svg viewBox="0 38 610 165" className={className} role="img" aria-label="dualo">
      <g fill="currentColor">
        <path fillRule="evenodd" d="M61 79 A61 61 0 1 1 61 201 A61 61 0 1 1 61 79 Z M61 105 A35 35 0 1 0 61 175 A35 35 0 1 0 61 105 Z M351 79 A61 61 0 1 1 351 201 A61 61 0 1 1 351 79 Z M351 105 A35 35 0 1 0 351 175 A35 35 0 1 0 351 105 Z M546 79 A61 61 0 1 1 546 201 A61 61 0 1 1 546 79 Z M546 105 A35 35 0 1 0 546 175 A35 35 0 1 0 546 105 Z" />
        <path d="M95 40 H121 V200 H95 Z" />
        <path d="M146 80 H172 V141 H146 Z" />
        <path d="M146 140 A60 60 0 0 0 266 140 H240 A34 34 0 0 1 172 140 Z" />
        <path d="M240 80 H266 V200 H240 Z" />
        <path d="M385 80 H411 V200 H385 Z" />
        <path d="M435 40 H461 V200 H435 Z" />
      </g>
    </svg>
  );
}

export function Logo() {
  return (
    <span className="flex items-center gap-2.5 text-fg">
      <Mark className="size-7" />
      <Wordmark className="h-[17px]" />
    </span>
  );
}

const KIND_ICON: Record<Kind, [LucideIcon, string]> = {
  folder: [Folder, "text-brand"],
  image: [ImageIcon, "text-fuchsia-500"],
  video: [Video, "text-rose-500"],
  audio: [Music, "text-amber-500"],
  document: [FileText, "text-sky-500"],
  archive: [Archive, "text-orange-500"],
  code: [FileCode2, "text-emerald-500"],
  other: [File, "text-faint"],
};

export function KindIcon({ kind, className = "size-5" }: { kind: Kind; className?: string }) {
  const [Icon, color] = KIND_ICON[kind];
  return <Icon className={`${className} ${color}`} strokeWidth={1.75} aria-hidden="true" />;
}

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "ghost" | "soft" | "danger"; icon?: ReactNode };

/** Dualo buttons, drawn by shadcn/ui's Button. */
export function Button({ variant = "soft", icon, className = "", children, ...rest }: BtnProps) {
  const v = { primary: "default", soft: "outline", ghost: "ghost", danger: "ghost" } as const;
  return (
    <UiButton
      {...rest}
      variant={v[variant]}
      className={cn(
        "h-9 rounded-xl px-3.5",
        variant === "primary" && "shadow-sm shadow-primary/25",
        variant === "soft" && "bg-card",
        variant === "danger" && "text-destructive hover:bg-destructive/10 hover:text-destructive",
        className,
      )}
    >
      {icon}
      {children}
    </UiButton>
  );
}

/** Square icon button with a tooltip (the label is also read by screen readers). */
export function IconButton({ label, children, className = "", ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <UiButton
          {...rest}
          variant="ghost"
          size="icon"
          aria-label={label}
          className={cn("size-9 rounded-xl text-muted-foreground hover:text-foreground", className)}
        >
          {children}
        </UiButton>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}

export function Spinner({ className = "size-5" }: { className?: string }) {
  return (
    <svg className={`animate-spin ${className}`} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeOpacity=".2" strokeWidth="3" />
      <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

export function Empty({ icon, title, children }: { icon: ReactNode; title: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 px-6 py-20 text-center animate-rise">
      <div className="flex size-14 items-center justify-center rounded-2xl bg-sunken text-faint">{icon}</div>
      <p className="text-base font-semibold text-fg">{title}</p>
      {children && <div className="max-w-sm text-sm text-muted-foreground">{children}</div>}
    </div>
  );
}
