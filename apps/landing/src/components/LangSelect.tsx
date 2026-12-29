"use client";

import { CheckIcon, ChevronDownIcon, GlobeIcon } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";

type Lang = "fr" | "en";
const LANGS: { id: Lang; name: string; flag: string }[] = [
  { id: "fr", name: "Français", flag: "/flags/fr.svg" },
  { id: "en", name: "English", flag: "/flags/gb.svg" },
];

/** Retient le choix un an : il passe avant la langue devinée à l'arrivée (src/proxy.ts). */
const remember = (lang: Lang) => {
  document.cookie = `lang=${lang}; path=/; max-age=31536000; samesite=lax`;
};

/** Sélecteur de langue. `other` : la même page dans l'autre langue. */
export function LangSelect({ lang, other, dark = false, className = "" }: { lang: Lang; other: string; dark?: boolean; className?: string }) {
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger
        aria-label={lang === "fr" ? "Langue : français" : "Language: English"}
        className={`group h-10 items-center gap-2 rounded-[12px] px-3 text-[14px] font-semibold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-brand ${
          dark ? "bg-white/10 text-white hover:bg-white/15" : "bg-ink/[0.05] text-ink hover:bg-ink/[0.08]"
        } ${className || "inline-flex"}`}
      >
        <GlobeIcon className="size-[17px]" aria-hidden="true" />
        {lang.toUpperCase()}
        <ChevronDownIcon className="size-3.5 opacity-60 transition-transform duration-200 group-data-[state=open]:rotate-180" aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" sideOffset={8} collisionPadding={12} className="z-[60] w-[210px] rounded-[18px] border-0 p-1.5 shadow-[0_0_0_1px_rgb(11_16_32/0.06),0_24px_48px_-20px_rgb(11_16_32/0.4)]">
        {LANGS.map((l) => (
          <DropdownMenuItem key={l.id} asChild className="h-12 cursor-pointer gap-3 rounded-[13px] px-3 text-[15px] font-medium text-ink">
            <a
              href={l.id === lang ? undefined : other}
              hrefLang={l.id}
              lang={l.id}
              aria-current={l.id === lang ? "true" : undefined}
              onClick={() => remember(l.id)}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={l.flag} alt="" width={30} height={23} />
              <span className="flex-1">{l.name}</span>
              {l.id === lang && <CheckIcon className="size-[18px] text-brand" aria-hidden="true" />}
            </a>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
