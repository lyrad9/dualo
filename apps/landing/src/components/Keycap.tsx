import type { ReactNode } from "react";

/**
 * Touche de clavier en relief : dessus plat, tranche épaisse visible en bas, ombre portée.
 * « dark » donne une touche noire, pour la touche qu'on met en avant.
 */
export function Keycap({ children, dark = false, className = "" }: { children: ReactNode; dark?: boolean; className?: string }) {
  return (
    <kbd
      className={`inline-flex h-[30px] min-w-[30px] items-center justify-center rounded-[8px] px-2 align-middle font-sans text-[14px] font-bold leading-none ${
        dark
          ? "bg-[linear-gradient(180deg,#26232a,#141217)] text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.12),0_3px_0_#000,0_6px_10px_-3px_rgb(0_0_0/0.55)]"
          : "bg-[linear-gradient(180deg,#ffffff,#f3f4f7)] text-ink shadow-[inset_0_1px_0_#fff,0_0_0_1px_rgb(11_16_32/0.06),0_3px_0_#c6cad3,0_6px_10px_-3px_rgb(11_16_32/0.4)]"
      } ${className}`}
    >
      {children}
    </kbd>
  );
}

/* Touches dessinées plutôt qu'écrites : la touche Windows est son logo. */
const KEYS: Record<string, ReactNode> = {
  win: (
    <svg viewBox="0 0 16 16" className="size-[13px]" fill="currentColor" aria-label="Windows">
      <path d="M0 2.2 6.5 1.3v6.2H0zM7.3 1.2 16 0v7.5H7.3zM0 8.3h6.5v6.3L0 13.7zM7.3 8.3H16V16l-8.7-1.2z" />
    </svg>
  ),
};

/** Texte où « [Ctrl] » devient une touche dessinée, et « [*⊞] » une touche noire. */
export function WithKeys({ text }: { text: string }) {
  return (
    <>
      {text.split(/(\[[^\]]+\])/).map((part, i) => {
        if (!(part.startsWith("[") && part.endsWith("]"))) return part;
        const label = part.slice(1, -1);
        const dark = label.startsWith("*");
        return (
          <Keycap key={i} dark={dark} className="mx-[3px] -translate-y-[2px]">
            {KEYS[dark ? label.slice(1) : label] ?? (dark ? label.slice(1) : label)}
          </Keycap>
        );
      })}
    </>
  );
}
