import { ArtBoardAnimatedStat } from "./artboard-animated-stat";
import type { ArtBoardStats } from "@/services/stats";
import styles from "./artboard-stats-grid.module.css";

/** One layout and one set of labels for the Studio and ArtBoard totals. */
export function ArtBoardStatsGrid({ stats, tone = "light" }: { stats: ArtBoardStats; tone?: "light" | "dark" }) {
  const metrics = [
    { key: "artists", value: stats.artists, first: "Objavljenih", second: "umjetnika" },
    { key: "artworks", value: stats.artworks, first: "Objavljenih", second: "radova" },
    { key: "disciplines", value: stats.disciplines, first: "Umjetničkih", second: "disciplina" },
  ];
  return <div className={`${styles.grid} ${styles[tone]}`} data-artboard-stats={tone}>
    {metrics.map(metric => <div className={styles.metric} data-stat={metric.key} key={metric.key}>
      <ArtBoardAnimatedStat value={metric.value} suffix="" formatValue />
      <span>{metric.first}<br />{metric.second}</span>
    </div>)}
    <div className={styles.support}>
      <span>Uz podršku</span>
      <img src={tone === "dark" ? "/artboard-general/ministarstvo_kulture_i_medija_white.png" : "/artstudio-home/5a0e3f10-0601-4c1e-9a11-a5360a5e0601.png"}
        alt="Ministarstvo kulture i medija Crne Gore" loading="lazy" decoding="async" />
    </div>
  </div>;
}
