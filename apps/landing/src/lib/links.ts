// Adresses publiques de Dualo. Le dépôt GitHub (code GPL-3.0 et versions) : lyrad9/dualo.
export const GITHUB_URL = "https://github.com/lyrad9/dualo";
// Chaque adresse télécharge le fichier de la dernière version (src/app/api/telecharger).
const file = (name: string) => `/api/telecharger/${name}`;
export const WINDOWS_URL = file("windows");
// null affiche « Bientôt » à la place du bouton. Y mettre l'adresse le jour de la sortie.
export const MAC_URL: string | null = file("mac-apple");
export const LINUX_URL: string | null = file("linux-deb");
// Les autres fichiers d'un même système, en petit sous le bouton.
export const OTHER_FILES: Record<string, { name: string; href: string }[]> = {
  macos: [{ name: "Mac Intel", href: file("mac-intel") }],
  linux: [{ name: "Fedora (.rpm)", href: file("linux-rpm") }, { name: "AppImage", href: file("linux-appimage") }],
};
export const PLAY_URL: string | null = null; // https://play.google.com/store/apps/details?id=dev.lyrad.dualo
// La version web : /web en français, /en/web en anglais.
export const webUrl = (lang: "fr" | "en") => (lang === "fr" ? "/web" : "/en/web");
