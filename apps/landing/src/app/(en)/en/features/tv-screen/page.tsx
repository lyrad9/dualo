import { FeaturePage } from "@/components/FeaturePage";
import { featureMeta } from "@/lib/seo";
import { en } from "@/content/en";

export const metadata = featureMeta("en", "screen");

export default function Page() {
  return <FeaturePage d={en} id="screen" />;
}
