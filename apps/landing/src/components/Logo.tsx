export function LogoMark({ className = "size-6" }: { className?: string }) {
  return (
    <svg viewBox="0 0 256 256" className={className} aria-hidden="true">
      <g transform="translate(-8.83 -8.83) scale(1.069)">
        <path fill="#14D9C4" d="M103 30 H39 C24.7 30 13 41.7 13 56 V200 C13 214.3 24.7 226 39 226 H103 L59 182 H59 V74 H59 Z" />
        <path fill="#2E5BFF" d="M141 30 H145 A98 98 0 0 1 145 226 H141 L97 182 H145 A52 54 0 0 0 145 74 H97 Z" />
      </g>
    </svg>
  );
}

/** Le D du logo d'une seule couleur (celle du texte), sans marge autour : pour l'écrire comme une lettre. */
export function LogoGlyph({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="13 30 230 196" className={className} fill="currentColor" aria-hidden="true">
      <path d="M103 30 H39 C24.7 30 13 41.7 13 56 V200 C13 214.3 24.7 226 39 226 H103 L59 182 H59 V74 H59 Z" />
      <path d="M141 30 H145 A98 98 0 0 1 145 226 H141 L97 182 H145 A52 54 0 0 0 145 74 H97 Z" />
    </svg>
  );
}

export function Logo() {
  return (
    <span className="flex items-center gap-2">
      <LogoMark className="size-6" />
      <span className="text-[17px] font-semibold tracking-[-0.01em]">dualo</span>
    </span>
  );
}
