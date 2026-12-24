import type { Metadata, Viewport } from "next";
import "../globals.css";
import { en } from "@/content/en";
import { pageMeta, SITE } from "@/lib/seo";

export const metadata: Metadata = {
  metadataBase: new URL(SITE),
  applicationName: "Dualo",
  manifest: "/site.webmanifest",
  icons: { apple: "/apple-touch-icon.png" },
  ...pageMeta({ lang: "en", ...en.meta, fr: "/", en: "/en", og: "home" }),
};

export const viewport: Viewport = { themeColor: "#f6f7fb" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
