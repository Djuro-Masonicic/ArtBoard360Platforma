"use client";
import { UiLoader } from "./ui-loader";

import { useEffect, useRef, useState } from "react";
import type { PDFDocumentLoadingTask, RenderTask } from "pdfjs-dist";
import styles from "./portfolio-export-pdf-pages.module.css";
import {parsePreviewDocument,observePreviewImages} from "@/lib/portfolio-preview-pages";
import imageStyles from "./portfolio-preview-image.module.css";
import {createPortfolioPageSkeleton} from "./portfolio-page-skeleton";

/** Screen previews contain pixels only; older watermarked PDF previews remain compatible. */
export function PortfolioExportPdfPages({ src, revision, onPageCount, labels = [], cvOnly = false, loadDocument, documentLayout = false, onPreviewExpired }: {
  src: string; revision: string; onPageCount: (count: number) => void;
  labels?: string[]; cvOnly?: boolean;
  loadDocument?: (signal: AbortSignal) => Promise<Response>;
  documentLayout?: boolean;
  onPreviewExpired?:()=>void;
}) {
  const container = useRef<HTMLDivElement>(null);
  const expired=useRef(onPreviewExpired);expired.current=onPreviewExpired;
  const previewImages=useRef<ReturnType<typeof observePreviewImages> | null>(null);
  const inlinePageUrls=useRef(new Map<Element,string>());
  useEffect(()=>()=>{previewImages.current?.();previewImages.current=null;for(const url of inlinePageUrls.current.values())URL.revokeObjectURL(url);inlinePageUrls.current.clear();},[]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(true);
  const [hasPages, setHasPages] = useState(false);
  const labelSignature = JSON.stringify(labels);
  useEffect(() => {
    const names = JSON.parse(labelSignature) as string[];
    const controller = new AbortController();
    let active = true, allocated = "", task: PDFDocumentLoadingTask | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined, observer: ResizeObserver | undefined;
    let renders: RenderTask[] = [], generation = 0;
    const root = container.current;
    setBusy(true); setError("");
    void (async () => {
      const response = loadDocument ? await loadDocument(controller.signal) : await fetch(src, { cache: "no-store", signal: controller.signal });
      if (!response.ok) {
        const failure = await response.json().catch(() => null);
        throw Error(failure?.message || "PDF trenutno nije moguće prikazati.");
      }
      if (response.headers.get("Content-Type")?.includes("application/json")) {
        const preview = parsePreviewDocument(await response.json());
        if (!active || !root) return;
        onPageCount(preview.pageCount);
        const groups: HTMLElement[] = [];
        const existing=new Map(Array.from(root.children).map(group=>[(group as HTMLElement).dataset.pageKey,group]));
        const limit = documentLayout ? 120 : 10;
        for (const [index, page] of preview.pages.slice(0, limit).entries()) {
          const pageKey=preview.version===2?page.src:`v1:${index}:${page.src}`;
          if(existing.has(pageKey)){groups.push(existing.get(pageKey)! as HTMLElement);continue;}
          const group = document.createElement("div"); group.className = (index === 0 ? styles.cover : styles.page)!;
          group.dataset.pageKey=pageKey;
          const label = document.createElement("div"); label.className = styles.label!;
          const text = document.createElement("span"); text.textContent = `${String(index + 1).padStart(2, "0")} · ${cvOnly ? "CV" : names[index] || "Strana"}`; label.append(text);
          const image = document.createElement("img"); image.width = page.width; image.height = page.height;
          image.alt = `PDF strana ${index + 1} ${preview.watermarked ? "sa vodenim žigom" : "bez vodenog žiga"}`; image.loading = "eager";
          let imageUrl=page.src;
          if(preview.version===2)image.dataset.previewUrl=page.src;
          else {image.src=page.src;const bytes=Uint8Array.from(atob(page.src.split(",")[1]!),value=>value.charCodeAt(0));imageUrl=URL.createObjectURL(new Blob([bytes],{type:"image/jpeg"}));inlinePageUrls.current.set(group,imageUrl);}
          const zoom = document.createElement("a"); zoom.textContent = "Uvećaj"; zoom.href = imageUrl; zoom.target = "_blank"; zoom.rel = "noopener noreferrer"; label.append(zoom);
          if(preview.version===2){
            const frame=document.createElement("div");frame.className=imageStyles.frame!;frame.style.setProperty("--preview-ratio",`${page.width}/${page.height}`);frame.dataset.previewFrame="";
            const overlay=document.createElement("div");overlay.className=imageStyles.overlay!;overlay.setAttribute("role","status");overlay.setAttribute("aria-label","Učitavanje stranice pregleda");
            const text=document.createElement("div");text.className=imageStyles.loading!;text.append(createPortfolioPageSkeleton(document));
            const retry=document.createElement("button");retry.className=imageStyles.retry!;retry.type="button";retry.textContent="Pokušaj ponovo";retry.onclick=()=>previewImages.current?.refresh();
            overlay.append(text,retry);frame.append(image,overlay);group.append(label,frame);
          }else group.append(label,image);
          groups.push(group);
        }
        if (preview.pageCount > limit) { const more = document.createElement("p"); more.className = styles.more!; more.textContent = `+ još ${preview.pageCount - limit} strana`; groups.push(more); }
        // Keep unaffected page nodes attached. Reparenting them through a fragment
        // needlessly invalidates layout and can disturb scroll anchoring.
        const retained=new Set<Element>(groups);
        for(const child of Array.from(root.children))if(!retained.has(child)){const url=inlinePageUrls.current.get(child);if(url){URL.revokeObjectURL(url);inlinePageUrls.current.delete(child);}child.remove();}
        let cursor=root.firstChild;
        for(const group of groups){if(group===cursor)cursor=cursor.nextSibling;else root.insertBefore(group,cursor);}
        if(previewImages.current)previewImages.current.refresh();
        else previewImages.current=observePreviewImages(root,()=>expired.current?.());
        setHasPages(true);setBusy(false);return;
      }
      previewImages.current?.();previewImages.current=null;
      const data = await response.arrayBuffer();
      if (!active) return;
      allocated = URL.createObjectURL(new Blob([data], { type: "application/pdf" }));
      const pdfjs = await import("pdfjs-dist");
      if (!active) return;
      pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();
      task = pdfjs.getDocument({ data });
      const pdf = await task.promise;
      if (!active || !root) return;
      if (pdf.numPages > 120) throw Error("Pregled može sadržati najviše 120 stranica.");
      onPageCount(pdf.numPages);
      const limit = documentLayout ? 120 : 10;
      async function draw() {
        if (!active || !root) return;
        const current = ++generation;
        renders.forEach(render => render.cancel()); renders = [];
        root.replaceChildren();
        try {
          for (let number = 1; number <= Math.min(pdf.numPages, limit); number++) {
            const page = await pdf.getPage(number);
            if (!active || current !== generation) return;
            const group = document.createElement("div");
            group.className = (number === 1 ? styles.cover : styles.page)!;
            const label = document.createElement("div"); label.className = styles.label!;
            const name = cvOnly ? "CV" : number === 1 ? names[0] || "Naslovna strana" : pdf.numPages === names.length ? names[number - 1] || "Strana" : "Strana";
            const text = document.createElement("span"); text.textContent = `${String(number).padStart(2, "0")} · ${name}`;
            label.append(text);
            if (number === 1) {
              const zoom = document.createElement("a"); zoom.textContent = "Uvećaj";
              zoom.href = allocated; zoom.target = "_blank"; zoom.rel = "noopener noreferrer"; label.append(zoom);
            }
            const canvas = document.createElement("canvas");
            canvas.setAttribute("role", "img"); canvas.setAttribute("aria-label", `PDF strana ${number} sa vodenim žigom`);
            group.append(label, canvas); root.append(group);
            const initial = page.getViewport({ scale: 1 });
            const width = group.clientWidth;
            const viewport = page.getViewport({ scale: width / initial.width });
            const ratio = Math.min(window.devicePixelRatio || 1, 2);
            canvas.width = Math.floor(viewport.width * ratio); canvas.height = Math.floor(viewport.height * ratio);
            canvas.style.width = "100%"; canvas.style.height = "auto";
            const context = canvas.getContext("2d");
            if (!context) throw Error("PDF pregled nije dostupan u ovom browseru.");
            const render = page.render({ canvas, canvasContext: context, viewport, transform: [ratio, 0, 0, ratio, 0, 0] });
            renders.push(render); await render.promise;
          }
          if (pdf.numPages > limit) {
            const more = document.createElement("p"); more.className = styles.more!; more.textContent = `+ još ${pdf.numPages - limit} strana`; root.append(more);
          }
          if (active && current === generation) { setHasPages(true); setBusy(false); }
        } catch (failure) {
          if (active && current === generation) { setBusy(false); setError(failure instanceof Error ? failure.message : "PDF pregled nije dostupan."); }
        }
      }
      await draw();
      if (!active) return;
      let lastWidth = root.clientWidth;
      observer = new ResizeObserver(() => {
        if (root.clientWidth === lastWidth) return;
        lastWidth = root.clientWidth; clearTimeout(timer); timer = setTimeout(() => void draw(), 150);
      }); observer.observe(root);
    })().catch(failure => {
      if (active && failure.name !== "AbortError") { setBusy(false); setError(failure instanceof Error ? failure.message : "PDF pregled nije dostupan."); }
    });
    return () => {
      active = false; generation++; controller.abort(); clearTimeout(timer); observer?.disconnect();
      renders.forEach(render => render.cancel()); void task?.destroy();
      if (allocated) URL.revokeObjectURL(allocated);
    };
  }, [src, revision, onPageCount, labelSignature, cvOnly, loadDocument, documentLayout]);
  return <div>{busy && !hasPages ? <UiLoader label="Učitavamo PDF pregled" detail="Pripremamo stranice portfolija." /> : null}
    {error ? <p className={styles.error} role="alert">{error} Otvori detaljni pregled ili pokušaj ponovo.</p> : null}
    <div className={styles.pages} data-document-layout={documentLayout || undefined} ref={container} />
  </div>;
}
