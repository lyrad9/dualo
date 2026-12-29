import type { Dict } from "@/content/types";
import { Duo, Screen } from "./devices";

/** Hero : l'app Dualo telle quelle, sur le PC et sur le téléphone. Aucune animation. */
export function HeroShowcase({ d }: { d: Dict }) {
  return (
    <div className="mx-auto max-w-[940px] pb-14 sm:pb-20">
      <Duo
        laptop={<Screen src="/screens/mac-photos.webp" alt={d.shots.mac} />}
        phone={<Screen src="/screens/iphone-home.webp" alt={d.shots.home} pos="top" />}
      />
    </div>
  );
}
