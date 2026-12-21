import { randomInt } from "node:crypto";
import { ArtistsPage as ArtistsPageContent } from "@/components/artists-page";
import { toCommunityArtists } from "@/lib/community-artists";
import { getArtists } from "@/services/artists";

export default async function ArtistsPage() {
  const response = await getArtists({
    page: 1,
    pageSize: 100,
    includeNsfw: true,
  });
  const artists = [...response.items];
  for (let page = 2; page <= response.meta.totalPages; page++) {
    const next = await getArtists({ page, pageSize: 100, includeNsfw: true });
    artists.push(...next.items);
  }

  // Choose on the server so the first paint and hydration show the same random
  // trio. Filtering/searching does not reshuffle the portraits mid-interaction.
  const portraits = toCommunityArtists(artists).filter(artist => artist.avatarUrl);
  for (let index = portraits.length - 1; index > 0; index--) {
    const other = randomInt(index + 1);
    [portraits[index], portraits[other]] = [portraits[other]!, portraits[index]!];
  }
  const communityAvatars = portraits.slice(0, 3).map(({ id, name, slug, avatarUrl }) => ({ id, name, slug, avatarUrl }));
  return <ArtistsPageContent artists={artists} totalArtists={response.meta.total} communityAvatars={communityAvatars} />;
}
