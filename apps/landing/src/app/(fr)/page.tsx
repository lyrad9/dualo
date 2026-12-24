import { Landing } from "@/components/Landing";
import { fr } from "@/content/fr";
import { homeLd, JsonLd } from "@/lib/seo";

export default function Page() {
  return (
    <>
      <JsonLd data={homeLd("fr", fr.meta.description)} />
      <Landing d={fr} />
    </>
  );
}
