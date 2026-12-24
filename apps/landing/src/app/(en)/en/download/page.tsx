import { DownloadPage } from "@/components/DownloadPage";
import { en } from "@/content/en";
import { pageMeta } from "@/lib/seo";

export const metadata = pageMeta({ lang: "en", ...en.dl.meta, fr: "/telecharger", en: "/en/download", og: "download" });

export default function Page() {
  return <DownloadPage d={en} />;
}
