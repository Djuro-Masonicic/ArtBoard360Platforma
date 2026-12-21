"use client";

import type { Artist } from "@/types/api";
import { CommunityArtistCard, type CommunityArtist } from "./artboard-community-section";

// The catalog and both community rails render the same card, not separate copies.
export function ArtistCard({ artist }: { artist: Artist }) {
  const sources = artist.isNsfw ? [] : [...artist.artworks.filter(work => work.isFeatured), ...artist.artworks];
  const seen = new Set<string>();
  const artworks = sources.filter(work => {
    if (!work.imageUrl || seen.has(work.imageUrl)) return false;
    seen.add(work.imageUrl); return true;
  }).slice(0, 3).map(work => ({ url: work.imageUrl, alt: work.altText || work.title || artist.name }));
  const fallback = getArtistVisual(artist);
  if (!artworks.length && fallback) artworks.push({ url: fallback, alt: artist.name });
  const card: CommunityArtist = {
    id: artist.id, name: artist.name, slug: artist.slug, artworks,
    avatarUrl: artist.profileThumbnailUrl || artist.profileImageUrl || (!artist.isNsfw ? artist.thumbnailUrl : null) || null,
    isNsfw: artist.isNsfw,
    disciplines: artist.disciplines.map(item => formatDiscipline(item.name)),
  };
  return <CommunityArtistCard artist={card} kind="large" standalone isClone={false} touchKey={artist.id} isTouchActive={false} />;
}

export function getArtistVisual(artist: Artist) {
  if (artist.isNsfw) return null;
  return (
    artist.artworks.find((artwork) => artwork.isFeatured)?.imageUrl ||
    artist.artworks[0]?.imageUrl ||
    artist.thumbnailUrl ||
    artist.coverImageUrl ||
    artist.profileImageUrl ||
    null
  );
}

export function getArtistLocation(artist: Artist) {
  const searchableText = `${artist.bio || ""} ${artist.quote || ""}`;
  const cities = [
    "Podgorica",
    "Cetinje",
    "Nikšić",
    "Kotor",
    "Tivat",
    "Budva",
    "Bar",
    "Ulcinj",
    "Danilovgrad",
    "Herceg Novi",
    "Bijelo Polje",
    "Berane",
  ];

  return (
    cities.find((city) =>
      searchableText.toLocaleLowerCase("sr").includes(city.toLocaleLowerCase("sr")),
    ) || "Crna Gora"
  );
}

export function formatDiscipline(value: string) {
  return value
    .replaceAll("-", " ")
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toLocaleUpperCase("sr") + part.slice(1))
    .join(" ");
}
