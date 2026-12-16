"use client";
import type { PortfolioProject } from "@/types/api";
import type { PortfolioEditorAdapter } from "./portfolio-editor-adapter";
import type { GuestPortfolioMemoryAdapter } from "./guest-portfolio-memory";
import { commandPortfolioCollections } from "@/services/portfolio-collections";
import type { UpdatePortfolioProjectPayload } from "@/services/portfolio-projects";
import { readPortfolioCv } from "@artboard/portfolio-document-plan";

export type PreviewSession = { project: PortfolioProject; adapter: PortfolioEditorAdapter; step: string; theme: "light" | "dark";
  baseline: PortfolioProject; returning?: boolean; saveFailed?: boolean; release?: () => void; expires: number };
// Files remain in the existing adapter, never JSON/localStorage. One bounded
// handoff keeps its lease alive while Next replaces the route component.
let session: PreviewSession | undefined;
let expiry: ReturnType<typeof setTimeout> | undefined;
export function openPortfolioPreview(project: PortfolioProject, adapter: PortfolioEditorAdapter, step: string, theme: "light" | "dark", baseline = project) {
  const release = adapter.retain?.();
  session?.release?.(); clearTimeout(expiry);
  session = { project: structuredClone(project), baseline: structuredClone(baseline), adapter, step, theme, release, expires: Date.now() + 60 * 60_000 };
  expiry = setTimeout(() => { session?.release?.(); session = undefined; }, 60 * 60_000);
}
export function getPortfolioPreview(id: string) {
  return session?.project.id === id && session.expires > Date.now() ? session : undefined;
}
export function pendingPortfolioReturn(kind: PortfolioEditorAdapter["kind"], id?: string) {
  return session?.returning && session.adapter.kind === kind && (!id || session.project.id === id) ? session : undefined;
}
export function finishPortfolioReturn(id: string) {
  if (session?.project.id !== id || !session.returning) return;
  session.release?.(); clearTimeout(expiry); session = undefined;
}
export function builderPreviewPath(entry: PreviewSession) {
  return entry.adapter.kind === "guest-memory" ? "/portfolio-builder/new" : entry.adapter.kind === "profile-memory" ? "/portfolio-builder/from-profile" : `/portfolio-builder/${entry.project.id}`;
}
export function returnPortfolioPreview(entry: PreviewSession, project: PortfolioProject, exportStep = false) {
  entry.project = project; entry.returning = true; if (exportStep) entry.step = "export";
  return `${builderPreviewPath(entry)}?step=${entry.step}`;
}
export async function persistPortfolioPreview(entry: PreviewSession, project: PortfolioProject): Promise<PortfolioProject> {
  if (entry.adapter.kind !== "backend") return (entry.adapter as GuestPortfolioMemoryAdapter).replaceSnapshot(project);
  let latest = entry.baseline;
  // Existing owner endpoints enforce revision and ownership; no new save/export API.
  const fields = ["title", "collectionName", "year", "technique", "dimensions", "description", "price", "availability", "isSelected", "orderIndex"] as const;
  for (const work of project.artworks) {
    const before = latest.artworks.find(w => w.id === work.id);
    const patch = Object.fromEntries(fields.filter(key => work[key] !== before?.[key] && work[key] != null).map(key => [key, work[key]]));
    if (Object.keys(patch).length) { latest = await entry.adapter.updateArtwork(project.id, work.id, { ...patch, ...(latest.collectionSchemaVersion === 2 ? { expectedRevision: latest.revision } : {}) }); entry.baseline = latest; }
  }
  if (project.collectionSchemaVersion === 2) {
    for (const id of [null, ...(project.collections ?? []).map(c => c.id)]) {
      const works = project.artworks.filter(w => (w.portfolioCollectionId ?? null) === id).sort((a,b)=>(a.collectionOrderIndex ?? a.orderIndex)-(b.collectionOrderIndex ?? b.orderIndex));
      if (works.some(w => w.collectionOrderIndex !== latest.artworks.find(a=>a.id===w.id)?.collectionOrderIndex)) {
        latest = await commandPortfolioCollections(latest, { action: "reorderWorks", collectionId: id, artworkIds: works.map(w=>w.id) }); entry.baseline = latest;
      }
    }
  }
  const keys = ["title","artistName","discipline","location","email","phone","dateOfBirth","behanceUrl","motto","mottoAuthor","websiteUrl","instagramUrl","profileImageUrl","coverImageUrl","collectionCoverUrl","collectionName","collectionYear","collectionDescription","biography","artistStatement","template","language","pageFormat","fontStyle","includeBranding","includeCv","includePrices","cvSections","documentSelection","designConfig"];
  const payload = Object.fromEntries(keys.filter(key => (project as any)[key] != null && (key !== "cvSections" || readPortfolioCv(project.cvSections))).map(key => [key, (project as any)[key]])) as UpdatePortfolioProjectPayload;
  latest = await entry.adapter.updateProject(project.id, { ...payload, ...(latest.collectionSchemaVersion === 2 ? { expectedRevision: latest.revision } : {}) });
  entry.baseline = latest; return latest;
}
