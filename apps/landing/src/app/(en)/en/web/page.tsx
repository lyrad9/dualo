import { WebApp } from "@/web/WebApp";
import { web } from "@/content/web";
import { pageMeta } from "@/lib/seo";

export const metadata = pageMeta({ lang: "en", ...web.en.meta, fr: "/web", en: "/en/web", og: "web" });

export default function Page() {
  return <WebApp t={web.en} relay={!!process.env.TURN_KEY_ID} />;
}
