import { FeaturePage } from "@/components/FeaturePage";
import { featureMeta } from "@/lib/seo";
import { fr } from "@/content/fr";

export const metadata = featureMeta("fr", "mirror");

export default function Page() {
  return <FeaturePage d={fr} id="mirror" />;
}
