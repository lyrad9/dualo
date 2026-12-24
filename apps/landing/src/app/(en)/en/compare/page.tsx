import { ComparePage } from "@/components/ComparePage";
import { compare } from "@/content/compare";
import { en } from "@/content/en";
import { pageMeta } from "@/lib/seo";

export const metadata = pageMeta({ lang: "en", ...compare.en.meta, fr: "/comparer", en: "/en/compare", og: "compare" });

export default function Page() {
  return <ComparePage d={en} t={compare.en} />;
}
