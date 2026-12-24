import { MARKDOWN_PATHS, markdownOf, notFoundMarkdown } from "@/lib/markdown";

/** Une page en Markdown. On n'y vient pas directement : voir src/proxy.ts et next.config.ts. */
export function generateStaticParams() {
  return MARKDOWN_PATHS.map((p) => ({ path: p.split("/").filter(Boolean) }));
}

export async function GET(_req: Request, { params }: { params: Promise<{ path?: string[] }> }) {
  const path = `/${((await params).path ?? []).join("/")}`;
  const body = markdownOf(path === "/index" ? "/" : path);
  return new Response(body ?? notFoundMarkdown, {
    status: body === null ? 404 : 200,
    headers: { "content-type": "text/markdown; charset=utf-8", vary: "Accept", "x-robots-tag": "noindex" },
  });
}
