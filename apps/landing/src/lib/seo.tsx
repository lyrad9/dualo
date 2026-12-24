import type { Metadata } from "next";
import { featureHref, type PageId } from "@/content/features";
import { PAGES } from "@/content/pages";

export const SITE = "https://dualo.lyrad.dev";
type Lang = "fr" | "en";

/** Toutes les métadonnées d'une page : canonique, langues, Open Graph et carte X. `og` = image dans public/og, sans la langue. */
export function pageMeta({ lang, title, description, fr, en, og }: { lang: Lang; title: string; description: string; fr: string; en: string; og: string }): Metadata {
  const url = lang === "fr" ? fr : en;
  const images = [{ url: `/og/${og}-${lang}.jpg`, width: 1200, height: 630, alt: title }];
  return {
    title,
    description,
    alternates: { canonical: url, languages: { fr, en, "x-default": en }, types: { "text/markdown": `${url === "/" ? "/index" : url}.md` } },
    openGraph: { title, description, url, siteName: "Dualo", type: "website", locale: lang === "fr" ? "fr_FR" : "en_US", alternateLocale: lang === "fr" ? "en_US" : "fr_FR", images },
    twitter: { card: "summary_large_image", title, description, images },
  };
}

export const featureMeta = (lang: Lang, id: PageId) => {
  const { title, description } = PAGES[lang][id];
  return pageMeta({ lang, title, description, fr: featureHref("fr", id), en: featureHref("en", id), og: id });
};

/** Ce que les gens cherchent, avec les mots de la page d'accueil. */
const KEYWORDS = {
  fr: ["contrôler son PC depuis son téléphone", "transférer des fichiers sans câble", "téléphone comme webcam", "télécommande pour PC", "écran du téléphone sur le PC"],
  en: ["control your PC from your phone", "transfer files without a cable", "phone as a webcam", "PC remote control", "phone screen mirroring"],
};

/** Données structurées lues par les moteurs de recherche. */
export function JsonLd({ data }: { data: object[] }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify({ "@context": "https://schema.org", "@graph": data }).replace(/</g, "\\u003c") }} />;
}

export const faqLd = (items: { q: string; a: string }[]) => ({
  "@type": "FAQPage",
  mainEntity: items.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
});

export const crumbsLd = (list: [name: string, path: string][]) => ({
  "@type": "BreadcrumbList",
  itemListElement: list.map(([name, path], i) => ({ "@type": "ListItem", position: i + 1, name, item: SITE + path })),
});

export const homeLd = (lang: Lang, description: string) => [
  { "@type": "WebSite", "@id": `${SITE}/#site`, name: "Dualo", url: `${SITE}/`, inLanguage: ["fr", "en"] },
  { "@type": "Organization", "@id": `${SITE}/#org`, name: "Dualo", url: `${SITE}/`, logo: `${SITE}/icon-512.png`, sameAs: ["https://github.com/lyrad9/dualo"], knowsAbout: KEYWORDS[lang],
    contactPoint: { "@type": "ContactPoint", contactType: "customer support", url: "https://github.com/lyrad9/dualo/issues", availableLanguage: ["fr", "en"] } },
  {
    "@type": "SoftwareApplication", name: "Dualo", description, keywords: KEYWORDS[lang].join(", "), inLanguage: lang, url: SITE + (lang === "fr" ? "/" : "/en"), image: `${SITE}/og/home-${lang}.jpg`,
    applicationCategory: "UtilitiesApplication", operatingSystem: "Windows 10, Windows 11", downloadUrl: SITE + (lang === "fr" ? "/telecharger" : "/en/download"),
    license: "https://www.gnu.org/licenses/gpl-3.0.html", publisher: { "@id": `${SITE}/#org` },
  },
];
