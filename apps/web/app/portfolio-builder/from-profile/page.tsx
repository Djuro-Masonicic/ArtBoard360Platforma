import { redirect } from "next/navigation";
import { getArtistSessionToken } from "@/lib/artist-session";
import { apiFetch } from "@/services/api";
import { PortfolioProfileEditor } from "@/components/portfolio-profile-editor";
import type { ProfileEditorSeed } from "@/lib/portfolio-profile-memory";
import { getPortfolioEditorTheme } from "@/lib/portfolio-editor-theme";
export default async function Page() {
  const token = await getArtistSessionToken(); if (!token) redirect("/artist/login?returnTo=%2Fportfolio-builder%2Ffrom-profile");
  const [seed, initialTheme] = await Promise.all([apiFetch<ProfileEditorSeed>("/portfolio-projects/editor/from-profile", { headers: { Authorization: `Bearer ${token}` } }), getPortfolioEditorTheme(token)]);
  return <PortfolioProfileEditor seed={seed} initialTheme={initialTheme} />;
}
