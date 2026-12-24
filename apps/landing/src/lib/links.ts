// Adresses publiques de Dualo. Le dépôt GitHub (code GPL-3.0 et versions) : lyrad9/dualo.
export const GITHUB_URL = "https://github.com/lyrad9/dualo";
export const WINDOWS_URL = `${GITHUB_URL}/releases/latest`;
// Pas encore en ligne : null affiche « Bientôt » à la place du bouton. Y mettre l'adresse le jour de la sortie.
export const MAC_URL: string | null = null;
export const LINUX_URL: string | null = null;
export const PLAY_URL: string | null = null; // https://play.google.com/store/apps/details?id=dev.lyrad.dualo
// La version web : /web en français, /en/web en anglais.
export const webUrl = (lang: "fr" | "en") => (lang === "fr" ? "/web" : "/en/web");
