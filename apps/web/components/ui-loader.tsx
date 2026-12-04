import styles from "./ui-loader.module.css";

export type UiLoaderProps = {
  label?: string;
  detail?: string;
  variant?: "inline" | "panel";
  className?: string;
};

export function UiLoaderMark({ size = "compact" }: { size?: "compact" | "large" }) {
  return <span className={`${styles.comet} ${size === "large" ? styles.cometLarge : ""}`} aria-hidden="true" data-ui-loader-mark="comet"><span /></span>;
}

/** Scoped feedback: never blocks the surrounding page or steals focus. */
export function UiLoader({ label = "Učitavanje…", detail, variant = "panel", className = "" }: UiLoaderProps) {
  const Element = variant === "inline" ? "span" : "div";
  return <Element className={`${styles.loader} ${styles[variant]} ${className}`} role="status" aria-live="polite" aria-atomic="true" data-ui-loader={variant}>
    <UiLoaderMark size={variant === "panel" ? "large" : "compact"} />
    <span className={styles.copy}><strong>{label}</strong>{detail ? <span>{detail}</span> : null}</span>
  </Element>;
}
