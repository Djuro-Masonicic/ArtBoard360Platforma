import { PortfolioDetailedPreview } from "@/components/portfolio-detailed-preview";
import { PortfolioPdfPreview } from "@/components/portfolio-pdf-preview";
import { getPortfolioForPage } from "@/lib/portfolio-project-access";
import { getArtistSessionToken, getArtistSessionUser } from "@/lib/artist-session";
import { getPortfolioEditorTheme } from "@/lib/portfolio-editor-theme";
import { notFound, redirect } from "next/navigation";

type Props = {
  params: Promise<{
    id: string;
  }>;
};

export default async function PortfolioBuilderPreviewPage({ params }: Props) {
  const { id: rawId } = await params;
  let id: string; try { id = decodeURIComponent(rawId); } catch { notFound(); }
  const token = await getArtistSessionToken();
  const viewer = id.startsWith("profile-memory:") ? await getArtistSessionUser() : null;
  if (id.startsWith("profile-memory:") && !viewer) redirect("/artist/login?returnTo=/portfolio-builder/from-profile");
  const memory = /^(guest|profile)-memory:/.test(id);
  const project = memory ? undefined : await getPortfolioForPage(id, true);
  // Preserve the existing admin/anonymous preview path. Editable detailed
  // previews use the artist's existing owner-protected transport.
  if (project && !token) return <PortfolioPdfPreview mode="preview" project={project} />;
  const initialTheme = await getPortfolioEditorTheme(token);
  return <PortfolioDetailedPreview id={id} project={project} initialTheme={initialTheme} viewerId={viewer?.user.id} />;
}
