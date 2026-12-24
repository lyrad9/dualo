import { GLYPH_NAMES, IconArt, TONES, type Tone } from "@/components/IconArt";

const FILES = new Map<string, { name: string; tone: Tone }>(GLYPH_NAMES.flatMap((name) => (Object.keys(TONES) as Tone[]).map((tone) => [`${name}-${tone}.svg`, { name, tone }] as const)));

export const generateStaticParams = () => [...FILES.keys()].map((file) => ({ file }));

export async function GET(_req: Request, { params }: { params: Promise<{ file: string }> }) {
  const icon = FILES.get((await params).file);
  if (!icon) return new Response(null, { status: 404 });
  const { renderToStaticMarkup } = await import("react-dom/server");
  return new Response(renderToStaticMarkup(<IconArt {...icon} />), {
    headers: { "content-type": "image/svg+xml", "cache-control": "public, max-age=86400, stale-while-revalidate=2592000" },
  });
}
