"use client";
import { useEffect, useRef, useState, type ImgHTMLAttributes, type AnchorHTMLAttributes } from "react";
import styles from "./private-submission-file.module.css";
import { privateFiles, isPrivateSubmissionFile, isPrivateSubmissionPath, type PrivateFileRequest } from "@/lib/private-file-loader";

export function PrivateSubmissionImage({ src, revisionRequest, loading, className, onLoad, onError, ...props }: Omit<ImgHTMLAttributes<HTMLImageElement>, "src"> & { src: string; revisionRequest?: PrivateFileRequest }) {
  const ref = useRef<HTMLImageElement>(null);
  const [state, setState] = useState<{ key: string; url?: string; failed?: boolean }>();
  const [decoded, setDecoded] = useState<string>();
  const [retry, setRetry] = useState(0);
  const key = JSON.stringify([src, revisionRequest?.url, revisionRequest?.token, retry]);
  const managed = Boolean(revisionRequest) || isPrivateSubmissionPath(src);
  useEffect(() => {
    if (!revisionRequest && !isPrivateSubmissionFile(src)) return;
    let alive = true, lease: ReturnType<typeof privateFiles.acquire> | undefined;
    const start = () => { if (!alive || lease) return;
      lease = privateFiles.acquire(revisionRequest ?? { url: src, retainImage: true });
      void lease.promise.then(url => { if (alive) setState({ key, url }); }).catch(() => { if (alive) setState({ key, failed: true }); });
    };
    let observer: IntersectionObserver | undefined;
    if (loading === "lazy" && typeof IntersectionObserver !== "undefined" && ref.current) {
      observer = new IntersectionObserver(entries => { if (entries.some(e => e.isIntersecting)) { observer?.disconnect(); start(); } }, { rootMargin: "300px" });
      observer.observe(ref.current);
    } else start();
    return () => { alive = false; observer?.disconnect(); lease?.release(); };
  }, [src, key, loading, revisionRequest?.url, revisionRequest?.token]);
  const failed = state?.key === key && state.failed;
  const ready = decoded === key && !failed;
  const imageUrl = managed ? state?.key === key ? state.url : undefined : src;
  // No private src during SSR; all reads still use the shared two-request queue.
  return <span className={`${styles.frame} ${className ?? ""}`} style={{ margin: 0 }} data-private-file-state={failed ? "error" : ready ? "ready" : "loading"} aria-busy={!ready && !failed || undefined}>
    <img {...props} key={key} className={className} ref={ref} loading={loading} src={imageUrl} style={{ ...props.style, opacity: ready ? 1 : 0 }}
      onLoad={event => { setDecoded(key); onLoad?.(event); }}
      onError={event => { if (managed) privateFiles.invalidate(revisionRequest ?? { url: src, retainImage: true }); setState({ key, failed: true }); onError?.(event); }}/>
    {!ready && !failed ? <span className={styles.skeleton} role="status" aria-label="Učitavanje slike"><span className={styles.indicator} aria-hidden="true"/></span> : null}
    {failed ? <span className={styles.failure} role="status"><span>Slika trenutno nije dostupna.</span><span role="button" tabIndex={0} className={styles.retry}
      onClick={event => { event.stopPropagation(); setRetry(n => n + 1); }}
      onKeyDown={event => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); event.stopPropagation(); setRetry(n => n + 1); } }}>Pokušaj ponovo</span></span> : null}
  </span>;
}

export function PrivateSubmissionPdf({ href, children, ...props }: AnchorHTMLAttributes<HTMLAnchorElement>) {
  const active = useRef<ReturnType<typeof privateFiles.acquire> | null>(null);
  const [busy, setBusy] = useState(false), [error, setError] = useState(false);
  useEffect(() => () => { active.current?.release(); active.current = null; }, []);
  return <><a {...props} href={href} aria-busy={busy || undefined} onClick={event => {
    if (!href || !isPrivateSubmissionFile(href)) return;
    event.preventDefault(); if (active.current) return;
    const lease = privateFiles.acquire({ url: href }); active.current = lease; setBusy(true); setError(false);
    void lease.promise.then(url => {
      if (active.current !== lease) return;
      const link = document.createElement("a"); link.href = url; link.download = "portfolio.pdf"; link.click();
      // Give the browser time to start the user-requested download, then revoke.
      setTimeout(() => lease.release(), 30_000);
    }).catch(() => { if (active.current === lease) setError(true); lease.release(); })
      .finally(() => { if (active.current === lease) { active.current = null; setBusy(false); } });
  }}>{children}</a>{error ? <small role="alert">PDF trenutno nije dostupan. Pokušaj ponovo.</small> : null}</>;
}
