import styles from "./usage-meter.module.css";

export function UsageMeter({ used, limit, label }: { used: number | null; limit?: number; label?: string }) {
  const unlimited = limit === undefined;
  const boundedUsed = used === null || unlimited ? undefined : Math.min(Math.max(0, limit), Math.max(0, used));
  const progress = unlimited ? 100 : boundedUsed === undefined || limit <= 0 ? 0 : boundedUsed / limit * 100;

  return (
    <div
      className={styles.track}
      role={unlimited ? "img" : "progressbar"}
      aria-valuemin={unlimited ? undefined : 0}
      aria-valuemax={limit}
      aria-valuenow={boundedUsed}
      aria-label={label ?? (unlimited ? "Neograničeno" : used === null ? "Potrošnja trenutno nije dostupna" : `${used} od ${limit} iskorišćeno`)}
    >
      <span style={{ width: `${progress}%` }} />
    </div>
  );
}
