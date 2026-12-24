import type { MetadataRoute } from "next";
import { FEATURES, featureHref } from "@/content/features";
import { SITE } from "@/lib/seo";

/* À changer quand le contenu des pages change vraiment. */
const UPDATED = "2026-12-24";

export default function sitemap(): MetadataRoute.Sitemap {
  const pages: [fr: string, en: string, priority: number][] = [
    ["/", "/en", 1],
    ["/telecharger", "/en/download", 0.9],
    ...FEATURES.fr.map((f): [string, string, number] => [featureHref("fr", f.id), featureHref("en", f.id), 0.8]),
    ["/comparer", "/en/compare", 0.7],
    ["/comparer/whatsapp", "/en/compare/whatsapp", 0.7],
    ["/comparer/localsend", "/en/compare/localsend", 0.7],
    ["/web", "/en/web", 0.6],
  ];
  return pages.flatMap(([fr, en, priority]) =>
    [fr, en].map((path) => ({
      url: SITE + path,
      lastModified: UPDATED,
      priority,
      alternates: { languages: { fr: SITE + fr, en: SITE + en, "x-default": SITE + en } },
    })),
  );
}
