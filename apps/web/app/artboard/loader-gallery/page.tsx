import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { LoaderGallery } from "@/components/loader-gallery";

export const metadata: Metadata = {
  title: "Papirni kolaž · ArtBoard Motion Lab",
  robots: { index: false, follow: false },
};

export default function LoaderGalleryPage() {
  if (process.env.NODE_ENV !== "development") notFound();
  return <LoaderGallery />;
}
