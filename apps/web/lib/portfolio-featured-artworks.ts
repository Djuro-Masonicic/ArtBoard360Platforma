import { getDocumentSelection, type DocumentSelection } from "@artboard/portfolio-document-plan";
import type { PortfolioProject } from "@/types/api";

export function toggleFeaturedArtwork(project: PortfolioProject, id: string): DocumentSelection {
  const selection = getDocumentSelection(project);
  const valid = new Set(project.artworks.map(work => work.id));
  const ids = new Set((selection.featuredArtworkIds ?? []).filter(value => valid.has(value)));
  if (!valid.has(id)) return selection;
  const first = ids.size === 0, removing = ids.has(id);
  if (removing) ids.delete(id); else ids.add(id);
  return { ...selection, featuredArtworkIds: [...ids], sections: { ...selection.sections, featured: first && !removing ? true : selection.sections.featured } };
}
