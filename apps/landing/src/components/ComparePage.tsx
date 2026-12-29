import type { Dict } from "@/content/types";
import { compareOne, type Cell, type CompareText, type Mark } from "@/content/compare";
import { Crumbs } from "./Crumbs";
import { WORDS } from "@/content/pages";
import { crumbsLd, JsonLd } from "@/lib/seo";
import { Footer } from "./Footer";
import { LogoMark } from "./Logo";
import { Nav } from "./Nav";

/* Oui : pastille pleine. En partie : demi-pastille. Non : trait. La forme suffit, sans compter sur la couleur. */
function Sign({ mark, us, label }: { mark: Mark; us: boolean; label: string }) {
  const tone = us ? "#2e5bff" : "#5d6478";
  return (
    <svg viewBox="0 0 20 20" className="mt-px size-5 shrink-0" role="img" aria-label={label}>
      {mark === "yes" && (<><circle cx="10" cy="10" r="10" fill={tone} /><path d="m6 10.3 2.6 2.6L14.2 7.4" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></>)}
      {mark === "part" && (<><circle cx="10" cy="10" r="8.8" fill="none" stroke={tone} strokeWidth="2.4" /><path d="M10 1.2a8.8 8.8 0 0 0 0 17.6z" fill={tone} /></>)}
      {mark === "no" && <path d="M5 10h10" stroke="#9aa1b2" strokeWidth="2.4" strokeLinecap="round" />}
    </svg>
  );
}

function Td({ c, us = false, t, name }: { c: Cell; us?: boolean; t: CompareText; name: string }) {
  return (
    <td className={`align-top max-md:flex max-md:gap-3 max-md:px-5 max-md:py-2 md:px-5 md:py-4 ${us ? "max-md:bg-brand-50 md:bg-brand-50" : ""}`}>
      <span className="w-[82px] shrink-0 text-[14px] font-semibold md:hidden">{name}</span>
      <span className="flex gap-2.5 text-[14px] leading-snug">
        {c[0] && <Sign mark={c[0]} us={us} label={t.words[c[0]]} />}
        <span className={us ? "font-medium text-ink" : "text-muted"}>{c[1] || (c[0] ? t.words[c[0]] : "")}</span>
      </span>
    </td>
  );
}

const NAMES = { whatsapp: "WhatsApp", localsend: "LocalSend" };

/** Sans `only` : les trois apps. Avec : Dualo et ce concurrent seulement. */
export function ComparePage({ d, t, only }: { d: Dict; t: CompareText; only?: "whatsapp" | "localsend" }) {
  const base = d.lang === "fr" ? "/comparer" : "/en/compare";
  const other = (d.lang === "fr" ? "/en/compare" : "/comparer") + (only ? `/${only}` : "");
  const head = only ? compareOne[d.lang][only] : t;
  const w = WORDS[d.lang];
  const home = d.lang === "fr" ? "/" : "/en";
  const crumbs: [string, string][] = [[w.home, home], [d.nav.compare, base], ...(only ? [[NAMES[only], `${base}/${only}`] as [string, string]] : [])];
  const col = only ? "w-[36.5%]" : "";
  return (
    <>
      <JsonLd data={[crumbsLd(crumbs)]} />
      <Nav d={{ ...d, nav: { ...d.nav, otherHref: other } }} />
      <main className="relative overflow-hidden bg-canvas px-4 pb-28 pt-36 sm:pt-44">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-[900px] bg-[url(/bg/hero.webp)] bg-cover bg-bottom opacity-80 [mask-image:linear-gradient(#000_60%,transparent)]" />
        <div className="relative mx-auto max-w-[1100px]">
          {only && <div className="mb-8"><Crumbs list={crumbs} label={w.path} /></div>}
          <h1 className="t-h2 max-w-[820px] text-balance">{head.title}</h1>
          <p className="t-lead mt-5 max-w-[600px] text-muted">{head.lead}</p>
          <div className="mt-8 flex flex-wrap gap-3">
            <a href={t.web} className="btn-primary inline-flex h-14 items-center px-6 text-[16px] font-semibold">{t.webCta}</a>
            <a href={t.download} className="btn-secondary !text-brand inline-flex h-14 items-center px-6 text-[16px] font-semibold">{t.downloadCta}</a>
          </div>

          <div className="mt-14 overflow-hidden rounded-[24px] bg-white shadow-[0_0_0_1px_rgb(11_16_32/0.06),0_40px_80px_-50px_rgb(11_16_32/0.5)]">
            <table className="w-full table-fixed border-collapse text-left max-md:block" aria-label={t.tableLabel}>
              <thead className="max-md:hidden">
                <tr className="text-[17px]">
                  <td className="w-[27%]" />
                  <th scope="col" className={`${col} bg-brand-50 px-5 pb-3 pt-6 font-semibold text-brand`}><span className="flex items-center gap-2"><LogoMark className="size-5" />Dualo</span></th>
                  {only !== "localsend" && <th scope="col" className="px-5 pb-3 pt-6 font-semibold">WhatsApp</th>}
                  {only !== "whatsapp" && <th scope="col" className="px-5 pb-3 pt-6 font-semibold">LocalSend</th>}
                </tr>
              </thead>
              {t.groups.map((g) => (
                <tbody key={g.name} className="max-md:block">
                  <tr className="max-md:block">
                    <th scope="rowgroup" className="px-5 pb-3 pt-8 text-[19px] font-semibold tracking-[-0.01em] max-md:block">{g.name}</th>
                    <td className="bg-brand-50 max-md:hidden" /><td className="max-md:hidden" />{!only && <td className="max-md:hidden" />}
                  </tr>
                  {g.rows.map((r) => (
                    <tr key={r.k} className="border-t border-line max-md:block max-md:pb-3">
                      <th scope="row" className="px-5 py-4 align-top text-[15px] font-medium leading-snug max-md:block max-md:pb-2">{r.k}</th>
                      <Td c={r.d} us t={t} name="Dualo" />{only !== "localsend" && <Td c={r.w} t={t} name="WhatsApp" />}{only !== "whatsapp" && <Td c={r.l} t={t} name="LocalSend" />}
                    </tr>
                  ))}
                </tbody>
              ))}
            </table>
          </div>

          {t.versus.filter((v) => !only || v.id === only).map((v) => (
            <section key={v.id} id={v.id} className="mt-28 grid gap-10 lg:grid-cols-[1fr_1.15fr] lg:gap-16">
              <div>
                <h2 className="t-h2-left">{v.title}</h2>
                <p className="mt-5 text-[17px] leading-relaxed text-muted">{v.text}</p>
                {!only && <a href={`${base}/${v.id}`} className="mt-5 inline-flex text-[16px] font-semibold text-brand underline-offset-4 hover:underline">{w.more}<span className="sr-only"> : {v.title}</span></a>}
              </div>
              <div className="grid gap-9 sm:grid-cols-2">
                {[{ h: v.us, l: v.usList, us: true }, { h: v.them, l: v.themList, us: false }].map((c) => (
                  <div key={c.h}>
                    <h3 className={`border-b-[3px] pb-3 text-[18px] font-semibold ${c.us ? "border-brand text-brand" : "border-ink/15"}`}>{c.h}</h3>
                    <ul className="mt-4 space-y-3.5">
                      {c.l.map((x) => <li key={x} className="text-[16px] leading-snug">{x}</li>)}
                    </ul>
                  </div>
                ))}
              </div>
            </section>
          ))}

          <section className="mt-28 overflow-hidden rounded-[28px] bg-[url(/bg/pilot.webp)] bg-cover bg-center px-7 py-14 text-white sm:px-14 sm:py-20">
            <h2 className="t-h2 max-w-[640px]">{t.finalTitle}</h2>
            <p className="mt-4 max-w-[520px] text-[18px] leading-relaxed text-white/75">{t.finalLead}</p>
            <a href={t.web} className="btn-secondary !text-brand mt-8 inline-flex h-14 items-center px-6 text-[16px] font-semibold">{t.webCta}</a>
          </section>

          <p className="mt-12 max-w-[820px] text-[13px] leading-relaxed text-muted">
            {t.checked}{" "}
            {t.sources.filter(([label]) => !only || label.startsWith(NAMES[only])).map(([label, href], i) => (
              <span key={href}>{i > 0 && ", "}<a href={href} rel="noopener" className="underline underline-offset-2 hover:text-ink">{label}</a></span>
            ))}
            . {t.marks}
          </p>
        </div>
      </main>
      <Footer d={d} other={other} />
    </>
  );
}
