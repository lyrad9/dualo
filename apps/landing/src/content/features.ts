import type { FeatureId } from "./types";

/* Les fonctions qui ont leur page (un dossier par « slug » dans app/, pour que les fausses adresses répondent 404) : menu du haut, pied de page, adresses. Les textes des pages sont dans pages.ts. */
export type PageId = FeatureId | "away";
export type FeatureLink = { id: PageId; icon: string; slug: string; name: string; line: string };

export const FEATURES: Record<"fr" | "en", FeatureLink[]> = {
  fr: [
    { id: "pilot", icon: "cursor", slug: "controler-pc", name: "Pilotage", line: "L'écran, la souris et le clavier du PC" },
    { id: "files", icon: "files", slug: "fichiers", name: "Fichiers", line: "Tes dossiers et tes photos, sans câble" },
    { id: "remote", icon: "power", slug: "telecommande", name: "Commandes", line: "Musique, volume, veille, extinction" },
    { id: "webcam", icon: "camera", slug: "webcam", name: "Webcam", line: "La caméra du téléphone dans tes visios" },
    { id: "screen", icon: "tv", slug: "ecran-tv", name: "PC sur la TV", line: "Recopie de l'écran ou second écran" },
    { id: "mirror", icon: "phone", slug: "recopie-ecran", name: "Recopie du téléphone", line: "Android ou iPhone, en grand sur le PC" },
    { id: "away", icon: "globe", slug: "hors-domicile", name: "Hors de chez toi", line: "Ton PC, même loin de ton Wi-Fi" },
  ],
  en: [
    { id: "pilot", icon: "cursor", slug: "control-pc", name: "Remote control", line: "The PC's screen, mouse and keyboard" },
    { id: "files", icon: "files", slug: "files", name: "Files", line: "Your folders and photos, no cable" },
    { id: "remote", icon: "power", slug: "pc-remote", name: "Commands", line: "Music, volume, sleep, shut down" },
    { id: "webcam", icon: "camera", slug: "webcam", name: "Webcam", line: "The phone's camera in your calls" },
    { id: "screen", icon: "tv", slug: "tv-screen", name: "PC on the TV", line: "Mirror it or add a second screen" },
    { id: "mirror", icon: "phone", slug: "phone-mirroring", name: "Phone mirroring", line: "Android or iPhone, big on the PC" },
    { id: "away", icon: "globe", slug: "away-from-home", name: "Away from home", line: "Your PC, even far from your Wi-Fi" },
  ],
};

export const featureHref = (lang: "fr" | "en", id: PageId): string => {
  const f = FEATURES[lang].find((x) => x.id === id)!;
  return lang === "fr" ? `/fonctionnalites/${f.slug}` : `/en/features/${f.slug}`;
};
