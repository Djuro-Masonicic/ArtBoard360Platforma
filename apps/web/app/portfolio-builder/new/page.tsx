import { GuestPortfolioBuilderForm } from "@/components/guest-portfolio-builder-form";
import { getPortfolioEditorTheme } from "@/lib/portfolio-editor-theme";
import { getArtistSessionToken } from "@/lib/artist-session";

export default async function NewPortfolioBuilderPage() {
  const initialTheme = await getPortfolioEditorTheme(await getArtistSessionToken());
  return <GuestPortfolioBuilderForm initialTheme={initialTheme} />;
}
