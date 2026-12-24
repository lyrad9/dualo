import { FeaturePage } from "@/components/FeaturePage";
import { featureMeta } from "@/lib/seo";
import { en } from "@/content/en";

export const metadata = featureMeta("en", "pilot");

export default function Page() {
  return <FeaturePage d={en} id="pilot" />;
}
