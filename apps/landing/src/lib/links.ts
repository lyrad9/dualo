// Adresses publiques de Dualo. Le dépôt GitHub (code GPL-3.0 et versions) : lyrad9/dualo.
export const GITHUB_URL = "https://github.com/lyrad9/dualo";
export const WINDOWS_URL = `${GITHUB_URL}/releases/latest`;
// macOS et Linux sont en bêta : la page de cette version explique quel fichier prendre.
export const BETA_URL = `${GITHUB_URL}/releases/tag/beta-0.2.0-2`;
// null affiche « Bientôt » à la place du bouton. Y mettre l'adresse le jour de la sortie.
export const MAC_URL: string | null = BETA_URL;
export const LINUX_URL: string | null = BETA_URL;
export const PLAY_URL: string | null = null; // https://play.google.com/store/apps/details?id=dev.lyrad.dualo
// La version web : /web en français, /en/web en anglais.
export const webUrl = (lang: "fr" | "en") => (lang === "fr" ? "/web" : "/en/web");
