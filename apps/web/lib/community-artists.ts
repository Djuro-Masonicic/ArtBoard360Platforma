import type { Artist } from "@/types/api";
import type { CommunityArtist } from "@/components/artboard-community-section";

export type CommunityAvatar = Pick<CommunityArtist, "id" | "name" | "slug" | "avatarUrl">;

function isHiddenFromCommunityShowcase(artist: Artist) {
  const normalize = (value: string) => value
    .trim()
    .toLowerCase()
    .replace(/đ/g, "dj")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

  return [artist.name, artist.slug].some((value) => {
    const key = normalize(value);
    return ["djuro-masonicic", "andjela-gatti", "andela-gatti"].some((hidden) => key === hidden || key.startsWith(`${hidden}-`));
  });
}

export function toCommunityArtists(artists: Artist[]): CommunityArtist[] {
  return artists.flatMap((artist) => {
    if (artist.isNsfw || isHiddenFromCommunityShowcase(artist)) return [];

    const seen = new Set<string>();
    const artworks = [...artist.artworks.filter((work) => work.isFeatured), ...artist.artworks]
      .filter((work) => {
        if (!work.imageUrl || seen.has(work.imageUrl)) return false;
        seen.add(work.imageUrl);
        return true;
      })
      .slice(0, 6)
      .map((work) => ({ url: work.imageUrl, alt: work.altText || work.title || `Rad umjetnika ${artist.name}` }));
    if (!artworks.length) return [];
    return [{
      id: artist.id, name: artist.name, slug: artist.slug, artworks,
      avatarUrl: artist.profileThumbnailUrl || artist.profileImageUrl || null,
      disciplines: artist.disciplines.map((discipline) => discipline.name),
    }];
  });
}
