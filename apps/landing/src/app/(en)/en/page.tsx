import { Landing } from "@/components/Landing";
import { en } from "@/content/en";
import { homeLd, JsonLd } from "@/lib/seo";

export default function Page() {
  return (
    <>
      <JsonLd data={homeLd("en", en.meta.description)} />
      <Landing d={en} />
    </>
  );
}
