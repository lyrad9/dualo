import { ComparePage } from "@/components/ComparePage";
import { compare } from "@/content/compare";
import { fr } from "@/content/fr";
import { pageMeta } from "@/lib/seo";

export const metadata = pageMeta({ lang: "fr", ...compare.fr.meta, fr: "/comparer", en: "/en/compare", og: "compare" });

export default function Page() {
  return <ComparePage d={fr} t={compare.fr} />;
}
