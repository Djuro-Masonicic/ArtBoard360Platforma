import type { Artist } from "@/types/api";
import type { CommunityAvatar } from "@/lib/community-artists";

import { ArtistsBrowser } from "./artists-browser";
import styles from "./artists-page.module.css";

interface ArtistsPageProps {
  artists: Artist[];
  totalArtists: number;
  communityAvatars: CommunityAvatar[];
}

export function ArtistsPage({ artists, totalArtists, communityAvatars }: ArtistsPageProps) {
  return (
    <section className={styles.page}>
      <ArtistsBrowser artists={artists} totalArtists={totalArtists} communityAvatars={communityAvatars} />
    </section>
  );
}
