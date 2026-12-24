import { WebApp } from "@/web/WebApp";
import { web } from "@/content/web";
import { pageMeta } from "@/lib/seo";

export const metadata = pageMeta({ lang: "fr", ...web.fr.meta, fr: "/web", en: "/en/web", og: "web" });

export default function Page() {
  return <WebApp t={web.fr} relay={!!process.env.TURN_KEY_ID} />;
}
