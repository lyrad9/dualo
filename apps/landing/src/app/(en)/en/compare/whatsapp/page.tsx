import { ComparePage } from "@/components/ComparePage";
import { compare, compareOne } from "@/content/compare";
import { en } from "@/content/en";
import { pageMeta } from "@/lib/seo";

export const metadata = pageMeta({ lang: "en", ...compareOne.en.whatsapp.meta, fr: "/comparer/whatsapp", en: "/en/compare/whatsapp", og: "whatsapp" });

export default function Page() {
  return <ComparePage d={en} t={compare.en} only="whatsapp" />;
}
