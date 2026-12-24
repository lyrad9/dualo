import { useRef, type ButtonHTMLAttributes, type ReactNode } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { TypeIcon } from "./TypeIcon";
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

/** Same icons as the file-type filters; everything under "Autres" gets the box. */
export function KindIcon({ kind, className = "size-5" }: { kind: Kind; className?: string }) {
  const own = kind === "folder" || kind === "image" || kind === "video" || kind === "audio" || kind === "document";
  return <TypeIcon name={own ? kind : "other"} className={className} />;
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

/** Where we are among the folders: an arrow to the one above, and every step can be clicked. */
export function Crumbs({ items }: { items: { label: string; to: string }[] }) {
  return (
    <nav className="hidden min-w-0 flex-1 items-center gap-0.5 md:flex" aria-label="Fil d'Ariane">
      {items.length > 1 && (
        <a href={items[items.length - 2].to} aria-label={`Retour à ${items[items.length - 2].label}`} title={`Retour à ${items[items.length - 2].label}`} className="mr-1 flex size-10 shrink-0 items-center justify-center rounded-full bg-panel shadow-[0_1px_3px_rgb(11_16_32/0.12)] transition-colors hover:bg-brand hover:text-white">
          <ChevronLeft className="size-5" />
        </a>
      )}
      {items.map((c, i) => {
        const here = i === items.length - 1;
        return (
          <span key={c.to} className={`flex items-center gap-0.5 ${here ? "min-w-0" : "min-w-12"}`}>
            {i > 0 && <ChevronRight className="size-5 shrink-0 text-faint" aria-hidden="true" />}
            {here ? (
              <span aria-current="page" className="display truncate px-2 py-1 text-2xl">{c.label}</span>
            ) : (
              <a href={c.to} className="display truncate rounded-xl px-2 py-1 text-2xl text-muted-foreground transition-colors hover:bg-brand/10 hover:text-brand">{c.label}</a>
            )}
          </span>
        );
      })}
    </nav>
  );
}

/** A row wider than its place: slides with the mouse too, not only with a finger. A slide is not a click. */
export function SlideRow({ children }: { children: ReactNode }) {
  const row = useRef<HTMLDivElement>(null);
  const grab = useRef<{ x: number; left: number; moved: boolean } | null>(null);
  return (
    <div
      ref={row}
      className="-mx-1 -my-1 min-w-0 flex-1 cursor-grab overflow-x-auto px-1 py-1 select-none [scrollbar-width:none] active:cursor-grabbing [&_button]:cursor-[inherit]"
      onPointerDown={(e) => {
        if (e.pointerType === "mouse" && e.button === 0) grab.current = { x: e.clientX, left: row.current!.scrollLeft, moved: false };
      }}
      onPointerMove={(e) => {
        const g = grab.current;
        if (!g) return;
        if (!(e.buttons & 1)) return void (grab.current = null);
        if (!g.moved && Math.abs(e.clientX - g.x) < 5) return;
        if (!g.moved) row.current!.setPointerCapture(e.pointerId);
        g.moved = true;
        row.current!.scrollLeft = g.left - (e.clientX - g.x);
      }}
      onClickCapture={(e) => {
        if (grab.current?.moved) {
          e.preventDefault();
          e.stopPropagation();
        }
        grab.current = null;
      }}
      onDragStart={(e) => e.preventDefault()}
      onWheel={(e) => {
        if (!e.deltaX) row.current!.scrollLeft += e.deltaY;
      }}
    >
      {children}
    </div>
  );
}
