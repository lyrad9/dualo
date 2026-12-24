import type { Metadata, Viewport } from "next";
import "../globals.css";
import { fr } from "@/content/fr";
import { pageMeta, SITE } from "@/lib/seo";

export const metadata: Metadata = {
  metadataBase: new URL(SITE),
  verification: { google: "k669SbbVakLR2FE_bNUFrVugp3JEZtirSoQLw-PLTAE" }, // Search Console : à garder
  applicationName: "Dualo",
  manifest: "/site.webmanifest",
  icons: { apple: "/apple-touch-icon.png" },
  ...pageMeta({ lang: "fr", ...fr.meta, fr: "/", en: "/en", og: "home" }),
};

export const viewport: Viewport = { themeColor: "#f6f7fb" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr">
      <body>{children}</body>
    </html>
  );
}
