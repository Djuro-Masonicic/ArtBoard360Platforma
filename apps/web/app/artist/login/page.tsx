import { redirect } from "next/navigation";

import { AuthGradientText, AuthPageShell } from "@/components/auth-page-shell";
import { ArtistLoginForm } from "@/components/artist-login-form";
import { getAdminSessionUser } from "@/lib/admin-session";
import { getArtistSessionUser } from "@/lib/artist-session";
import { readSafeReturnTo } from "@/lib/safe-return-to";

type ArtistLoginPageProps = {
  searchParams?: Promise<{ returnTo?: string | string[] }>;
};

export default async function ArtistLoginPage({ searchParams }: ArtistLoginPageProps) {
  const resolvedSearchParams = await searchParams;
  const value = resolvedSearchParams?.returnTo;
  const returnTo = readSafeReturnTo(Array.isArray(value) ? value[0] : value);
  const adminSession = await getAdminSessionUser();
  const artistSession = await getArtistSessionUser();

  if (adminSession) {
    redirect("/admin");
  }

  if (artistSession) {
    redirect(returnTo ?? "/artist/dashboard");
  }

  return (
    <AuthPageShell
      description="Unesi e-mail adresu i lozinku za pristup svom ArtBoard profilu."
      title={<>Uloguj se na <AuthGradientText>ArtBoard.</AuthGradientText></>}
    >
      <ArtistLoginForm returnTo={returnTo} />
    </AuthPageShell>
  );
}
