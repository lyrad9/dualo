import type { Metadata } from "next";
import { DownloadPage } from "@/components/DownloadPage";
import { en } from "@/content/en";

export const metadata: Metadata = {
  title: en.dl.meta.title,
  description: en.dl.meta.description,
  alternates: { canonical: "/en/download", languages: { fr: "/telecharger", en: "/en/download" } },
};

export default function Page() {
  return <DownloadPage d={en} />;
}
