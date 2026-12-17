"use client";
import { UiLoader } from "./ui-loader";
import { useEffect, useRef, useState } from "react";
import type { PortfolioProject } from "@/types/api";
import type { UpdatePortfolioProjectPayload } from "@/services/portfolio-projects";
import { buildPortfolioDocumentPlan, getMinimalDesign, getMinimalDesignLabel } from "@artboard/portfolio-document-plan";
import { PortfolioExportPdfPages } from "./portfolio-export-pdf-pages";
import studio from "./portfolio-builder-editor-shell.module.css";
import styles from "./portfolio-collections-workspace.module.css";
import {cachedPreview,cachePreview,forgetPreview,parsePreviewDocument} from "@/lib/portfolio-preview-pages";
import {Eye} from "lucide-react";

export function PortfolioLivePdfPreview({ project, draft, valid, onPageCount, renderDocument, onSave, onOpenPreview, isSaving, saveStatus, presentation="editor" }: { project: PortfolioProject;
  presentation?: "editor" | "export";
  draft: UpdatePortfolioProjectPayload; valid: boolean; onPageCount: (count: number) => void;
  onSave?: () => void; onOpenPreview?: () => void; isSaving?: boolean; saveStatus?: string;
  renderDocument?: (project: PortfolioProject, draft: UpdatePortfolioProjectPayload, signal: AbortSignal) => Promise<Response> }) {
  const [url, setUrl] = useState(""), [error, setError] = useState(""), [busy, setBusy] = useState(true), [pages, setPages] = useState(0);
  const [watermarked, setWatermarked] = useState(true);
  const [retry,setRetry]=useState(0),[expiresAt,setExpiresAt]=useState<number>();
  const activeUrl = useRef("");
  const [renderedLabels, setRenderedLabels] = useState<string[]>([]), [renderedCvOnly, setRenderedCvOnly] = useState(false);
  const queue = useRef<Promise<void>>(Promise.resolve()), alive = useRef(true), inFlight = useRef<AbortController | null>(null);
  useEffect(() => { alive.current = true; return () => { alive.current = false; inFlight.current?.abort(); if (activeUrl.current) URL.revokeObjectURL(activeUrl.current); }; }, []);
  const previewProject = { ...project, ...draft, designConfig: { ...project.designConfig, ...draft.designConfig } } as PortfolioProject;
  const plan = buildPortfolioDocumentPlan(previewProject);
  const fields = ["id", "title", "collectionName", "year", "technique", "dimensions", "description", "price", "availability", "isSelected", "orderIndex"];
  const artworkDrafts = project.artworks.map(work => Object.fromEntries(fields.filter(key => (work as any)[key] != null).map(key => [key, (work as any)[key]])));
  const body = JSON.stringify({ ...draft, expectedRevision: project.revision, artworks: artworkDrafts });
  const documentFields = ["title","artistName","discipline","location","email","phone","dateOfBirth","behanceUrl","websiteUrl","instagramUrl","artboardProfileUrl","motto","mottoAuthor","profileImageUrl","coverImageUrl","collectionCoverUrl","collectionName","collectionYear","collectionDescription","biography","artistStatement","template","pageFormat","language","fontStyle","includeBranding","includeCv","includePrices","cvSections","designConfig","documentSelection","includeUncollectedArtworks"];
  const content = Object.fromEntries(documentFields.map(key => [key,(previewProject as any)[key]]));
  const minimal = getMinimalDesign(previewProject);
  content.designConfig = { ...previewProject.designConfig, minimal: { ...minimal, style: minimal.style ?? "MINIMAL" } };
  const signature = JSON.stringify({ id:project.id, content, artworks:project.artworks.map(work => ({...Object.fromEntries([...fields,"imageUrl","portfolioCollectionId","collectionOrderIndex"].map(key=>[key,(work as any)[key]]))})),
    collections:project.collections, access:[project.access?.reason,project.access?.quota?.remaining], ...(renderDocument ? {} : {revision:project.revision}) }, (_key,value) => value && typeof value === "object" && !Array.isArray(value) ? Object.fromEntries(Object.entries(value).sort(([a],[b])=>a.localeCompare(b))) : value);
  useEffect(() => {
    if (!valid) { setBusy(false); return; }
    let active = true;
    function show(value: { blob: Blob; pages: number; watermarked: boolean; labels: string[]; cvOnly: boolean }) {
      const allocated = URL.createObjectURL(value.blob), previous = activeUrl.current;
      activeUrl.current = allocated; setUrl(allocated); if (previous) setTimeout(() => URL.revokeObjectURL(previous), 0);
      setPages(value.pages); setWatermarked(value.watermarked); setRenderedLabels(value.labels); setRenderedCvOnly(value.cvOnly); onPageCount(value.pages); setBusy(false); setError("");
    }
    const shared=cachedPreview(`live:${signature}`);
    const existing = shared ? {blob:new Blob([JSON.stringify(shared)],{type:"application/json"}),pages:shared.pageCount,watermarked:shared.watermarked,labels:shared.pageKinds?.map(k=>({cover:"Naslovna strana",profile:"Profil",featured:"Izdvojeni radovi",collection:"Kolekcija",artwork:"Rad",cv:"CV",contact:"Kontakt"})[k]??"Strana")??[],cvOnly:plan.documentSelection.scope==="CV"} : undefined;
    if (existing) { setExpiresAt(shared?.expiresAt);show(existing);return; }
    setBusy(true); setError("");
    const timer = window.setTimeout(() => {
      queue.current = queue.current.catch(() => {}).then(async () => {
        if (!active || !alive.current) return;
        const controller = new AbortController(); inFlight.current = controller;
        const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(45000)]);
        try {
        const response = await (renderDocument ? renderDocument(project, draft, signal) : fetch(`/api/portfolio-projects/${project.id}/actions/live-preview?paged=1`, { method: "POST", cache: "no-store", signal,
          headers: { "Content-Type": "application/json" }, body }));
        if (!response.ok) { const failure = await response.json(); throw Error(failure.message || "PDF pregled nije dostupan."); }
        const document=parsePreviewDocument(await response.json());if(!active||!alive.current)return;
        const blob=new Blob([JSON.stringify(document)],{type:"application/json"}),count=document.pageCount;
        const labels=document.pageKinds?.map(k=>({cover:"Naslovna strana",profile:"Profil",featured:"Izdvojeni radovi",collection:"Kolekcija",artwork:"Rad",cv:"CV",contact:"Kontakt"})[k]??"Strana")??(count===plan.pages.length?plan.pages.map(page=>({cover:"Naslovna strana",profile:"Profil",featured:"Izdvojeni radovi",collection:"Kolekcija",artwork:"Rad",cv:"CV",contact:"Kontakt"})[page.kind]):[]);
        const value={blob,pages:count,watermarked:document.watermarked,labels,cvOnly:plan.documentSelection.scope==="CV"};cachePreview(`live:${signature}`,document);setExpiresAt(document.expiresAt);
        show(value);
        } catch (failure) { if (active && alive.current && !(failure instanceof Error && failure.name === "AbortError")) { setError(failure instanceof Error ? failure.message : "Pregled nije dostupan."); setBusy(false); } }
        finally { if (inFlight.current === controller) inFlight.current = null; }
      });
    }, 400);
    return () => { active = false; window.clearTimeout(timer); };
  }, [signature, project.id, valid, onPageCount, renderDocument,retry]);
  useEffect(()=>{if(!expiresAt)return;const timer=setTimeout(()=>{forgetPreview(`live:${signature}`);setRetry(v=>v+1);},Math.max(0,expiresAt-Date.now()-100));return()=>clearTimeout(timer);},[expiresAt,signature]);
  return <aside className={studio.previewPanel} data-preview-presentation={presentation} aria-label="PDF pregled uživo"><div className={studio.previewHeader}>
    <div className={studio.previewLabel}>Pregled uživo</div><p><span className={studio.mobilePreviewStyle}>{previewProject.template === "INSTITUTIONAL_MINIMAL" ? getMinimalDesignLabel(previewProject) : previewProject.template === "ARTBOARD_EDITORIAL" ? "Editorial" : "Sales / Pro"} · </span>{previewProject.pageFormat === "US_LETTER" ? "Letter" : "A4"} · {pages || plan.pageCount} strana · {watermarked ? "watermark" : "bez vodenog žiga"}</p></div>
    <div className={studio.previewScroll}>
      <p className={studio.previewUpdating} role="status">{busy && url ? "Osvježavanje pregleda…" : ""}</p>
      {!valid ? <p role="status">Unesi ispravan datum rođenja za novi PDF pregled.</p> : busy && !url ? <UiLoader label={url ? "Osvježavamo pregled" : "Pripremamo PDF pregled"} detail="Izmjene će se prikazati čim stranice budu spremne." /> : null}
      {error ? <p role="alert" className={styles.error}>{error}{url ? " Prikazan je prethodni uspješan pregled." : ""}</p> : null}
      {url ? <PortfolioExportPdfPages src={url} revision={url} onPageCount={onPageCount} documentLayout={presentation!=="export"}
          labels={renderedLabels} cvOnly={renderedCvOnly} onPreviewExpired={()=>{forgetPreview(`live:${signature}`);setRetry(v=>v+1);}} /> : null}
    </div><div className={studio.mobilePreviewActions}>
      <div>{onSave ? <button className={studio.outlineButton} type="button" disabled={isSaving} onClick={onSave}>{isSaving ? "Čuvanje…" : "Sačuvaj draft"}</button> : null}
        <button className={studio.gradientButton} type="button" disabled={!onOpenPreview} onClick={onOpenPreview}><Eye size={15} aria-hidden="true"/>Detaljni pregled</button></div>
      <p>{saveStatus}</p>
    </div></aside>;
}
