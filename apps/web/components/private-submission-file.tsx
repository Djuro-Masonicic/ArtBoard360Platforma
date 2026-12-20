"use client";
import { useEffect, useRef, useState, type ImgHTMLAttributes, type AnchorHTMLAttributes } from "react";
import { privateFiles, isPrivateSubmissionFile, isPrivateSubmissionPath, type PrivateFileRequest } from "@/lib/private-file-loader";

export function PrivateSubmissionImage({ src, revisionRequest, loading, ...props }: Omit<ImgHTMLAttributes<HTMLImageElement>, "src"> & { src: string; revisionRequest?: PrivateFileRequest }) {
  const ref = useRef<HTMLImageElement>(null);
  const [state, setState] = useState<{ key: string; url?: string; failed?: boolean }>();
  const key = JSON.stringify([src, revisionRequest?.url, revisionRequest?.token]);
  useEffect(() => {
    if (!revisionRequest && !isPrivateSubmissionFile(src)) return;
    let alive = true, lease: ReturnType<typeof privateFiles.acquire> | undefined;
    const start = () => { if (!alive || lease) return;
      lease = privateFiles.acquire(revisionRequest ?? { url: src });
      void lease.promise.then(url => { if (alive) setState({ key, url }); }).catch(() => { if (alive) setState({ key, failed: true }); });
    };
    let observer: IntersectionObserver | undefined;
    if (loading === "lazy" && typeof IntersectionObserver !== "undefined" && ref.current) {
      observer = new IntersectionObserver(entries => { if (entries.some(e => e.isIntersecting)) { observer?.disconnect(); start(); } }, { rootMargin: "300px" });
      observer.observe(ref.current);
    } else start();
    return () => { alive = false; observer?.disconnect(); lease?.release(); };
  }, [src, key, loading, revisionRequest?.url, revisionRequest?.token]); // scalar descriptor identity only
  // SSR must not emit private src attributes: that would bypass the client queue
  // before hydration. Public migrated R2/Webflow media still renders directly.
  const managed = Boolean(revisionRequest) || isPrivateSubmissionPath(src);
  return <img {...props} ref={ref} loading={loading} src={managed ? state?.key === key ? state.url : undefined : src}
    data-private-file-state={managed ? state?.key === key && state.failed ? "error" : state?.key === key && state.url ? "ready" : "loading" : undefined}/>;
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
