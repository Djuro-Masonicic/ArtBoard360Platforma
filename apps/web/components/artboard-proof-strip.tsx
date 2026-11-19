import { ArtBoardAnimatedStat } from "@/components/artboard-animated-stat";

type ProofMetric = {
  label: string;
  value: number | null;
  suffix?: string;
  tone: "blue" | "pink" | "red";
};

export function ArtBoardProofStrip({
  metrics,
}: {
  metrics: ProofMetric[];
}) {
  return (
    <section className="artboard-proof-strip" id="artboard-statistika" aria-label="ArtBoard u brojevima">
      <div className="artboard-proof-strip__stats">
        <div className="artboard-proof-strip__inner">
          {metrics.map((metric) => (
            <div className={`artboard-proof-strip__metric artboard-proof-strip__metric--${metric.tone}`} key={metric.label}>
              <ArtBoardAnimatedStat value={metric.value} suffix={metric.suffix ?? ""} formatValue />
              <span>{metric.label}</span>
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
