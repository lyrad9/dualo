import { FeaturePage } from "@/components/FeaturePage";
import { featureMeta } from "@/lib/seo";
import { en } from "@/content/en";

export const metadata = featureMeta("en", "remote");

export default function Page() {
  return <FeaturePage d={en} id="remote" />;
}
