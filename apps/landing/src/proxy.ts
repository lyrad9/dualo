import { NextResponse, type NextRequest } from "next/server";

/** La note donnée à un type dans un en-tête Accept : 0 s'il n'y est pas. */
function quality(accept: string, type: string): number {
  for (const part of accept.toLowerCase().split(",")) {
    const [name, ...params] = part.split(";").map((s) => s.trim());
    if (name !== type) continue;
    const q = params.find((p) => p.startsWith("q="));
    return q ? Number(q.slice(2)) || 0 : 1;
  }
  return 0;
}

/* Pays où le français est une langue courante. Belgique, Suisse et Canada compris : une autre langue s'y choisit au sélecteur. */
const FRENCH = new Set("FR BE CH LU MC CA GP MQ GF RE YT PM BL MF WF PF NC HT BJ BF BI CD CF CG CI CM DJ GA GN KM MG ML NE SN TD TG RW MA DZ TN MR VU SC".split(" "));
const BOT = /bot|crawl|spider|slurp|preview|facebookexternalhit|whatsapp|embed|lighthouse/i;

/** La langue d'un visiteur qui arrive sur l'accueil : son choix, sinon son navigateur, sinon son pays. null : on ne sait pas. */
function visitorLang(req: NextRequest): "fr" | "en" | null {
  const chosen = req.cookies.get("lang")?.value;
  if (chosen === "fr" || chosen === "en") return chosen;
  // Les moteurs de recherche doivent voir les deux versions : jamais renvoyés.
  const accept = req.headers.get("accept-language")?.trim().toLowerCase();
  if (!accept || accept === "*" || BOT.test(req.headers.get("user-agent") ?? "")) return null;
  if (accept.startsWith("fr")) return "fr";
  return FRENCH.has(req.headers.get("x-vercel-ip-country") ?? "") ? "fr" : "en";
}

/** Déjà sur le site : la page demandée est la bonne. */
const fromSite = (req: NextRequest) => {
  try {
    return new URL(req.headers.get("referer") ?? "").host === req.nextUrl.host;
  } catch {
    return false;
  }
};

/** Un agent IA qui préfère le Markdown reçoit le texte de la page. Les navigateurs ne le demandent jamais. */
export function proxy(req: NextRequest) {
  const accept = req.headers.get("accept") ?? "";
  const md = quality(accept, "text/markdown");
  if (!md || md < quality(accept, "text/html")) {
    if (req.nextUrl.pathname !== "/" || fromSite(req) || visitorLang(req) !== "en") return NextResponse.next();
    const en = req.nextUrl.clone();
    en.pathname = "/en";
    return NextResponse.redirect(en, { status: 307, headers: { "cache-control": "private, no-store" } });
  }
  const url = req.nextUrl.clone();
  url.pathname = `/md${url.pathname === "/" ? "" : url.pathname}`;
  return NextResponse.rewrite(url);
}

// Ne tourne que pour l'accueil (choix de la langue) et les demandes en Markdown.
export const config = {
  matcher: ["/", { source: "/((?!api/|_next/|md/|.*\\..*).*)", has: [{ type: "header", key: "accept", value: "(.*)text/markdown(.*)" }] }],
};
