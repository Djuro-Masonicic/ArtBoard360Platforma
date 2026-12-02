import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { PortfolioEmailAccess } from "@/components/portfolio-email-access";

export const metadata: Metadata = {
  title: "Preuzimanje | ArtBoard",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[a-f0-9-]{36}$/i.test(id)) notFound();
  return <PortfolioEmailAccess id={id} />;
}
