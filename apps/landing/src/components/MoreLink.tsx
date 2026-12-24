import { featureHref, FEATURES, type PageId } from "@/content/features";
import { WORDS } from "@/content/pages";
import type { Dict } from "@/content/types";

/** « En savoir plus » : de l'accueil vers la page d'une fonction. */
export function MoreLink({ d, id }: { d: Dict; id: PageId }) {
  const name = FEATURES[d.lang].find((f) => f.id === id)!.name;
  return (
    <a href={featureHref(d.lang, id)} className="group mt-5 inline-flex items-center gap-1.5 text-[16px] font-semibold text-brand">
      <span>{WORDS[d.lang].more}<span className="sr-only"> : {name}</span></span>
      <svg viewBox="0 0 12 12" className="size-3 transition-transform duration-200 group-hover:translate-x-0.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m4.5 2.5 3.5 3.5-3.5 3.5" /></svg>
    </a>
  );
}
