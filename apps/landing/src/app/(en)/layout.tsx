import type { Metadata, Viewport } from "next";
import "../globals.css";
import { en } from "@/content/en";

export const metadata: Metadata = {
  metadataBase: new URL("https://dualo.lyrad.dev"),
  title: en.meta.title,
  description: en.meta.description,
  alternates: { canonical: "/en", languages: { fr: "/", en: "/en" } },
  openGraph: { title: en.meta.title, description: en.meta.description, locale: "en_US", type: "website" },
};

export const viewport: Viewport = { themeColor: "#f6f7fb" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
