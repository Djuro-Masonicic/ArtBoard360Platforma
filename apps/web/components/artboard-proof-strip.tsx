import { ArtBoardStatsGrid } from "./artboard-stats-grid";
import type { ArtBoardStats } from "@/services/stats";
import { ArtBoardArtistRail, type CommunityArtist } from "@/components/artboard-community-section";

export function ArtBoardProofStrip({
  stats,
  artists,
}: {
  stats: ArtBoardStats;
  artists: CommunityArtist[];
}) {
  return (
    <section className="artboard-proof-strip" id="artboard-statistika" aria-label="ArtBoard u brojevima">
      {artists.length > 0 ? (
        <div className="artboard-proof-strip__artworks-window">
          <ArtBoardArtistRail artists={artists.slice(0, 14)} layout="row" direction="right" autoScrollSpeed={0.045} catalogId="artboard-proof-catalog" revealOnScroll={false} />
        </div>
      ) : null}
      <div className="artboard-proof-strip__stats">
        <ArtBoardStatsGrid stats={stats} tone="dark" />
      </div>
    </section>
  );
}
