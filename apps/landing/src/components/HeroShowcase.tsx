import type { Dict } from "@/content/types";
import { Laptop, Phone, Screen } from "./devices";

/** Hero : l'app Dualo telle quelle, sur le PC et sur le téléphone. Aucune animation. */
export function HeroShowcase({ d }: { d: Dict }) {
  return (
    <div className="relative mx-auto max-w-[1100px] pb-[7%]" style={{ containerType: "inline-size" }}>
      <Laptop native className="ml-[2%] w-[86%] sm:ml-[3%] sm:w-[82%]">
        <Screen src="/screens/mac-photos.webp" alt={d.shots.mac} />
      </Laptop>
      <Phone className="absolute bottom-[3%] right-[1%] w-[24%] sm:right-[3%] sm:w-[19%]">
        <Screen src="/screens/iphone-home.webp" alt={d.shots.home} pos="top" />
      </Phone>
    </div>
  );
}
