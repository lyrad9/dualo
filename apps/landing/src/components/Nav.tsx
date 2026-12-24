"use client";

import { useEffect, useState } from "react";
import { FEATURES, featureHref } from "@/content/features";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { NavigationMenu, NavigationMenuContent, NavigationMenuItem, NavigationMenuLink, NavigationMenuList, NavigationMenuTrigger, navigationMenuTriggerStyle } from "@/components/ui/navigation-menu";
import { Icon3D } from "./Icon3D";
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
    { href: `${home}#comment`, label: d.nav.how },
    { href: d.lang === "fr" ? "/comparer" : "/en/compare", label: d.nav.compare },
  ];
  const features = FEATURES[d.lang];

  return (
    <header className="fixed inset-x-0 top-0 z-50 px-4 pt-3">
      {/* Flou progressif sur toute la largeur : ce qui passe sous la barre est flouté. */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[92px] backdrop-blur-xl [mask-image:linear-gradient(180deg,#000_55%,transparent)] bg-[linear-gradient(180deg,rgb(246_247_251/0.7),rgb(246_247_251/0))]" />
      {/* Trois colonnes : logo à gauche, liens au centre exact, langue et bouton à droite. */}
      <div
        className={`glass mx-auto flex h-14 max-w-[1100px] items-center justify-between lg:grid lg:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] rounded-[18px] px-2 transition-shadow duration-300 ${
          scrolled ? "shadow-[0_0_0_1px_rgb(11_16_32/0.06),0_8px_24px_-8px_rgb(11_16_32/0.12)]" : "shadow-[0_0_0_1px_rgb(11_16_32/0.05)]"
        }`}
      >
        <a href={home} aria-label="Dualo" className="ml-2 justify-self-start">
          <Logo />
        </a>

        <NavigationMenu viewport={false} delayDuration={60} aria-label={d.nav.menu} className="hidden rounded-[13px] bg-ink/[0.04] p-1 ring-1 ring-ink/[0.05] lg:flex">
          <NavigationMenuList className="gap-0.5">
            <NavigationMenuItem className="static">
              <NavigationMenuTrigger
                onClick={(e) => {
                  // La souris l'a déjà ouvert en passant dessus : le clic ne le referme pas.
                  const mouse = (e.nativeEvent as PointerEvent).pointerType === "mouse";
                  if (mouse && e.currentTarget.dataset.state === "open") e.preventDefault();
                }}
              >
                {d.nav.features}
              </NavigationMenuTrigger>
              <NavigationMenuContent forceMount>
                <ul className="grid w-[720px] grid-cols-2 gap-1 rounded-[22px] bg-popover p-3 shadow-[0_0_0_1px_rgb(11_16_32/0.06),0_30px_60px_-24px_rgb(11_16_32/0.35)]">
                  {features.map((f) => (
                    <li key={f.id}>
                      <NavigationMenuLink href={featureHref(d.lang, f.id)}>
                        <Icon3D name={f.icon} size={42} />
                        <span>
                          <span className="block text-[15px] font-semibold tracking-[-0.01em] text-ink">{f.name}</span>
                          <span className="mt-0.5 block text-[13.5px] leading-snug text-muted">{f.line}</span>
                        </span>
                      </NavigationMenuLink>
                    </li>
                  ))}
                </ul>
              </NavigationMenuContent>
            </NavigationMenuItem>
            {links.map((l) => (
              <NavigationMenuItem key={l.href}>
                <NavigationMenuLink href={l.href} className={navigationMenuTriggerStyle()}>
                  <Roll>{l.label}</Roll>
                </NavigationMenuLink>
              </NavigationMenuItem>
            ))}
          </NavigationMenuList>
        </NavigationMenu>

        <div className="flex items-center gap-1.5 justify-self-end">
          <a
            href={d.nav.otherHref}
            hrefLang={d.lang === "fr" ? "en" : "fr"}
            aria-label={d.nav.otherLabel}
            className="hidden h-9 items-center rounded-[10px] px-2.5 text-[13px] font-semibold text-ink/60 transition-colors hover:bg-ink/[0.05] hover:text-ink lg:flex"
          >
            {d.nav.other}
          </a>
          <a href={GITHUB_URL} rel="noopener" aria-label={d.nav.githubLabel} className="btn-github group hidden h-10 items-center gap-2 rounded-[12px] pl-3 pr-3.5 text-[14px] font-semibold text-white lg:inline-flex">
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
            className="relative flex size-10 items-center justify-center rounded-[12px] text-ink transition-colors hover:bg-ink/[0.05] lg:hidden"
          >
            <span className={`absolute h-[2px] w-[18px] rounded-full bg-current transition-transform duration-300 [transition-timing-function:var(--ease-out-soft)] ${open ? "rotate-45" : "-translate-y-[4px]"}`} />
            <span className={`absolute h-[2px] w-[18px] rounded-full bg-current transition-transform duration-300 [transition-timing-function:var(--ease-out-soft)] ${open ? "-rotate-45" : "translate-y-[4px]"}`} />
          </button>
        </div>
      </div>

      {/* Menu mobile : les liens de la barre, la langue et GitHub. */}
      <div
        id="mobile-menu"
        inert={!open}
        className={`absolute inset-x-4 mt-2 max-h-[calc(100dvh-92px)] overflow-y-auto overscroll-contain origin-top bg-white/95 backdrop-blur-xl rounded-[18px] shadow-[0_0_0_1px_rgb(11_16_32/0.06),0_18px_40px_-16px_rgb(11_16_32/0.25)] transition-[opacity,transform] duration-300 [transition-timing-function:var(--ease-out-soft)] lg:hidden ${
          open ? "translate-y-0 scale-100 opacity-100" : "pointer-events-none -translate-y-2 scale-[0.98] opacity-0"
        }`}
      >
        <Accordion type="single" collapsible className="px-2 pt-2">
          <AccordionItem value="features">
            <AccordionTrigger className="h-12 items-center rounded-[12px] px-3 py-0 text-[16px] font-semibold text-ink hover:no-underline active:bg-ink/[0.05]">{d.nav.features}</AccordionTrigger>
            <AccordionContent className="pb-1">
              <ul>
                {features.map((f) => (
                  <li key={f.id}>
                    <a href={featureHref(d.lang, f.id)} className="flex min-h-13 items-center gap-3.5 rounded-[12px] px-3 py-2 active:bg-ink/[0.05]">
                      <Icon3D name={f.icon} size={34} />
                      <span className="text-[15px] font-medium text-ink">{f.name}</span>
                    </a>
                  </li>
                ))}
              </ul>
            </AccordionContent>
          </AccordionItem>
        </Accordion>
        <ul className="px-2 pb-2">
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
