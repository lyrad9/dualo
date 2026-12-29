import { GITHUB_URL } from "@/lib/links";

/*
 * Un clic, un fichier : renvoie vers l'installateur de la dernière version publiée sur GitHub.
 * `secours` sert si GitHub ne répond pas à la question « quelle est la dernière version ? ».
 */
const BETA = `${GITHUB_URL}/releases/download/beta-0.2.0-2/Dualo_0.2.0-2-beta`;
const FILES: Record<string, { match: RegExp; beta?: boolean; secours: string }> = {
  windows: { match: /_x64-setup\.exe$/, secours: `${GITHUB_URL}/releases/download/v0.2.0/Dualo_0.2.0_x64-setup.exe` },
  "mac-apple": { match: /_mac-puce-apple\.dmg$/, beta: true, secours: `${BETA}_mac-puce-apple.dmg` },
  "mac-intel": { match: /_mac-intel\.dmg$/, beta: true, secours: `${BETA}_mac-intel.dmg` },
  "linux-deb": { match: /_linux\.deb$/, beta: true, secours: `${BETA}_linux.deb` },
  "linux-rpm": { match: /_linux\.rpm$/, beta: true, secours: `${BETA}_linux.rpm` },
  "linux-appimage": { match: /_linux\.AppImage$/, beta: true, secours: `${BETA}_linux.AppImage` },
};

type Release = { draft: boolean; prerelease: boolean; assets: { name: string; browser_download_url: string }[] };

/** L'adresse du fichier dans la version la plus récente qui le contient, ou null. */
async function latest({ match, beta }: { match: RegExp; beta?: boolean }): Promise<string | null> {
  try {
    const res = await fetch("https://api.github.com/repos/lyrad9/dualo/releases?per_page=30", {
      headers: { accept: "application/vnd.github+json", "user-agent": "dualo-site" },
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) return null;
    for (const r of (await res.json()) as Release[]) {
      if (r.draft || (r.prerelease && !beta)) continue;
      const file = r.assets.find((a) => match.test(a.name));
      if (file) return file.browser_download_url;
    }
  } catch {}
  return null;
}

export async function GET(_req: Request, { params }: { params: Promise<{ file: string }> }) {
  const { file } = await params;
  if (!Object.hasOwn(FILES, file)) return new Response(null, { status: 404 });
  const url = await latest(FILES[file]);
  // Gardée 10 minutes par l'hébergeur : GitHub limite le nombre de questions par heure.
  return new Response(null, { status: 302, headers: { location: url ?? FILES[file].secours, "cache-control": `public, max-age=0, s-maxage=${url ? 600 : 60}` } });
}
