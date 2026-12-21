import type { Metadata, Viewport } from "next";
import "../globals.css";
import { fr } from "@/content/fr";

export const metadata: Metadata = {
  metadataBase: new URL("https://dualo.lyrad.dev"),
  title: fr.meta.title,
  description: fr.meta.description,
  alternates: { canonical: "/", languages: { fr: "/", en: "/en" } },
  openGraph: { title: fr.meta.title, description: fr.meta.description, locale: "fr_FR", type: "website" },
};

export const viewport: Viewport = { themeColor: "#f6f7fb" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr">
      <body>{children}</body>
    </html>
  );
}
