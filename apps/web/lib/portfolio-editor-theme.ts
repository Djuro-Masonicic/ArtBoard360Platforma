import { cookies } from "next/headers";
import { apiFetch } from "@/services/api";
import type { AccountTheme } from "./artist-dashboard";
import { accountThemeCookie } from "./account-theme";

export async function getPortfolioEditorTheme(token?: string | null): Promise<AccountTheme> {
  const saved = (await cookies()).get(accountThemeCookie)?.value;
  const fallback = saved === "dark" ? "dark" : "light";
  if (!token) return fallback;
  try {
    const preference = await apiFetch<{ theme: AccountTheme }>("/artist/dashboard/preferences", { headers: { Authorization: `Bearer ${token}` } });
    return preference.theme === "dark" ? "dark" : "light";
  } catch { return fallback; }
}
