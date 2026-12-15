import { PortfolioBuilderEditorShell } from "@/components/portfolio-builder-editor-shell";
import { getPortfolioForPage } from "@/lib/portfolio-project-access";
import { getPortfolioEditorTheme } from "@/lib/portfolio-editor-theme";
import { getArtistSessionToken } from "@/lib/artist-session";

type PortfolioBuilderDraftPageProps = {
  params: Promise<{
    id: string;
  }>;
  searchParams: Promise<{ step?: string | string[] }>;
};

export default async function PortfolioBuilderDraftPage({
  params,
  searchParams,
}: PortfolioBuilderDraftPageProps) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const project = await getPortfolioForPage(id);

  const initialTheme = await getPortfolioEditorTheme(await getArtistSessionToken());
  return <PortfolioBuilderEditorShell project={project} initialTheme={initialTheme} initialStep={typeof query.step === "string" ? query.step : undefined} />;
}
