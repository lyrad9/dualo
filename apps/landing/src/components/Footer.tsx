import type { Dict } from "@/content/types";
import { GITHUB_URL } from "@/lib/links";
import { LogoMark } from "./Logo";

/** Pied de page : appel final, liens, grand logotype en filigrane. */
export function Footer({ d }: { d: Dict }) {
  const f = d.footer;
  const year = 2026;
  const fr = d.lang === "fr";
  return (
    <footer className="relative isolate overflow-hidden bg-ink px-4 pt-20 text-white sm:pt-28">
      {/* lueurs aux couleurs de Dualo */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(45%_60%_at_15%_0%,rgb(46_91_255/0.35),transparent_70%),radial-gradient(40%_50%_at_95%_100%,rgb(20_217_196/0.22),transparent_70%)]" />
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-px bg-[linear-gradient(90deg,transparent,rgb(255_255_255/0.25),transparent)]" />

      <div className="mx-auto max-w-[1100px]">
        <div className="grid gap-14 lg:grid-cols-[1.2fr_2fr] lg:gap-20">
          <div>
            <a href={fr ? "/" : "/en"} className="inline-flex items-center gap-2.5" aria-label="Dualo">
              <span className="flex size-10 items-center justify-center rounded-[12px] bg-white shadow-[0_8px_24px_-8px_rgb(46_91_255/0.6)]">
                <LogoMark className="size-6" />
              </span>
              <span className="text-[22px] font-semibold tracking-[-0.02em]">dualo</span>
            </a>
            <p className="mt-5 max-w-[320px] text-[16px] leading-relaxed text-white/60">{f.tagline}</p>
            <p className="mt-6 text-[15px] text-white/60">
              Made by{" "}
              <a href="https://www.lyrad.dev" rel="noopener" className="bg-[linear-gradient(90deg,var(--color-aqua),var(--color-brand))] bg-[length:100%_2px] bg-left-bottom bg-no-repeat pb-1 font-semibold text-white transition-opacity hover:opacity-80">
                Daryl Ngako
              </a>
            </p>
          </div>

          <nav className="grid grid-cols-2 gap-10 sm:grid-cols-3" aria-label={fr ? "Pied de page" : "Footer"}>
            {f.cols.map((c) => (
              <div key={c.title}>
                <p className="text-[14px] font-semibold text-white">{c.title}</p>
                <ul className="mt-5 space-y-3.5">
                  {c.links.map((l) => (
                    <li key={l.label}>
                      <a
                        href={l.href}
                        {...(l.href.startsWith("http") ? { rel: "noopener" } : {})}
                        className="group inline-flex items-center gap-2 text-[15px] text-white/75 transition-colors hover:text-white"
                      >
                        <span className="bg-[linear-gradient(currentColor,currentColor)] bg-[length:0%_1px] bg-left-bottom bg-no-repeat pb-0.5 transition-[background-size] duration-300 group-hover:bg-[length:100%_1px]">{l.label}</span>
                        {l.soon && <span className="rounded-full bg-white/10 px-2 py-0.5 text-[11px] font-semibold text-aqua">{fr ? "Bientôt" : "Soon"}</span>}
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </nav>
        </div>

        {/* barre du bas */}
        <div className="mt-20 flex flex-col gap-5 border-t border-white/10 py-7 text-[13px] text-white/45 sm:flex-row sm:items-center sm:justify-between">
          <p>
            © {year} Dualo. {f.rights}
          </p>
          <div className="flex items-center gap-2">
            <span className="mr-1">{f.lang}</span>
            {[
              { k: "FR", href: "/", on: fr },
              { k: "EN", href: "/en", on: !fr },
            ].map((l) => (
              <a
                key={l.k}
                href={l.href}
                hrefLang={l.k.toLowerCase()}
                aria-current={l.on ? "page" : undefined}
                className={`rounded-[8px] px-2.5 py-1 font-semibold transition-colors ${l.on ? "bg-white/12 text-white" : "hover:text-white"}`}
              >
                {l.k}
              </a>
            ))}
            <a href={GITHUB_URL} rel="noopener" aria-label="GitHub" className="ml-3 flex size-8 items-center justify-center rounded-[9px] text-white/60 ring-1 ring-white/15 transition-colors hover:text-white hover:ring-white/30">
              <span aria-hidden="true" className="size-4 bg-current [mask:url(/logos/github.svg)_center/contain_no-repeat]" />
            </a>
          </div>
        </div>
      </div>

      {/* grand logotype en filigrane, coupé par le bas de la page */}
      <p aria-hidden="true" className="pointer-events-none mx-auto -mb-[3.2vw] max-w-[1400px] select-none text-center text-[clamp(7rem,27vw,24rem)] font-bold leading-[0.8] tracking-[-0.06em] text-white/[0.06]">
        dualo
      </p>
    </footer>
  );
}
