"use server";
import { webObservation } from "@/lib/observability";

import { redirect } from "next/navigation";

import { clearAdminSessionToken, setAdminSessionToken } from "@/lib/admin-session";
import { clearArtistSessionToken, setArtistSessionToken } from "@/lib/artist-session";
import { readSafeReturnTo } from "@/lib/safe-return-to";
import { ApiError } from "@/services/api";
import { loginAdmin, loginArtist } from "@/services/auth";

/**
 * One shared login action keeps the public login page simple:
 * if the entered email matches the configured admin email, we use the admin
 * auth flow, otherwise we use the artist auth flow.
 */
export async function loginArtistAction(
  _previousState: { error: string | null },
  formData: FormData,
): Promise<{ error: string | null }> {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  const returnTo = readSafeReturnTo(formData.get("returnTo"));

  if (!email || !password) {
    return {
      error: "Unesi email i lozinku.",
    };
  }

  /**
   * The shared login page should not depend on a frontend env variable to know
   * who is an admin. We first try the admin endpoint, and only if it responds
   * with 401 do we fall back to the artist endpoint.
   */
  let authenticatedAsAdmin = false;
  try {
    const adminResponse = await loginAdmin({ email, password });
    await clearArtistSessionToken();
    await setAdminSessionToken(adminResponse.token);
    authenticatedAsAdmin = true;
  } catch (error) {
    if (!(error instanceof ApiError) || error.status !== 401) {
      return {
        error: "Prijava trenutno nije dostupna. Pokusaj ponovo.",
      };
    }
  }

  // Next redirects throw; keep them outside API error handling.
  if (authenticatedAsAdmin) redirect("/admin");

  try {
    const response = await loginArtist({ email, password });
    await clearAdminSessionToken();
    await setArtistSessionToken(response.token);
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) {
      return {
        error: "Pogresan email ili lozinka, ili nalog jos nije aktiviran.",
      };
    }

    return {
      error: "Prijava trenutno nije dostupna. Pokusaj ponovo.",
    };
  }

  redirect(returnTo ?? "/artist/dashboard");
}

export async function logoutArtistAction() {
  await clearArtistSessionToken();
  webObservation('auth.logout.cookie_cleared', 'artist');
  redirect("/artist/login");
}
