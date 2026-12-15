import type { CSSProperties } from "react";
import styles from "./usage-meter.module.css";

export function UsageMeter({ used, limit, label }: { used: number | null; limit?: number; label?: string }) {
  const unlimited = limit === undefined;
  const boundedUsed = used === null || unlimited ? undefined : Math.min(Math.max(0, limit), Math.max(0, used));
  const segments = unlimited ? 1 : Math.max(1, Math.ceil(limit));
  const filled = unlimited ? 1 : Math.ceil(boundedUsed ?? 0);

  return (
    <div
      className={styles.track}
      style={{ "--usage-fill-count": Math.max(1, filled) } as CSSProperties}
      role={unlimited ? "img" : "progressbar"}
      aria-valuemin={unlimited ? undefined : 0}
      aria-valuemax={limit}
      aria-valuenow={boundedUsed}
      aria-label={label ?? (unlimited ? "Neograničeno" : used === null ? "Potrošnja trenutno nije dostupna" : `${used} od ${limit} iskorišćeno`)}
    >
      {Array.from({ length: segments }, (_, index) => (
        <span
          key={index}
          aria-hidden="true"
          data-filled={index < filled}
          style={{ backgroundPositionX: filled > 1 ? `${index / (filled - 1) * 100}%` : "0%" }}
        />
      ))}
    </div>
  );
}
