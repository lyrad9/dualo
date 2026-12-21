import type { Metadata } from "next";
import { DownloadPage } from "@/components/DownloadPage";
import { fr } from "@/content/fr";

export const metadata: Metadata = {
  title: fr.dl.meta.title,
  description: fr.dl.meta.description,
  alternates: { canonical: "/telecharger", languages: { fr: "/telecharger", en: "/en/download" } },
};

export default function Page() {
  return <DownloadPage d={fr} />;
}
