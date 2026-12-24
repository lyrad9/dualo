import { ComparePage } from "@/components/ComparePage";
import { compare, compareOne } from "@/content/compare";
import { fr } from "@/content/fr";
import { pageMeta } from "@/lib/seo";

export const metadata = pageMeta({ lang: "fr", ...compareOne.fr.localsend.meta, fr: "/comparer/localsend", en: "/en/compare/localsend", og: "localsend" });

export default function Page() {
  return <ComparePage d={fr} t={compare.fr} only="localsend" />;
}
