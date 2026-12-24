import { DownloadPage } from "@/components/DownloadPage";
import { fr } from "@/content/fr";
import { pageMeta } from "@/lib/seo";

export const metadata = pageMeta({ lang: "fr", ...fr.dl.meta, fr: "/telecharger", en: "/en/download", og: "download" });

export default function Page() {
  return <DownloadPage d={fr} />;
}
