import { FEATURES, featureHref, type PageId } from "@/content/features";
import { PAGES, WORDS } from "@/content/pages";
import type { Dict } from "@/content/types";
import { crumbsLd, faqLd, JsonLd } from "@/lib/seo";
import { MoreVisual } from "./bento";
import { Crumbs } from "./Crumbs";
import { DownloadButtons } from "./Download";
import { FeatureStage } from "./FeatureSection";
import { Footer } from "./Footer";
import { Icon3D } from "./Icon3D";
import { Nav } from "./Nav";

/** La page d'une fonction : titre, scène, trois étapes, trois questions, deux autres fonctions. */
export function FeaturePage({ d, id }: { d: Dict; id: PageId }) {
  const { lang } = d;
  const t = PAGES[lang][id];
  const w = WORDS[lang];
  const home = lang === "fr" ? "/" : "/en";
  const link = (x: PageId) => FEATURES[lang].find((f) => f.id === x)!;
  const scene = d.features.find((f) => f.id === id);
  const crumbs: [string, string][] = [[w.home, home], [link(id).name, featureHref(lang, id)]];
  return (
    <>
      <JsonLd data={[crumbsLd(crumbs), faqLd(t.faq)]} />
      <Nav d={{ ...d, nav: { ...d.nav, otherHref: featureHref(lang === "fr" ? "en" : "fr", id) } }} />
      <main className="relative overflow-hidden bg-canvas px-4 pb-28 pt-28 sm:pt-32">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-[900px] bg-[url(/bg/hero.webp)] bg-cover bg-bottom opacity-80 [mask-image:linear-gradient(#000_60%,transparent)]" />
        <div className="relative mx-auto max-w-[1100px]">
          <Crumbs list={crumbs} label={w.path} />

          <div className="mt-12 flex flex-col items-center text-center sm:mt-14">
            <h1 className="t-h2 max-w-[860px] text-balance">{t.h1}</h1>
            <p className="t-lead mt-5 max-w-[640px] text-pretty text-muted">{t.lead}</p>
            <div className="mt-9"><DownloadButtons d={d} note={false} /></div>
          </div>

          <div className="mt-14">
            {scene && id !== "remote" ? (
              <FeatureStage d={d} f={scene} />
            ) : id === "remote" ? (
              <div className="grid gap-4 md:grid-cols-3">
                {d.remoteCards.map((c, i) => (
                  <div key={c.title} className={`flex min-h-[340px] flex-col rounded-[24px] bg-cover bg-center p-7 ${i === 1 ? "bg-[url(/bg/pilot.webp)] text-white" : "bg-[url(/bg/files.webp)] ring-1 ring-black/5"}`}>
                    <p className="text-[20px] font-semibold tracking-[-0.02em]">{c.title}</p>
                    <p className={`mt-1.5 text-[15px] leading-relaxed ${i === 1 ? "text-white/70" : "text-ink/65"}`}>{c.text}</p>
                    <div className="mt-7 flex flex-1 flex-col justify-end"><MoreVisual shot={c.shot} d={d} dark={i === 1} /></div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="rounded-[28px] bg-[url(/bg/pilot.webp)] bg-cover bg-center px-5 pb-10 pt-16 text-white ring-1 ring-white/10 sm:pb-16 sm:pt-24">
                <MoreVisual shot="away" d={d} dark wide />
              </div>
            )}
          </div>

          <section className="mt-24">
            <h2 className="t-h2-left">{w.steps}</h2>
            <ol className="mt-8 grid gap-x-10 gap-y-6 md:grid-cols-3">
              {t.steps.map((s, i) => (
                <li key={s} className="flex gap-4 border-t-[3px] border-brand pt-5 text-[17px] leading-snug">
                  <span aria-hidden="true" className="font-[family-name:var(--font-display)] text-[22px] font-semibold leading-none text-brand">{i + 1}</span>
                  <span>{s}</span>
                </li>
              ))}
            </ol>
          </section>

          <section className="mt-24 grid gap-8 lg:grid-cols-[1fr_1.9fr] lg:gap-16">
            <h2 className="t-h2-left">{w.faq}</h2>
            <dl className="divide-y divide-line">
              {t.faq.map((f) => (
                <div key={f.q} className="py-6 first:pt-1">
                  <dt className="text-[18px] font-semibold tracking-[-0.01em]">{f.q}</dt>
                  <dd className="mt-2 max-w-[62ch] text-[16px] leading-relaxed text-muted">{f.a}</dd>
                </div>
              ))}
            </dl>
          </section>

          <section className="mt-24">
            <h2 className="t-h2-left">{w.next}</h2>
            <div className="mt-8 grid gap-4 md:grid-cols-2">
              {t.next.map((x) => (
                <a key={x} href={featureHref(lang, x)} className="flex items-center gap-5 rounded-[22px] bg-white p-6 ring-1 ring-line transition-shadow duration-200 hover:shadow-[0_24px_50px_-30px_rgb(11_16_32/0.4)]">
                  <Icon3D name={link(x).icon} size={54} />
                  <span>
                    <span className="block text-[19px] font-semibold tracking-[-0.015em]">{link(x).name}</span>
                    <span className="mt-1 block text-[15px] text-muted">{link(x).line}</span>
                  </span>
                </a>
              ))}
            </div>
          </section>
        </div>
      </main>
      <Footer d={d} other={featureHref(lang === "fr" ? "en" : "fr", id)} />
    </>
  );
}
