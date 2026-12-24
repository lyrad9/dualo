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

/** Un agent IA qui préfère le Markdown reçoit le texte de la page. Les navigateurs ne le demandent jamais. */
export function proxy(req: NextRequest) {
  const accept = req.headers.get("accept") ?? "";
  const md = quality(accept, "text/markdown");
  if (!md || md < quality(accept, "text/html")) return NextResponse.next();
  const url = req.nextUrl.clone();
  url.pathname = `/md${url.pathname === "/" ? "" : url.pathname}`;
  return NextResponse.rewrite(url);
}

// Ne tourne que pour ces demandes : une visite normale ne passe pas par ici.
export const config = {
  matcher: [{ source: "/((?!api/|_next/|md/|.*\\..*).*)", has: [{ type: "header", key: "accept", value: "(.*)text/markdown(.*)" }] }],
};
