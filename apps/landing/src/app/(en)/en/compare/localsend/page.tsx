import { ComparePage } from "@/components/ComparePage";
import { compare, compareOne } from "@/content/compare";
import { en } from "@/content/en";
import { pageMeta } from "@/lib/seo";

export const metadata = pageMeta({ lang: "en", ...compareOne.en.localsend.meta, fr: "/comparer/localsend", en: "/en/compare/localsend", og: "localsend" });

export default function Page() {
  return <ComparePage d={en} t={compare.en} only="localsend" />;
}
