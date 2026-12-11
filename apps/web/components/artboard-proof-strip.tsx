import { ArtBoardAnimatedStat } from "@/components/artboard-animated-stat";
import { ArtBoardArtistRail, type CommunityArtist } from "@/components/artboard-community-section";

type ProofMetric = {
  label: string;
  value: number | null;
  suffix?: string;
  tone: "blue" | "pink" | "red";
};

export function ArtBoardProofStrip({
  metrics,
  artists,
}: {
  metrics: ProofMetric[];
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
        <div className="artboard-proof-strip__inner">
          {metrics.map((metric) => (
            <div className={`artboard-proof-strip__metric artboard-proof-strip__metric--${metric.tone}`} key={metric.label}>
              <ArtBoardAnimatedStat value={metric.value} suffix={metric.suffix ?? ""} formatValue />
              <span>{metric.label.split(" ")[0]}<br />{metric.label.split(" ").slice(1).join(" ")}</span>
            </div>
          ))}

          <div className="artboard-proof-strip__support">
            <span>Uz podršku</span>
            <div className="artboard-proof-strip__support-lockup">
              <img
                src="/artboard-general/ministarstvo_kulture_i_medija_white.png"
                alt="Ministarstvo kulture i medija Crne Gore"
                loading="lazy"
                decoding="async"
              />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
