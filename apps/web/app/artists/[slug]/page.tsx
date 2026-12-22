import { ArtistProfileContent } from "@/components/artist-profile-content";
import { notFound } from "next/navigation";

import { ApiError } from "@/services/api";
import { getArtistBySlug } from "@/services/artists";

interface ArtistDetailPageProps {
  searchParams?: Promise<{ collection?: string }>;
  params: Promise<{
    slug: string;
  }>;
}

export default async function ArtistDetailPage({ params, searchParams }: ArtistDetailPageProps) {
  const { slug } = await params;
  const selectedCollectionId = (await searchParams)?.collection;

  try {
    const artist = await getArtistBySlug(slug);
    return <ArtistProfileContent artist={artist} selectedCollectionId={selectedCollectionId}/>;
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) {
      notFound();
    }

    throw error;
  }
}
