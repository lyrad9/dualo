"use client";

import { useEffect, useState } from "react";
import { Roll } from "./Download";
import type { Dict } from "@/content/types";
import { Logo } from "./Logo";
import { GITHUB_URL } from "@/lib/links";

export function Nav({ d }: { d: Dict }) {
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 8);
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);
  const home = d.lang === "fr" ? "/" : "/en";
  const dl = d.download.href;
  const links = [
    { href: `${home}#features`, label: d.nav.features },
    { href: `${home}#iphone`, label: d.nav.iphone },
    { href: `${home}#faq`, label: d.nav.faq },
  ];

  return (
    <header className="fixed inset-x-0 top-0 z-50 px-4 pt-3">
      {/* Flou progressif sur toute la largeur : ce qui passe sous la barre est flouté. */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[92px] backdrop-blur-xl [mask-image:linear-gradient(180deg,#000_55%,transparent)] bg-[linear-gradient(180deg,rgb(246_247_251/0.7),rgb(246_247_251/0))]" />
      {/* Trois colonnes : logo à gauche, liens au centre exact, langue et bouton à droite. */}
      <nav
        className={`glass mx-auto flex h-14 max-w-[1100px] items-center justify-between sm:grid sm:grid-cols-[1fr_auto_1fr] rounded-[18px] pl-4 pr-2 transition-shadow duration-300 ${
          scrolled ? "shadow-[0_0_0_1px_rgb(11_16_32/0.06),0_8px_24px_-8px_rgb(11_16_32/0.12)]" : "shadow-[0_0_0_1px_rgb(11_16_32/0.05)]"
        }`}
      >
        <a href={home} aria-label="Dualo" className="justify-self-start">
          <Logo />
        </a>

        <div className="hidden items-center gap-0.5 rounded-[13px] bg-ink/[0.04] p-1 ring-1 ring-ink/[0.05] sm:flex">
          {links.map((l) => (
            <a
              key={l.href}
              href={l.href}
              className="rounded-[10px] px-4 py-1.5 text-[14px] font-medium text-ink/65 transition-[color,background-color,box-shadow] duration-200 hover:bg-white hover:text-ink hover:shadow-[0_1px_2px_rgb(11_16_32/0.08),0_0_0_1px_rgb(11_16_32/0.04)]"
            >
              <Roll>{l.label}</Roll>
            </a>
          ))}
        </div>

        <div className="flex items-center gap-1.5 justify-self-end">
          <a
            href={d.nav.otherHref}
            hrefLang={d.lang === "fr" ? "en" : "fr"}
            aria-label={d.nav.otherLabel}
            className="hidden h-9 items-center rounded-[10px] px-2.5 text-[13px] font-semibold text-ink/60 transition-colors hover:bg-ink/[0.05] hover:text-ink sm:flex"
          >
            {d.nav.other}
          </a>
          <a href={GITHUB_URL} rel="noopener" aria-label={d.nav.githubLabel} className="btn-github group hidden h-10 items-center gap-2 rounded-[12px] pl-3 pr-3.5 text-[14px] font-semibold text-white sm:inline-flex">
            <span aria-hidden="true" className="size-[18px] bg-current [mask:url(/logos/github.svg)_center/contain_no-repeat]" />
            {d.nav.github}
            <svg viewBox="0 0 12 12" className="size-2.5 opacity-60 transition-transform duration-200 group-hover:-translate-y-px group-hover:translate-x-px" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><path d="M3.5 8.5 8.5 3.5M4.5 3.5h4v4" /></svg>
          </a>
          <a href={dl} className="btn-primary inline-flex h-10 items-center rounded-[12px] px-4 text-[14px] font-semibold sm:px-[17px]">
            <Roll>{d.nav.download}</Roll>
          </a>
          <button
            type="button"
            aria-expanded={open}
            aria-controls="mobile-menu"
            aria-label={open ? (d.lang === "fr" ? "Fermer le menu" : "Close menu") : d.lang === "fr" ? "Ouvrir le menu" : "Open menu"}
            onClick={() => setOpen((v) => !v)}
            className="relative flex size-10 items-center justify-center rounded-[12px] text-ink transition-colors hover:bg-ink/[0.05] sm:hidden"
          >
            <span className={`absolute h-[2px] w-[18px] rounded-full bg-current transition-transform duration-300 [transition-timing-function:var(--ease-out-soft)] ${open ? "rotate-45" : "-translate-y-[4px]"}`} />
            <span className={`absolute h-[2px] w-[18px] rounded-full bg-current transition-transform duration-300 [transition-timing-function:var(--ease-out-soft)] ${open ? "-rotate-45" : "translate-y-[4px]"}`} />
          </button>
        </div>
      </nav>

      {/* Menu mobile : les liens de la barre, la langue et GitHub. */}
      <div
        id="mobile-menu"
        inert={!open}
        className={`mx-auto mt-2 max-w-[1100px] origin-top bg-white/95 backdrop-blur-xl overflow-hidden rounded-[18px] shadow-[0_0_0_1px_rgb(11_16_32/0.06),0_18px_40px_-16px_rgb(11_16_32/0.25)] transition-[opacity,transform] duration-300 [transition-timing-function:var(--ease-out-soft)] sm:hidden ${
          open ? "translate-y-0 scale-100 opacity-100" : "pointer-events-none -translate-y-2 scale-[0.98] opacity-0"
        }`}
      >
        <ul className="p-2">
          {links.map((l) => (
            <li key={l.href}>
              <a href={l.href} onClick={() => setOpen(false)} className="flex h-12 items-center rounded-[12px] px-3 text-[16px] font-semibold text-ink active:bg-ink/[0.05]">
                {l.label}
              </a>
            </li>
          ))}
        </ul>
        <div className="flex items-center gap-2 border-t border-ink/[0.06] p-3">
          <a href={GITHUB_URL} rel="noopener" className="btn-github inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-[12px] text-[15px] font-semibold text-white">
            <span aria-hidden="true" className="size-[18px] bg-current [mask:url(/logos/github.svg)_center/contain_no-repeat]" />
            {d.nav.github}
          </a>
          <a href={d.nav.otherHref} hrefLang={d.lang === "fr" ? "en" : "fr"} aria-label={d.nav.otherLabel} className="flex h-11 items-center rounded-[12px] px-4 text-[15px] font-semibold text-ink ring-1 ring-ink/10">
            {d.nav.other}
          </a>
        </div>
      </div>
    </header>
  );
}
