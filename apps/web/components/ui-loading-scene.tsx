import { UiLoaderMark } from "./ui-loader";
import styles from "./ui-loader.module.css";

type LoadingCopy = { label: string; detail?: string };

export function UiLoadingScene({ label, detail }: LoadingCopy) {
  return <div className={styles.fullscreenContent} role="status" aria-live="polite" aria-atomic="true" data-ui-loader="fullscreen">
    <UiLoaderMark size="large" />
    <span className={styles.copy}><strong>{label}</strong>{detail ? <span>{detail}</span> : null}</span>
  </div>;
}

/** Visible in streamed HTML, including before hydration and with JavaScript disabled. */
export function UiLoadingScreen({ label, detail, dataAttributes }: LoadingCopy & { dataAttributes?: Record<`data-${string}`, string> }) {
  return <div className={`${styles.fullscreen} ${styles.screen}`} aria-busy="true" data-ui-loading-fallback="" {...dataAttributes}>
    <UiLoadingScene label={label} detail={detail} />
  </div>;
}
